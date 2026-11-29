'use client';
// Conversación con Nova (chat de la tienda). Vive solo en esta pestaña (sessionStorage):
// «Borrar conversación» la elimina y nunca se guarda en la base de datos.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { useApp } from './AppContext';
import { navIntent, navReply } from '@/lib/nova/navIntent';
import { money } from '@/lib/format';

const Ctx = createContext(null);
export const useNovaChat = () => useContext(Ctx);
const KEY = 'nt_nova_chat';
export const MAX_LEN = 1000;
// Sin sesión, Nova no lleva a estas vistas: abre «Crear cuenta».
const NEEDS_LOGIN = ['/carrito/', '/checkout/', '/mis-compras/', '/configuracion/', '/favoritos/'];

export function NovaChatProvider({ children }) {
  const [messages, setMessages] = useState([]); // { id, rol: 'user'|'nova', texto, productos?, acciones?, sugerencias?, ultimos?, error? }
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ia, setIa] = useState(null);
  const productId = useRef(null);
  const { cart, addToCart, user, setAuthOpen } = useApp();
  const router = useRouter();
  const userRef = useRef(user);
  userRef.current = user;
  const afterLogin = useRef(null); // vista que se pidió sin sesión (p. ej. '/carrito/')
  const takeAfterLogin = useCallback(() => { const h = afterLogin.current; afterLogin.current = null; return h; }, []);
  const setAfterLogin = useCallback((href) => { afterLogin.current = href; }, []);
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const msgsRef = useRef([]);

  useEffect(() => { try { setMessages(JSON.parse(sessionStorage.getItem(KEY) || '[]')); } catch {} }, []);
  useEffect(() => { msgsRef.current = messages; try { sessionStorage.setItem(KEY, JSON.stringify(messages.slice(-40))); } catch {} }, [messages]);
  useEffect(() => { if (open && ia === null) api('/nova/status').then((r) => setIa(!!r.ia)).catch(() => setIa(false)); }, [open, ia]);

  const setProductId = useCallback((id) => { productId.current = id || null; }, []);

  /** Agrega al carrito lo que el cliente pidió a Nova. Devuelve un texto si no se pudo (stock ya completo). */
  const addFromNova = useCallback((p, cantidad = 1) => {
    if (!p) return 'No encontré ese producto.';
    const enCarrito = cartRef.current.find((i) => i.id === p.id)?.cantidad || 0;
    const libre = Math.min(p.stock, 99) - enCarrito;
    if (libre <= 0) return `Ya tienes en el carrito todo el stock disponible de ${p.nombre} (${enCarrito}).`;
    addToCart(p, Math.min(cantidad, libre));
    return libre < cantidad ? `Solo pude agregar ${libre}: es todo el stock disponible.` : '';
  }, [addToCart]);

  /** Envía una pregunta. Devuelve la respuesta de Nova (también la agrega a la conversación). */
  // autoNav: false → la voz hace la navegación ella misma (para hablar después de cambiar de página).
  const send = useCallback(async (text, { autoNav = true } = {}) => {
    const mensaje = String(text || '').trim().slice(0, MAX_LEN);
    if (!mensaje) return null;
    // «Ver carrito», «pagar», «ir a ofertas»…: Nova te lleva a la vista sin consultar al servidor.
    const nav = navIntent(mensaje);
    if (nav) {
      const items = cartRef.current;
      const href = nav.name === 'pagar' && !items.length ? '/carrito/' : nav.href;
      // Sin sesión: pagar, pedidos, favoritos y la cuenta piden crear una cuenta primero.
      if (!userRef.current && NEEDS_LOGIN.includes(href)) {
        const msg = { id: `n${Date.now()}`, rol: 'nova', texto: 'Tienes que crear una cuenta. Te abrí el formulario para crearla.', requiereCuenta: true };
        setMessages((m) => [...m, { id: `u${Date.now()}`, rol: 'user', texto: mensaje }, msg]);
        if (autoNav) setAuthOpen('register');
        afterLogin.current = href; // al crear la cuenta se continúa hacia esa vista
        return msg;
      }
      const msg = { id: `n${Date.now()}`, rol: 'nova', texto: navReply(nav.name, { cart: items, money }), navegar: href };
      setMessages((m) => [...m, { id: `u${Date.now()}`, rol: 'user', texto: mensaje }, msg]);
      if (autoNav) router.push(href);
      return msg;
    }
    const prev = msgsRef.current;
    const lastNova = [...prev].reverse().find((m) => m.rol === 'nova' && m.ultimos?.length);
    const user = { id: `u${Date.now()}`, rol: 'user', texto: mensaje };
    setMessages((m) => [...m, user]);
    setBusy(true);
    try {
      const r = await api('/nova/chat', { method: 'POST', body: {
        mensaje,
        historial: prev.slice(-6).map((m) => ({ rol: m.rol, texto: m.texto })),
        contexto: { ultimos: lastNova?.ultimos || [], producto_id: productId.current },
      } });
      // Nova agrega al carrito solo cuando el cliente lo pidió (r.carrito); el navegador valida el stock.
      let texto = r.respuesta;
      if (r.carrito) {
        const extra = addFromNova(r.productos?.find((p) => p.id === r.carrito.id), r.carrito.cantidad);
        if (extra) texto = extra.startsWith('Ya tienes') ? extra : `${texto} ${extra}`;
      }
      const msg = { id: `n${Date.now()}`, rol: 'nova', texto, productos: r.productos, acciones: r.acciones, sugerencias: r.sugerencias, ultimos: r.ultimos, fuente: r.fuente };
      setMessages((m) => [...m, msg]);
      return msg;
    } catch (e) {
      const msg = { id: `e${Date.now()}`, rol: 'nova', error: true, texto: e.status === 429 ? e.message : 'No pude responder ahora. Revisa tu conexión e inténtalo de nuevo.' };
      setMessages((m) => [...m, msg]);
      return msg;
    } finally { setBusy(false); }
  }, [addFromNova, router, setAuthOpen]);
  const clear = useCallback(() => { setMessages([]); try { sessionStorage.removeItem(KEY); } catch {} }, []);

  const value = useMemo(() => ({ messages, open, setOpen, busy, send, clear, ia, setProductId, addFromNova, takeAfterLogin, setAfterLogin }), [messages, open, busy, send, clear, ia, setProductId, addFromNova, takeAfterLogin, setAfterLogin]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
