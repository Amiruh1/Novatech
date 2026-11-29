'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getToken, setToken } from '@/lib/api';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
// El token es un JWT: se puede leer su vencimiento sin consultar al backend.
const tokenPayload = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; } };
const tokenExpired = (t) => { const p = tokenPayload(t); return !p || p.exp * 1000 < Date.now(); };

export const THEMES = ['clasico', 'oceano', 'atardecer'];
export const SEEN_MAX = 8;    // RF-09: productos vistos recientemente que se guardan
export const COMPARE_MAX = 3; // HU-010: se comparan 2 o 3 productos
// RN-06: la personalización se guarda separada por ID de usuario.
const seenKey = (u) => `nt_seen_${u.id}`;
const themeKey = (u) => `nt_theme_${u.id}`;
const slim = (p) => ({ id: p.id, nombre: p.nombre, imagen: p.imagen || null, marca: p.marca || null, precio: p.precio, precio_final: p.precio_final ?? p.precio, en_oferta: !!p.en_oferta, stock: p.stock });

export function AppProvider({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState([]);   // [{ id, cantidad, nombre, precio, imagen, stock }]
  const [favs, setFavs] = useState([]);   // [id]
  const [compare, setCompare] = useState([]); // [producto resumido]
  const [seen, setSeen] = useState([]);   // vistos recientemente del usuario actual
  const [theme, setThemeState] = useState('clasico');
  const [toast, setToast] = useState(null);
  const [authOpen, setAuthOpen] = useState(null); // null | 'login' | 'register' | 'forgot'
  // true cuando ya se leyó el carrito guardado: antes de eso no se escribe, para no pisarlo con el carrito vacío inicial.
  const [hydrated, setHydrated] = useState(false);

  const notify = useCallback((message, type = 'ok') => {
    setToast({ message, type, k: Date.now() });
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);

  // Carga inicial: carrito/comparador locales + sesión.
  // La sesión se muestra al instante con el usuario guardado y luego se confirma con /auth/me.
  // Solo se cierra si el backend rechaza el token (401/403); un corte de red no debe sacar al usuario.
  useEffect(() => {
    setCart(read('nt_cart', [])); setCompare(read('nt_compare', []));
    setHydrated(true);
    (async () => {
      const token = getToken();
      if (token && tokenExpired(token)) { setToken(null); write('nt_user', null); }
      else if (token) {
        const cached = read('nt_user', null);
        if (cached) setUser(cached);
        try {
          const r = await api('/auth/me');
          // Sesiones de administrador abiertas antes del "Acceso empresa": se pide ingresar de nuevo.
          if (r.user.rol === 'admin' && !r.elev) { setToken(null); setUser(null); }
          else setUser(r.user);
        } catch (e) { if (e.status === 401 || e.status === 403) { setToken(null); setUser(null); } }
      }
      setReady(true);
    })();
    const onUnauth = () => { setToken(null); setUser(null); notify('Tu sesión expiró. Inicia sesión de nuevo.', 'error'); };
    window.addEventListener('nt-unauthorized', onUnauth);
    return () => window.removeEventListener('nt-unauthorized', onUnauth);
  }, [notify]);

  // Usuario guardado para restaurar la sesión al recargar (el token sigue siendo la credencial).
  useEffect(() => {
    if (!ready) return;
    try { user ? localStorage.setItem('nt_user', JSON.stringify(user)) : localStorage.removeItem('nt_user'); } catch {}
  }, [user, ready]);

  // Personalización por cuenta (RN-06 / RN-08): tema y vistos solo con sesión; al salir se ocultan.
  const userId = user?.id;
  // prefsReady: ya se leyeron favoritos y tema del servidor. Antes no se sincroniza (no se pisan con listas vacías).
  const [prefsReady, setPrefsReady] = useState(false);
  useEffect(() => {
    setPrefsReady(false);
    if (!userId) { setSeen([]); setThemeState('clasico'); setFavs([]); return; }
    setSeen(read(seenKey({ id: userId }), []));
    const t = read(themeKey({ id: userId }), 'clasico');
    setThemeState(THEMES.includes(t) ? t : 'clasico');
    let alive = true;
    api('/prefs').then((p) => {
      if (!alive) return;
      setFavs(p.favoritos || []);
      // HU-011 CA-4: el tema se restaura al volver a iniciar sesión (también en otro dispositivo).
      if (p.tema && THEMES.includes(p.tema)) { setThemeState(p.tema); write(themeKey({ id: userId }), p.tema); }
    }).catch(() => {}).finally(() => alive && setPrefsReady(true));
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => {
    const t = userId && theme !== 'clasico' ? theme : null;
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  }, [theme, userId]);

  // Persistencia local + sincronización con el servidor (si hay sesión)
  const syncTimer = useRef(null);
  useEffect(() => {
    if (!hydrated) return;
    write('nt_cart', cart); write('nt_compare', compare);
    if (!user || !prefsReady) return;
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      api('/prefs', { method: 'PUT', body: { favoritos: favs, comparador: compare.map((p) => p.id), carrito: cart.map((i) => ({ id: i.id, cantidad: i.cantidad })) } }).catch(() => {});
    }, 800);
  }, [cart, favs, compare, user, hydrated, prefsReady]);

  // Al iniciar sesión: unir el carrito guardado en el servidor con el local
  const mergeServerPrefs = useCallback(async () => {
    try {
      const p = await api('/prefs');
      const have = new Set(read('nt_cart', []).map((i) => i.id));
      const missing = (p.carrito || []).filter((i) => !have.has(i.id));
      const loaded = (await Promise.all(missing.map(async (i) => {
        try { const { producto } = await api(`/products/${i.id}`); return { id: producto.id, cantidad: Math.min(i.cantidad, producto.stock || 1), nombre: producto.nombre, precio: producto.precio_final, precio_lista: producto.precio, marca: producto.marca || null, imagen: producto.imagen, stock: producto.stock }; }
        catch { return null; }
      }))).filter((x) => x && x.stock > 0);
      if (loaded.length) setCart((cur) => [...cur, ...loaded]);
    } catch {}
  }, []);

  const startSession = useCallback(async ({ token, user: u }) => {
    setToken(token); setUser(u); setAuthOpen(null);
    notify(`¡Hola, ${u.nombre.split(' ')[0]}!`);
    mergeServerPrefs();
    // HU-002: el cliente va a la tienda y el administrador a su dashboard.
    if (u.rol === 'admin' && !window.location.pathname.startsWith('/empresa')) router.push('/empresa/dashboard/');
  }, [mergeServerPrefs, notify, router]);

  // modo 'empresa' = autenticación en modo elevado para el backoffice (RF-08).
  const login = (email, password, modo = 'cliente') => api('/auth/login', { method: 'POST', body: { email, password, modo } }).then(startSession);
  // Registro en dos pasos: register() envía el código OTP al correo; verifyRegister() crea la cuenta (luego se inicia sesión).
  // Registro accesible (data.accesible): el servidor crea y activa la cuenta sin código y devuelve la sesión.
  const register = (data) => api('/auth/register', { method: 'POST', body: data }).then(async (r) => { if (r.token) await startSession(r); return r; });
  const verifyRegister = (email, code) => api('/auth/register/verify', { method: 'POST', body: { email, code } });
  const resendRegister = (email) => api('/auth/register/resend', { method: 'POST', body: { email } });
  const loginWithGoogle = (credential) => api('/auth/google', { method: 'POST', body: { credential } }).then(startSession);
  // RF-07: elimina el token; la personalización (tema, vistos, favoritos) deja de mostrarse.
  const logout = () => {
    const wasAdmin = user?.rol === 'admin';
    setToken(null); setUser(null); notify('Sesión cerrada.');
    if (wasAdmin) router.push('/');
  };

  const addToCart = (p, cantidad = 1) => {
    if (!p.stock) return notify('Producto sin stock.', 'error');
    const ex = cart.find((i) => i.id === p.id);
    if (ex && ex.cantidad >= Math.min(p.stock, 99)) return notify(`Solo hay ${p.stock} unidad${p.stock === 1 ? '' : 'es'} disponible${p.stock === 1 ? '' : 's'}.`, 'error');
    setCart((cur) => {
      const cx = cur.find((i) => i.id === p.id);
      const qty = Math.min((cx?.cantidad || 0) + cantidad, p.stock, 99);
      // precio_lista y marca: para mostrar el precio tachado, el ahorro y la marca en el carrito.
      const item = { id: p.id, cantidad: qty, nombre: p.nombre, precio: p.precio_final ?? p.precio, precio_lista: p.precio, marca: p.marca || null, imagen: p.imagen, stock: p.stock };
      return cx ? cur.map((i) => (i.id === p.id ? item : i)) : [...cur, item];
    });
    notify('Agregado al carrito.');
    // Aviso para el modo accesible (A11yContext lo narra: «Presione la tecla F para ir al carrito»).
    window.dispatchEvent(new CustomEvent('nt:cart-add', { detail: { nombre: p.nombre, cantidad } }));
  };
  const setQty = (id, q) => setCart((cur) => cur.map((i) => (i.id === id ? { ...i, cantidad: Math.max(1, Math.min(q, i.stock, 99)) } : i)));
  const removeFromCart = (id) => setCart((cur) => cur.filter((i) => i.id !== id));
  const clearCart = () => setCart([]);

  // RF-24 / HU-010 CA-4: los favoritos son solo para clientes autenticados.
  const toggleFav = (id) => {
    if (!user) { notify('Debes iniciar sesión para guardar favoritos.', 'error'); setAuthOpen('login'); return; }
    setFavs((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  // RF-25: comparador (lista temporal de hasta 3 productos).
  const toggleCompare = (p) => {
    if (compare.some((x) => x.id === p.id)) { setCompare((cur) => cur.filter((x) => x.id !== p.id)); return; }
    if (compare.length >= COMPARE_MAX) { notify(`Puedes comparar hasta ${COMPARE_MAX} productos. Quita uno para agregar otro.`, 'error'); return; }
    setCompare((cur) => [...cur, slim(p)]);
    notify(compare.length ? 'Agregado al comparador.' : 'Agregado al comparador. Elige otro producto para comparar.');
  };
  const clearCompare = () => setCompare([]);

  // RF-09 / RF-14: la visita a un producto actualiza los vistos recientemente (solo con sesión).
  const addSeen = useCallback((p) => {
    if (!userId || !p?.id) return;
    setSeen((cur) => {
      const next = [slim(p), ...cur.filter((x) => x.id !== p.id)].slice(0, SEEN_MAX);
      write(seenKey({ id: userId }), next);
      return next;
    });
  }, [userId]);
  const clearSeen = useCallback(() => { if (!userId) return; setSeen([]); write(seenKey({ id: userId }), []); }, [userId]);

  // RF-26: tema de apariencia (solo con sesión). Se guarda en el navegador y en la cuenta.
  const setTheme = (t) => {
    if (!user || !THEMES.includes(t)) return;
    setThemeState(t); write(themeKey(user), t);
    api('/prefs', { method: 'PUT', body: { tema: t } }).catch(() => {});
  };

  const cartCount = cart.reduce((n, i) => n + i.cantidad, 0);
  const cartSubtotal = cart.reduce((n, i) => n + i.cantidad * i.precio, 0);

  const value = useMemo(() => ({
    user, setUser, ready, cart, favs, toast, authOpen, setAuthOpen, notify, login, register, verifyRegister, resendRegister, loginWithGoogle, logout,
    addToCart, setQty, removeFromCart, clearCart, toggleFav, cartCount, cartSubtotal,
    compare, toggleCompare, clearCompare, seen, addSeen, clearSeen, theme, setTheme,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [user, ready, cart, favs, toast, authOpen, cartCount, cartSubtotal, compare, seen, theme, addSeen, clearSeen]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
