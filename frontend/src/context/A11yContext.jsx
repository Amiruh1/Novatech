'use client';
// Accesibilidad para personas con discapacidad visual (complementa, no reemplaza, a un lector de pantalla):
//  - Lectura por voz a pedido: guía, ayuda de la página y producto.
//  - Narrador (activado por defecto): dice nombre, tipo y estado del control que recibe el foco con el teclado.
//  - Conversación por voz con Nova (reconocimiento de voz del navegador + comandos de la tienda).
// Todo se guarda solo en este navegador. No se pregunta por ninguna discapacidad.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from './AppContext';
import { useNovaChat } from './NovaChatContext';
import { api } from '@/lib/api';
import { loadStoreData, catHref } from '@/lib/storeData';
import { describe, describeState } from '@/lib/a11y/describe';
import { navIntent } from '@/lib/nova/navIntent';
import { cleanName, cleanEmail, emailValid, cleanDigits, sayEmail, sayDigits, fillInput, cleanText, cleanPlace, cleanExpiry, expiryValid, cardValid, cleanBank } from '@/lib/a11y/dictation';
import { speak, stopSpeaking, isManualSpeaking, loadVoices, pickVoice, speechSupported, recognitionSupported, createRecognizer, RECOGNITION_LANGS, browserName, onDeviceStatus, installOnDevice } from '@/lib/a11y/speech';

const Ctx = createContext(null);
export const useA11y = () => useContext(Ctx);

const KEY = 'nt_a11y';
// El narrador empieza apagado en cada visita: se activa con F en el asistente (o desde la barra «Tus ayudas»).
// sinAccesibilidad: respondió «No» a «¿Usted es una persona con discapacidad visual?»: se ocultan el botón
// «Accesibilidad» y «Escuchar producto» (Alt + A sigue abriendo el asistente; con F vuelven a aparecer).
// Visión reducida (WCAG 1.4.4, 1.4.6, 1.4.12, 2.4.7, 2.5.5, 2.3.3): texto (100 a 200 %), alto contraste,
// foco y controles grandes, espaciado del texto y sin animaciones.
export const TEXT_SIZES = [100, 125, 150, 200];
const DISPLAY = { texto: 100, contraste: false, foco: false, espaciado: false, quieto: false };
const DEFAULTS = { narrador: false, ocultarAsistente: false, sinAccesibilidad: false, ...DISPLAY };
const BOOLS = ['ocultarAsistente', 'sinAccesibilidad', 'contraste', 'foco', 'espaciado', 'quieto'];
// Se guardan «No volver a preguntar», la respuesta «No» y las opciones de visualización.
const read = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = { ...DEFAULTS };
    BOOLS.forEach((k) => { if (typeof s[k] === 'boolean') out[k] = s[k]; });
    if (TEXT_SIZES.includes(s.texto)) out.texto = s.texto;
    return out;
  } catch { return DEFAULTS; }
};
const write = (v) => { try { const o = { texto: v.texto }; BOOLS.forEach((k) => { o[k] = !!v[k]; }); localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
// Texto ampliado (zoom en <body>): las media queries miden la ventana real, no el ancho ampliado. Se escalan
// sus anchos por el mismo factor para que al 150 % o 200 % la página use el diseño de tablet o móvil, como
// con el zoom del navegador (WCAG 1.4.10, sin desplazamiento horizontal).
let mediaZoom = 1;
const scaleMedia = (z) => {
  if (z === mediaZoom) return;
  const f = z / mediaZoom;
  const walk = (rules) => {
    for (const r of rules) {
      if (r.type === 4 /* CSSMediaRule */ && /width/.test(r.media.mediaText)) {
        const txt = r.media.mediaText.replace(/((?:min|max)-width:\s*)([\d.]+)px/g, (_, k, n) => `${k}${+(n * f).toFixed(3)}px`);
        if (txt !== r.media.mediaText) r.media.mediaText = txt;
      }
      // vh / vw también se amplían con el zoom: se dividen por el factor para que las ventanas quepan en pantalla.
      if (r.type === 1 /* CSSStyleRule */ && /\d(?:d|s|l)?v[hw]/.test(r.style.cssText)) {
        for (let i = 0; i < r.style.length; i++) {
          const prop = r.style[i];
          const v = r.style.getPropertyValue(prop);
          if (/\d(?:d|s|l)?v[hw]/.test(v)) r.style.setProperty(prop, v.replace(/([\d.]+)((?:d|s|l)?v[hw])/g, (_, n, u) => `${+(n / f).toFixed(3)}${u}`), r.style.getPropertyPriority(prop));
        }
      }
      if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch { /* hoja de otro origen */ } }
  mediaZoom = z;
};
// Clases en <html> según las opciones de visualización (estilos en store.css).
const applyDisplay = (p) => {
  scaleMedia((p.texto || 100) / 100);
  const c = document.documentElement.classList;
  TEXT_SIZES.forEach((t) => c.toggle(`a11y-t${t}`, p.texto === t && t !== 100));
  c.toggle('a11y-lectura', !!p.contraste);
  c.toggle('a11y-nav', !!p.foco);
  c.toggle('a11y-espaciado', !!p.espaciado);
  c.toggle('a11y-quieto', !!p.quieto);
};
export const RESET_DISPLAY = DISPLAY;
const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const soles = (n) => `${Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} soles`;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
// Enfoca sin mover la página. Solo si el control quedó fuera de la pantalla se desplaza lo mínimo para verlo.
const focusNoJump = (el) => {
  el.focus({ preventScroll: true });
  const r = el.getBoundingClientRect();
  const hidden = r.bottom > window.innerHeight || r.top < 0;
  if (hidden) el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
};
export const focusables =(root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !el.closest('[aria-hidden="true"], [inert]'));

export const GUIDE = [
  'Guía de accesibilidad de NovaTech.',
  'Para moverte usa la tecla Tab: Tab va al siguiente control y Mayúsculas más Tab al anterior. Enter activa botones y enlaces; Espacio o Enter marcan las casillas. Las flechas desplazan la página y, dentro de un grupo de opciones, eligen una opción. Escape cierra las ventanas.',
  'Al elegir una sección con Enter, te llevo directamente al primer producto.',
  'Para comprar: en cada producto te digo su nombre y su precio; pulsa Enter para agregarlo al carrito. Después pulsa F para ir al carrito, o J para seguir comprando.',
  'En el carrito te pregunto si quieres pagar: pulsa J y di sí o no. Para eliminar un artículo, avanza con Tab hasta Eliminar y pulsa Enter.',
  'En el pago te guío por voz: después de cada pregunta suena un tono y respondes hablando. Puedes decir anterior para corregir, siguiente para saltar un dato opcional, o cancelar para seguir con el teclado; si cancelas, pulsa Alt más G para que te vuelva a guiar. La contraseña, el número de tarjeta y el código de seguridad siempre se escriben con el teclado.',
  'Pulsa J, o Alt más J, para hablar con Nova: se abre su panel y el micrófono se enciende solo. Pregúntale, por ejemplo, monitor de menos de 1500 soles. Di repite para volver a escuchar la respuesta, y terminar, o vuelve a pulsar J, para cerrar.',
  'Las teclas de una sola letra solo funcionan con este narrador activo. Alt más A abre las opciones de accesibilidad.'
].join(' ');

const PAGE_HELP = [
  [/^\/$/, 'Página de inicio. Tiene promociones, categorías, productos destacados, ofertas y lo más nuevo. Con Tab recorres los enlaces; cada producto tiene botones de favorito, comparar y agregar al carrito.'],
  [/^\/(tienda|categoria|ofertas)/, 'Catálogo de productos. A la izquierda están los filtros por precio, marca, disponibilidad y características; arriba puedes ordenar los resultados. Usa Tab para pasar de un producto a otro; cada uno tiene favorito, comparar y agregar al carrito. Con el narrador, Enter sobre el nombre de un producto lo agrega al carrito; después F te lleva al carrito y J sigue con el producto siguiente.'],
  [/^\/producto/, 'Ficha del producto. Tiene la galería de fotos, el precio, el stock, la cantidad y los botones Añadir al carrito y Comprar ahora. Más abajo están la descripción, las especificaciones y productos relacionados. Pulsa Escuchar producto para oír el resumen.'],
  [/^\/carrito/, 'Carrito de compras. Con Tab pasas por cada artículo, su cantidad y su botón Eliminar; Enter sobre Eliminar lo quita. Para pagar, pulsa J y di sí; si dices no, vuelves a la tienda.'],
  [/^\/checkout/, 'Finalizar compra, en tres pasos: datos y dirección de envío, método de pago, y confirmación. Con el narrador te guío por voz en cada paso; si dejaste la guía, pulsa Alt más G para retomarla. Enter sobre una dirección continúa al pago. El número de tarjeta y el código de seguridad se escriben con el teclado y nunca se leen en voz alta.'],
  [/^\/comparar/, 'Comparador de productos. Cada columna es un producto, con su precio, stock y botón agregar. Las filas resaltadas son las diferencias en procesador, memoria, almacenamiento, gráficos, conectividad y batería.'],
  [/^\/mis-compras/, 'Mis pedidos. Cada pedido se despliega para ver el seguimiento, los productos y descargar el comprobante cuando el pago está confirmado.'],
  [/^\/favoritos/, 'Tus productos favoritos guardados.'],
  [/^\/configuracion/, 'Mi cuenta: perfil, seguridad, direcciones, comparador y apariencia, en el menú lateral.']
];
// Lo que se dice al llegar al carrito en modo accesible.
const cartSummary = (cart, subtotal) => {
  const units = cart.reduce((n, i) => n + i.cantidad, 0);
  return `Estás en tu carrito. Tienes ${units} ${units === 1 ? 'unidad' : 'unidades'} por ${soles(subtotal)}. `
    + '¿Quisiera proceder con el pago? Presione la tecla J para activar el micrófono y diga sí o no. '
    + 'Si desea eliminar un artículo, avance con Tab hasta Eliminar y presione Enter.';
};
export const pageHelp = (path) => (PAGE_HELP.find(([rx]) => rx.test(path))?.[1]) || 'Página de NovaTech. Usa Tab para recorrer los controles.';

// Guía corta: al pulsar F se dice solo lo básico y lo de la página actual; al pasar a otra página, lo de esa
// página. (La guía completa sigue en «Escuchar ayuda de esta página» y preguntándole a Nova «ayuda».)
const PAGE_TIPS = [
  [/^\/$/, 'Estás en el inicio. Avanza con Tab por ofertas y productos; Enter abre lo que elijas.'],
  [/^\/ofertas/, 'Estás en Ofertas. Con Tab pasas de un producto a otro; Enter lo agrega al carrito.'],
  [/^\/(tienda|categoria)/, 'Estás en el catálogo. Con Tab pasas de un producto a otro; Enter lo agrega al carrito.'],
  [/^\/producto/, 'Estás en la ficha del producto. Avanza con Tab para escuchar el precio y agregarlo al carrito.'],
  [/^\/comparar/, 'Estás en el comparador. Con Tab recorres los productos y sus diferencias.'],
  [/^\/mis-compras/, 'Estás en Mis pedidos. Con Tab recorres tus pedidos; Enter abre el detalle.'],
  [/^\/favoritos/, 'Estás en tus favoritos. Con Tab recorres los productos guardados.'],
  [/^\/configuracion/, 'Estás en Mi cuenta. Con Tab eliges perfil, seguridad, direcciones o apariencia.'],
  [/^\/carrito/, 'Estás en tu carrito.'],
  [/^\/checkout/, 'Estás en el pago. Te guío por voz paso a paso.'],
];
export const pageTip = (path) => (PAGE_TIPS.find(([rx]) => rx.test(path))?.[1]) || 'Usa Tab para recorrer la página y Enter para elegir.';
/** Lo que se dice al activar el narrador con F: lo básico y la página actual, nada más. */
export const narratorIntro = (path) => `Narrador activado. Muévete con Tab y elige con Enter. La tecla J abre a Nova. ${pageTip(path)}`;

export function A11yProvider({ children }) {
  const router = useRouter();
  const path = usePathname() || '/';
  const { cart, cartSubtotal, notify, authOpen, setAuthOpen, user, removeFromCart } = useApp();
  const chat = useNovaChat();
  const [prefs, setPrefs] = useState(DEFAULTS);
  const [hydrated, setHydrated] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [narratorLive, setNarratorLive] = useState(false); // el narrador está hablando ahora (no solo guardado)
  const [needsReactivate, setNeedsReactivate] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState({ name: '', note: '', ok: true });
  const [reading, setReading] = useState(false);
  const [product, setProduct] = useState(null); // producto de la ficha abierta (para «Escuchar producto»)
  const [nova, setNova] = useState({ on: false, state: 'idle', heard: '', said: '', partial: '', error: '', level: 0 });
  const voiceRef = useRef(null);
  const lastNavKey = useRef(0);
  const novaRef = useRef({ on: false, rec: null, pending: null, lang: 0, stream: null, audio: null, raf: 0, silence: 0, idle: 0, heardText: '', carry: '', lastSaid: '' });
  const live = useRef(null); // región aria-live para mensajes breves
  const cmdRef = useRef(null); // siempre la versión más reciente de handleCommand (producto, página, carrito actuales)
  const cartAsk = useRef(false); // en el carrito se preguntó «¿Quisiera proceder con el pago?» (sí / no por voz)

  // ---- Preferencias ----
  useEffect(() => {
    const p = read();
    setPrefs(p); setHydrated(true);
    if (!p.ocultarAsistente) setAssistantOpen(true); // al abrir o recargar la página (no al navegar)
    loadVoices().then((vs) => {
      const { voice, note } = pickVoice(vs);
      voiceRef.current = voice;
      setVoiceInfo({ name: voice ? `${voice.name} (${voice.lang})` : '', note, ok: speechSupported() });
    });
  }, []);
  // Opciones de visualización: se aplican al cargar y cada vez que cambian.
  useEffect(() => { if (hydrated) applyDisplay(prefs); }, [hydrated, prefs]);
  const savePrefs = useCallback((patch) => setPrefs((cur) => { const next = { ...cur, ...patch }; write(next); return next; }), []);

  const announce = useCallback((msg) => { if (live.current) { live.current.textContent = ''; setTimeout(() => { if (live.current) live.current.textContent = msg; }, 30); } }, []);

  // ---- Lectura a pedido ----
  // silent: no muestra avisos si el navegador bloquea la voz (p. ej. la presentación al cargar la página).
  const say = useCallback(async (text, kind = 'manual', { silent = false, rate = 1 } = {}) => {
    if (!speechSupported()) { if (silent) return false; notify('Tu navegador no permite la lectura por voz. La guía escrita sigue disponible.', 'error'); return false; }
    if (kind === 'manual') setReading(true);
    try { return await speak(text, { voice: voiceRef.current, kind, rate }); }
    catch (e) {
      // Solo se apaga el narrador si el navegador bloqueó la voz. Las voces en línea de Edge a veces fallan
      // una frase (synthesis-failed, network): eso no debe apagar el narrador ni cortar la guía por voz.
      if (kind === 'narrator' && e?.error === 'not-allowed') { setNarratorLive(false); setNeedsReactivate(true); }
      if (e?.error === 'not-allowed' && !silent) notify('El navegador no permitió iniciar la voz. Pulsa una tecla o un botón e inténtalo de nuevo.', 'error');
      return false;
    } finally { if (kind === 'manual') setReading(false); }
  }, [notify]);
  const stopReading = useCallback(() => { stopSpeaking(); setReading(false); }, []);
  const readGuide = useCallback(() => say(GUIDE), [say]);
  const readPage = useCallback(() => say(pageHelp(path)), [say, path]);
  const productText = (p) => {
    if (!p) return '';
    const parts = [p.nombre, p.marca && `Marca ${p.marca}`, `Precio ${soles(p.precio_final)}`];
    if (p.en_oferta) parts.push(`en oferta, antes ${soles(p.precio)}`);
    parts.push(p.stock === 0 ? 'Agotado' : p.stock <= 5 ? `Quedan ${p.stock} unidades` : 'Disponible');
    const specs = (p.especificaciones || []).slice(0, 5).map((s) => `${s.nombre}: ${s.valor}`);
    if (specs.length) parts.push(`Características: ${specs.join('. ')}`);
    return `${parts.join('. ')}.`;
  };
  const readProduct = useCallback(() => (product ? say(productText(product)) : say('No hay un producto abierto.')), [product, say]);

  // Al cambiar de página se corta cualquier lectura (y se dice lo que Nova dejó pendiente).
  useEffect(() => {
    stopSpeaking(); setReading(false);
    const pend = novaRef.current.pending;
    if (pend) { novaRef.current.pending = null; setTimeout(() => novaSpeakThenListen(pend), 450); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // ---- Narrador ----
  // msg: lo que se dice al activarlo. Sin msg (tecla F del asistente): la guía corta de esta página.
  const tipPath = useRef(null); // página cuya guía corta ya se dijo
  const tipWaiting = useRef(false); // al llegar a una página: el narrador espera a que se diga su guía corta
  const startNarrator = useCallback(async (msg) => {
    savePrefs({ narrador: true, sinAccesibilidad: false }); setNeedsReactivate(false);
    tipPath.current = location.pathname;
    setNarratorLive(true);
    await say(typeof msg === 'string' ? msg : narratorIntro(location.pathname), 'manual');
  }, [savePrefs, say]);
  // Silenciar: corta toda la voz al instante, sin decir nada.
  const muteNarrator = useCallback(() => { stopSpeaking(); setNarratorLive(false); setNeedsReactivate(false); savePrefs({ narrador: false }); }, [savePrefs]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Tab' || e.key.startsWith('Arrow')) lastNavKey.current = Date.now();
      // Tras recargar: la primera tecla reactiva el narrador guardado (el navegador ya permite hablar).
      if (needsReactivate && prefs.narrador && !narratorLive && !e.altKey && !e.ctrlKey && !e.metaKey) {
        setNeedsReactivate(false); setNarratorLive(true);
        say('Narrador activo', 'narrator');
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [needsReactivate, prefs.narrador, narratorLive, say]);

  useEffect(() => {
    if (!narratorLive) return;
    let observer = null;
    const speakFor = (el) => {
      if (document.hidden || novaRef.current.on || tipWaiting.current) return; // tras la guía corta se lee el control
      const text = describe(el);
      if (text && !isManualSpeaking()) say(text, 'narrator');
    };
    const onFocus = (e) => {
      observer?.disconnect();
      // Solo al moverse con el teclado (Tab / flechas), nunca con el ratón.
      if (Date.now() - lastNavKey.current < 900) speakFor(e.target);
      // Cambios de estado del control enfocado (favoritos, desplegables, interruptores…).
      observer = new MutationObserver(() => { const st = describeState(e.target); if (st && document.activeElement === e.target && !isManualSpeaking()) say(st, 'narrator'); });
      observer.observe(e.target, { attributes: true, attributeFilter: ['aria-pressed', 'aria-checked', 'aria-expanded', 'aria-selected'] });
    };
    const onChange = (e) => {
      const el = e.target;
      if (el !== document.activeElement || !el.matches('input[type=checkbox], input[type=radio], select')) return;
      const st = el.tagName === 'SELECT' ? `seleccionado: ${el.options[el.selectedIndex]?.textContent || ''}` : describeState(el);
      if (st && !isManualSpeaking()) say(st, 'narrator');
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('change', onChange);
    return () => { observer?.disconnect(); document.removeEventListener('focusin', onFocus); document.removeEventListener('change', onChange); };
  }, [narratorLive, say]);

  // ---- Enter marca o desmarca casillas (además de Espacio), en todo el sitio ----
  // Por defecto el navegador solo usa Espacio y, dentro de un formulario, Enter lo enviaría.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      const el = e.target;
      if (!el?.matches?.('input[type="checkbox"], input[type="radio"]') || el.disabled) return;
      e.preventDefault();
      if (el.type === 'radio' && el.checked) return; // una opción ya elegida no se desmarca
      el.click(); // dispara onChange de React igual que con Espacio
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // ---- Con el narrador: al elegir una vista con Enter (p. ej. «Ofertas»), el foco va directo al primer artículo ----
  const narratorOn = useRef(false);
  useEffect(() => { narratorOn.current = narratorLive; }, [narratorLive]);
  // Si la página no tiene productos, va al primer control del contenido.
  useEffect(() => {
    const CARD = '#contenido .pc .pc-name a';
    let timer = 0;
    const focusEl = (el) => { lastNavKey.current = Date.now(); focusNoJump(el); };
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = e.target?.closest?.('a[href]');
      if (!link || link.closest('[role="dialog"]') || link.getAttribute('href').startsWith('#')) return;
      // Sin el narrador, solo desde el menú principal o el de categorías (Inicio, Tienda, Ofertas, categorías…).
      if (!narratorOn.current && !link.closest('.sh-links, .sh-cat-drop')) return;
      const from = location.href;
      const same = link.href === from; // la sección que ya está abierta: directo a su primer producto
      const old = new Set(same ? [] : document.querySelectorAll(CARD));
      const t0 = Date.now();
      clearInterval(timer);
      timer = setInterval(() => {
        const waited = Date.now() - t0;
        if (waited > 6000) return clearInterval(timer);
        if (!same && location.href === from) return; // aún no cambió de página
        const card = [...document.querySelectorAll(CARD)].find((x) => !old.has(x));
        if (card) { clearInterval(timer); focusEl(card); return; }
        // Sin productos tras 1,5 s (y sin nada cargando): primer control del contenido.
        const loading = document.querySelector('#contenido [aria-busy="true"]') || [...document.querySelectorAll('#contenido p.muted')].some((p) => p.textContent.startsWith('Cargando'));
        if (waited > 1500 && !loading) {
          const main = document.getElementById('contenido');
          const first = main && focusables(main).find((x) => !x.closest('.crumbs')); // sin la ruta «Inicio ›»
          clearInterval(timer);
          if (first) focusEl(first);
        }
      }, 120);
    };
    document.addEventListener('keydown', onKey);
    return () => { clearInterval(timer); document.removeEventListener('keydown', onKey); };
  }, []);

  // ---- Navegación estándar (WCAG 2.1.1, 2.4.3): Tab / Mayús + Tab entre controles; las flechas no se tocan ----
  // (desplazan la página, mueven el cursor en los campos y eligen opciones dentro de grupos y listas).
  // Al cambiar de página sin el narrador, el foco pasa al contenido principal: el siguiente Tab empieza ahí
  // y el lector de pantalla no se queda en el enlace del menú que ya no corresponde.
  const prevPath = useRef(path);
  useEffect(() => {
    if (prevPath.current === path) return; // primera carga: no se mueve el foco (Tab empieza en «Saltar al contenido»)
    prevPath.current = path;
    if (narratorLive) return; // el narrador lleva el foco al primer producto (efecto de arriba)
    const t = setTimeout(() => {
      const ae = document.activeElement;
      const main = document.getElementById('contenido');
      if (!main || ae?.closest?.('[role="dialog"], #contenido')) return;
      if (!ae || ae === document.body || !document.contains(ae) || ae.closest('header, .shop-header, .as-side, nav')) main.focus({ preventScroll: true });
    }, 150);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // ---- Recorrido en ciclo con Tab ----
  // Menú principal: Tab y Mayús + Tab giran entre Inicio, Tienda, Ofertas y las categorías; después de la
  // última vuelve a Inicio. Productos: Tab pasa por el nombre de cada producto y su botón «Agregar al carrito»
  // (salta favoritos y comparar); después del último vuelve al primero. Escape sale del ciclo (WCAG 2.1.2:
  // se avisa cómo salir) y Tab recorre la página completa hasta que el foco sale de esa zona.
  useEffect(() => {
    let free = null; // zona donde se pulsó Escape
    let zoneNow = null;
    const zoneOf = (el) => (el?.closest?.('.sh-links') ? 'menu' : el?.closest?.('#contenido .pc') ? 'products' : null);
    const listFor = (zone) => (zone === 'menu'
      ? [...document.querySelectorAll('.sh-links a[href]')].filter(visible)
      : [...document.querySelectorAll('#contenido .pc')].filter(visible)
        .flatMap((c) => [c.querySelector('.pc-name a'), c.querySelector('.pc-add:not([disabled])')]).filter(Boolean));
    const HINT = {
      menu: 'Menú principal. Tab recorre Inicio, Tienda, Ofertas y las categorías. Enter abre la sección. Escape para salir del menú.',
      products: 'Productos. Tab pasa por cada producto y su botón Agregar al carrito. Escape para recorrer el resto de la página.',
    };
    const onFocus = (e) => {
      const z = zoneOf(e.target);
      if (free && z !== free) free = null;
      if (z && z !== zoneNow && !narratorOn.current) announce(HINT[z]); // el narrador ya lee cada elemento
      zoneNow = z;
    };
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = document.activeElement;
      const zone = zoneOf(el);
      if (!zone || el.closest('[role="dialog"]')) return;
      if (e.key === 'Escape' && free !== zone) {
        free = zone;
        announce(zone === 'menu' ? 'Saliste del menú. Tab avanza por el resto de la página.' : 'Saliste de los productos. Tab avanza por el resto de la página.');
        return;
      }
      if (e.key !== 'Tab' || free === zone) return;
      const list = listFor(zone);
      if (list.length < 2) return;
      const n = list.length;
      let i = list.indexOf(el);
      let next;
      if (i >= 0) next = list[(i + (e.shiftKey ? -1 : 1) + n) % n];
      else { // favoritos o comparar de una tarjeta: al nombre de esa tarjeta (o al anterior con Mayús)
        i = list.findIndex((x) => x.closest('.pc') === el.closest('.pc'));
        if (i < 0) return;
        next = e.shiftKey ? list[(i - 1 + n) % n] : list[i];
      }
      e.preventDefault();
      lastNavKey.current = Date.now(); // el narrador lee el elemento al que se llega
      focusNoJump(next);
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('focusin', onFocus); document.removeEventListener('keydown', onKey, true); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Nova: conversación por voz (sin manos) ----
  // Nova saluda; suena un tono cuando es tu turno; envía la pregunta cuando dejas de hablar 3 s;
  // responde en voz alta con el micrófono cerrado y vuelve a escucharte. «terminar» / «adiós», el botón
  // Terminar, Alt + J, cerrar el panel, ocultar la pestaña o ~20 s sin oír nada cierran la conversación.
  // «repite» vuelve a leer la última respuesta. Mientras dura, el narrador se pausa.
  const updateNova = (patch) => setNova((s) => ({ ...s, ...patch }));
  const NOVA_RATE = 1.15;
  const SILENCE_MS = 3000;
  const IDLE_MS = 20000;

  // Medidor de volumen del micrófono: confirma que el micrófono capta sonido (no se graba nada).
  const stopMeter = () => {
    const n = novaRef.current;
    cancelAnimationFrame(n.raf);
    n.stream?.getTracks().forEach((t) => t.stop());
    n.audio?.close?.().catch(() => {});
    n.stream = null; n.audio = null;
  };
  const startMeter = (stream) => {
    const n = novaRef.current;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.fftSize);
      let last = 0;
      const tick = (t) => {
        an.getByteTimeDomainData(data);
        let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        if (t - last > 90) { last = t; setNova((s) => (s.on ? { ...s, level: Math.min(1, peak / 64) } : s)); }
        n.raf = requestAnimationFrame(tick);
      };
      n.audio = ctx; n.stream = stream; n.raf = requestAnimationFrame(tick);
    } catch { stream.getTracks().forEach((tr) => tr.stop()); }
  };
  // Tono breve: «es tu turno».
  const beep = () => {
    try {
      const ctx = novaRef.current.audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.2);
    } catch {}
  };

  const clearTimers = () => { const n = novaRef.current; clearTimeout(n.silence); clearTimeout(n.idle); };
  const endNova = useCallback((silent = false, msg = 'Micrófono apagado. Pulsa J cuando quieras volver a hablar conmigo.') => {
    const n = novaRef.current;
    if (!n.on) return;
    n.on = false; n.pending = null;
    clearTimers();
    try { n.rec?.abort(); } catch {}
    n.rec = null;
    stopMeter();
    updateNova({ on: false, state: 'idle', partial: '', level: 0 });
    if (silent) stopSpeaking(); else say(msg, 'manual', { rate: NOVA_RATE });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const RECOG_ERRORS = {
    'not-allowed': 'El micrófono está bloqueado. Haz clic en el candado de la barra de direcciones y permite el micrófono.',
    'service-not-allowed': 'El navegador no permite el reconocimiento de voz en esta página. Usa Chrome o Edge en https o localhost.',
    'audio-capture': 'No se encontró un micrófono. Conecta uno o revisa que Windows lo tenga habilitado.',
    network: 'No se pudo conectar con el servicio de voz del navegador. Revisa que no lo bloquee una VPN, un antivirus o el firewall, y pulsa Reintentar. En Chrome o Edge suele funcionar sin cambios.',
  };

  // Un turno de escucha. Se reinicia solo si el navegador corta el reconocimiento antes de tiempo.
  const listen = useCallback((newTurn = true) => {
    const n = novaRef.current;
    if (!n.on) return;
    if (newTurn) {
      n.heardText = ''; n.turnStart = Date.now();
      clearTimeout(n.idle);
      n.idle = setTimeout(() => n.on && !n.heardText && endNova(false, 'No escuché nada durante un rato, así que cierro la conversación. Pulsa J para volver a hablar conmigo.'), IDLE_MS);
      beep();
    }
    const rec = createRecognizer(RECOGNITION_LANGS[n.lang] || 'es-ES', { local: !!n.local });
    rec.continuous = true;
    n.rec = rec;
    let finals = '';
    let done = false, fatal = false;
    const submit = () => {
      if (done) return;
      done = true;
      clearTimers();
      const text = (n.heardText || '').trim();
      try { rec.stop(); } catch {}
      if (!text) { listen(true); return; }
      updateNova({ heard: text, partial: '', state: 'thinking' });
      cmdRef.current?.(text);
    };
    rec.onresult = (ev) => {
      let part = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) finals += `${r[0].transcript} `; else part += r[0].transcript;
      }
      n.heardText = `${n.carry || ''}${finals}${part}`.replace(/\s+/g, ' ');
      n.netFails = 0; // el servicio respondió
      if (n.heardText.trim()) { clearTimeout(n.idle); updateNova({ partial: n.heardText.trim(), error: '' }); }
      // Se envía cuando dejas de hablar 3 segundos.
      clearTimeout(n.silence);
      n.silence = setTimeout(submit, SILENCE_MS);
    };
    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      if (ev.error === 'language-not-supported' && n.lang < RECOGNITION_LANGS.length - 1) { n.lang += 1; return; }
      fatal = true;
      clearTimers();
      if (ev.error === 'network') { handleNetworkError(); return; }
      const msg = RECOG_ERRORS[ev.error] || `El reconocimiento de voz falló (${ev.error}).`;
      updateNova({ state: 'error', error: msg, partial: '' });
      say(msg, 'manual', { rate: NOVA_RATE });
    };
    rec.onend = () => {
      if (!n.on || n.rec !== rec || done || fatal) return;
      // El navegador cortó la escucha: se continúa el mismo turno conservando lo ya dicho.
      n.carry = n.heardText;
      setTimeout(() => n.on && n.rec === rec && listen(false), 150);
    };
    if (newTurn) n.carry = '';
    updateNova({ state: 'listening', partial: n.carry ? n.carry.trim() : '' });
    try { rec.start(); } catch { setTimeout(() => n.on && listen(false), 400); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endNova, say]);
  // Error «network»: el navegador no pudo usar su servicio de voz en línea.
  // 1) Sin internet → se avisa. 2) Se intenta el reconocimiento en el propio equipo (si el navegador lo trae).
  // 3) Se reintenta 2 veces por si fue un corte pasajero. 4) Se explica según el navegador (Brave/Opera no tienen el servicio).
  async function handleNetworkError() {
    const n = novaRef.current;
    if (!n.on) return;
    const fail = (msg) => { updateNova({ state: 'error', error: msg, partial: '' }); say(msg, 'manual', { rate: NOVA_RATE }); };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return fail('No hay conexión a internet. Revisa tu red y pulsa Reintentar.');
    const lang = RECOGNITION_LANGS[n.lang] || 'es-ES';
    if (!n.local && !n.localTried) {
      n.localTried = true;
      let st = await onDeviceStatus(lang);
      if (st === 'downloadable' || st === 'downloading') {
        updateNova({ state: 'thinking', error: '', partial: '' });
        await say('Preparo el reconocimiento de voz en tu equipo. Puede tardar un momento.', 'manual', { rate: NOVA_RATE });
        st = (await installOnDevice(lang)) ? 'available' : st;
      }
      if (st === 'available' && n.on) { n.local = true; listen(false); return; }
    }
    const b = browserName();
    const noService = b === 'Brave' || b === 'Opera' || b === 'Vivaldi'; // reintentar no sirve: nunca conectan
    n.netFails = (n.netFails || 0) + 1;
    if (!noService && n.netFails <= 2 && n.on) { setTimeout(() => n.on && listen(false), 700 * n.netFails); return; }
    n.netFails = 0;
    if (noService) {
      return fail(`${b} no incluye el servicio de reconocimiento de voz. Abre NovaTech en Google Chrome o Microsoft Edge para hablar con Nova; aquí puedes escribirle en el panel.`);
    }
    fail(RECOG_ERRORS.network);
  }
  const retryListen = useCallback(() => { stopSpeaking(); updateNova({ error: '' }); listen(true); }, [listen]);

  async function novaSpeakThenListen(text) {
    const n = novaRef.current;
    try { n.rec?.abort(); } catch {} // micrófono cerrado mientras Nova habla
    n.rec = null;
    n.lastSaid = text;
    updateNova({ said: text, state: 'speaking' });
    announce(text);
    await say(text, 'manual', { rate: NOVA_RATE });
    if (n.on) listen(true);
  }
  // Responde después de navegar (la página nueva corta la voz al cargar).
  const replyAfterNav = (href, text) => { novaRef.current.pending = text; router.push(href); };

  // Lo que Nova dice en voz alta a partir de una respuesta del chat.
  const spokenAnswer = (r) => {
    if (!r) return 'No pude responder ahora. Inténtalo de nuevo.';
    let txt = r.texto.replace(/•/g, '. ').replace(/\n+/g, ' ').replace(/S\/\s?(\d[\d,]*(?:\.\d{1,2})?)/g, (_, n) => soles(Number(n.replace(/,/g, ''))));
    const ps = (r.productos || []).slice(0, 3);
    if (ps.length > 1) txt += ` Por ejemplo: ${ps.map((p, i) => `${i + 1}, ${p.nombre}, ${soles(p.precio_final)}${p.stock === 0 ? ', agotado' : ''}`).join('. ')}.`;
    return `${txt} ¿Algo más?`;
  };

  // Lo que dice el usuario: unas pocas órdenes locales; todo lo demás se pregunta al chat de Nova.
  async function handleCommand(raw) {
    const t = plain(raw);
    const has = (rx) => rx.test(t);
    if (has(/^(terminar|termina|adios|chau|salir|cerrar|eso es todo|nada mas)\b|\b(terminar|adios)$/)) return endNova();
    if (has(/^(repite|repitelo|repetir|otra vez|puedes repetir|que dijiste)\b/)) return novaSpeakThenListen(novaRef.current.lastSaid || 'Aún no te he dicho nada.');
    if (has(/^(detente|silencio|callate)\b/)) { stopSpeaking(); return novaSpeakThenListen('Listo.'); }
    if (has(/(donde estoy|en que pagina)/)) return novaSpeakThenListen(pageHelp(path));
    // Respuesta a «¿Quisiera proceder con el pago?» en el carrito: sí → pago · no → tienda.
    if (cartAsk.current && location.pathname.startsWith('/carrito')) {
      const a = t.replace(/[.,;:!?¿¡]/g, ' ').replace(/\s+/g, ' ').trim();
      const go = (href, text) => { cartAsk.current = false; endNova(true); novaRef.current.pending = text; router.push(href); };
      if (/^(si|sip|claro|dale|ok|okay|de acuerdo|por supuesto|acepto|proceder|procede|pagar|quiero pagar|vamos)\b/.test(a)) {
        if (!user) {
          cartAsk.current = false; endNova(true);
          chat.setAfterLogin?.('/checkout/'); setAuthOpen('register');
          return dictateForm('register', 'Para pagar tienes que crear una cuenta.');
        }
        return go('/checkout/', 'Muy bien, vamos al pago.');
      }
      if (/^(no|nop|todavia no|aun no|ahora no|mejor no|seguir comprando)\b/.test(a)) return go('/tienda/', 'Está bien. Te llevo a la tienda para que sigas comprando.');
      if (/(eliminar|elimina|quitar|quita|borrar|borra|sacar)/.test(a)) {
        return novaSpeakThenListen('Para eliminar un artículo, apaga el micrófono con la tecla J, avanza con Tab hasta Eliminar y presiona Enter. ¿Quisiera proceder con el pago? Diga sí o no.');
      }
      return novaSpeakThenListen('No te entendí. ¿Quisiera proceder con el pago? Diga sí o no.');
    }
    // «Ver carrito», «pagar», «ir a ofertas», «mis pedidos»… (mismo intérprete que el panel escrito).
    if (navIntent(raw)) {
      const r = await chat.send(raw, { autoNav: false });
      // Sin sesión: se corta la conversación y se abre «Crear cuenta».
      // Con el narrador activo, Nova además completa los campos por voz.
      if (r.requiereCuenta) {
        endNova(true);
        chat.setOpen(false);
        setAuthOpen('register');
        if (narratorLive) return dictateForm('register', 'Tienes que crear una cuenta.');
        return say('Tienes que crear una cuenta. Completa el formulario con el teclado.', 'manual', { rate: NOVA_RATE });
      }
      const txt = spokenAnswer(r);
      if (location.pathname === r.navegar) return novaSpeakThenListen(txt); // ya estabas en esa vista
      return replyAfterNav(r.navegar, txt);
    }
    if (product && has(/^(lee|leer|describe|describir)\b.*\bproducto\b/)) return novaSpeakThenListen(productText(product));
    if (has(/(mi carrito|que tengo en el carrito|leer (el )?carrito)/)) {
      return novaSpeakThenListen(cart.length ? `Tienes ${cart.reduce((n, i) => n + i.cantidad, 0)} unidades en tu carrito: ${cart.map((i) => `${i.cantidad} ${i.nombre}`).join(', ')}. Total ${soles(cartSubtotal)}. ¿Algo más?` : 'Tu carrito está vacío. ¿Algo más?');
    }
    const r = await chat.send(raw);
    return novaSpeakThenListen(spokenAnswer(r));
  }
  cmdRef.current = handleCommand;

  // opts.panel === false: solo el micrófono (tecla J), sin abrir el panel de Nova.
  const startNova = useCallback(async (opts) => {
    const panel = opts?.panel !== false;
    if (panel) chat.setOpen(true);
    if (!recognitionSupported()) {
      notify('Tu navegador no permite conversar por voz. Usa Google Chrome o Microsoft Edge; puedes escribirle a Nova en el panel.', 'error');
      say('Tu navegador no permite conversar por voz. Puedes escribirme en el panel, o usar Chrome o Edge.');
      return;
    }
    if (novaRef.current.on) return;
    stopSpeaking();
    // Se pide el micrófono primero: así aparece el permiso y se detecta si no hay micrófono.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      startMeter(stream);
    } catch (e) {
      const msg = e?.name === 'NotFoundError' ? RECOG_ERRORS['audio-capture'] : e?.name === 'NotAllowedError' ? RECOG_ERRORS['not-allowed'] : `No se pudo usar el micrófono (${e?.name || 'error'}).`;
      notify(msg, 'error'); say(msg);
      return;
    }
    Object.assign(novaRef.current, { on: true, lang: 0, lastSaid: '', netFails: 0, localTried: false });
    updateNova({ on: true, heard: '', said: '', partial: '', error: '', level: 0 });
    await novaSpeakThenListen(opts?.greet || (panel
      ? 'Hola, soy Nova. Dime qué buscas o qué duda tienes; por ejemplo: monitor de menos de 1500 soles, o cómo pago mi pedido. Cuando suene el tono, es tu turno. Di terminar para cerrar.'
      : 'Micrófono activado. Dime qué buscas o qué duda tienes. Pulsa J para apagarlo.'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notify, say, chat]);
  const toggleNova = useCallback(() => (novaRef.current.on ? endNova() : startNova()), [endNova, startNova]);

  // Tecla J: abre «Hablar con Nova» con el micrófono ya encendido (no hace falta otra tecla) y, si ya
  // está abierto, lo cierra. En el carrito, mientras se pregunta si quiere pagar, J solo enciende el
  // micrófono para responder sí o no, sin abrir el panel.
  const pressJ = useCallback(() => {
    if (cartAsk.current && location.pathname.startsWith('/carrito')) {
      if (novaRef.current.on) endNova(); else startNova({ panel: false, greet: 'Micrófono activado. ¿Quisiera proceder con el pago? Diga sí o no.' });
      return;
    }
    if (chat.open) { endNova(true); chat.setOpen(false); return; }
    setAssistantOpen(false);
    startNova();
  }, [chat, startNova, endNova]);

  // La conversación termina al ocultar la pestaña o al cerrar el panel.
  useEffect(() => {
    const onVis = () => { if (document.hidden && novaRef.current.on) endNova(true); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [endNova]);
  useEffect(() => { if (!chat.open && novaRef.current.on) endNova(true); }, [chat.open, endNova]);
  // El producto abierto se comparte con el chat (para «¿este tiene stock?»).
  useEffect(() => { chat.setProductId(product?.id || null); }, [product, chat]);
  // ---- Crear cuenta por voz ----
  // Nova pregunta campo por campo (nombre, correo, número de DNI), escucha y lo escribe. La contraseña
  // nunca se dicta: al final lleva el foco a ese campo para escribirla con el teclado.
  // Órdenes durante el dictado: «anterior» (corregir el campo anterior), «siguiente» (saltar), «cancelar»,
  // «ya tengo cuenta» / «iniciar sesión» (pasa al formulario de ingreso y dicta solo el correo).
  const dictRef = useRef({ on: false, rec: null });
  const [dictating, setDictating] = useState(false);
  // Lo que se muestra en pantalla mientras se dicta: { state: 'speaking' | 'listening' | 'typing', q, heard }.
  const [dictInfo, setDictInfo] = useState(null);
  const [guideTick, setGuideTick] = useState(0); // tecla G: retomar la guía por voz del pago
  useEffect(() => { if (!dictating) setDictInfo(null); }, [dictating]);
  const STEPS = {
    register: [
      { id: 'af-nombre', ask: 'Ingresa tu nombre completo.', label: 'Nombre', clean: cleanName, valid: (v) => v.length >= 2, bad: 'No entendí tu nombre. Dilo otra vez.', spoken: (v) => v },
      { id: 'af-email', ask: 'Ingresa tu correo. Por ejemplo: juan punto pérez arroba gmail punto com.', label: 'Correo', clean: cleanEmail, valid: emailValid, bad: 'Ese correo no parece válido. Dilo otra vez, diciendo arroba y punto.', spoken: sayEmail },
      { id: 'af-doc', ask: 'Ingresa tu número de DNI, de 8 dígitos.', label: 'DNI', clean: (s) => cleanDigits(s, 8), valid: (v) => /^\d{8}$/.test(v), bad: 'El DNI debe tener 8 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
    ],
    login: [
      { id: 'af-email', ask: 'Ingresa el correo de tu cuenta.', label: 'Correo', clean: cleanEmail, valid: emailValid, bad: 'Ese correo no parece válido. Dilo otra vez, diciendo arroba y punto.', spoken: sayEmail },
    ],
    // Pago, paso «Datos de envío»: nombre y DNI solo si faltan; el teléfono (si ya está bien, solo se confirma).
    shipping: [
      { id: 'co-nombre', keep: true, quiet: true, ask: 'Di tu nombre completo.', label: 'Nombre', clean: cleanName, valid: (v) => v.trim().length >= 3, bad: 'No entendí tu nombre. Dilo otra vez.', spoken: (v) => v },
      { id: 'co-dni', keep: true, quiet: true, ask: 'Di tu número de DNI, de 8 dígitos.', label: 'DNI', clean: (s) => cleanDigits(s, 8), valid: (v) => /^\d{8}$/.test(v), bad: 'El DNI debe tener 8 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
      { id: 'co-telefono', keep: true, ask: 'Ingresa tu número de teléfono, de 9 dígitos.', label: 'Teléfono', clean: (s) => cleanDigits(s, 9), valid: (v) => /^\d{9}$/.test(v), bad: 'El teléfono debe tener 9 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
    ],
    // «Nueva dirección»: sin teléfono de contacto ni «Usar como dirección principal» (no hacen falta).
    address: [
      { id: 'addr-alias', ask: 'Ponle un nombre a la dirección, por ejemplo: casa o trabajo.', label: 'Alias', clean: cleanPlace, valid: (v) => v.length >= 2, bad: 'No entendí el nombre. Dilo otra vez, por ejemplo: casa.', spoken: (v) => v },
      { id: 'addr-destinatario', keep: true, ask: 'Di el nombre de quien recibe el pedido.', label: 'Destinatario', clean: cleanName, valid: (v) => v.length >= 3, bad: 'No entendí el nombre. Dilo otra vez.', spoken: (v) => v },
      { id: 'addr-direccion_linea1', ask: 'Di la dirección detallada: avenida, jirón o calle, con el número.', label: 'Dirección', clean: (s) => cleanText(s, 220), valid: (v) => v.length >= 5, bad: 'No entendí la dirección. Dila otra vez, con el número.', spoken: (v) => v },
      { id: 'addr-distrito', ask: 'Di el distrito.', label: 'Distrito', clean: cleanPlace, valid: (v) => v.length >= 2, bad: 'No entendí el distrito. Dilo otra vez.', spoken: (v) => v },
      { id: 'addr-provincia', ask: 'Di la provincia.', label: 'Provincia', clean: cleanPlace, valid: (v) => v.length >= 2, bad: 'No entendí la provincia. Dila otra vez.', spoken: (v) => v },
      { id: 'addr-departamento', ask: 'Di el departamento, o di siguiente para omitirlo.', label: 'Departamento', clean: cleanPlace, valid: (v) => v.length >= 2, bad: 'No entendí el departamento. Dilo otra vez, o di siguiente.', spoken: (v) => v },
      { id: 'addr-codigo_postal', ask: 'Di el código postal, de 5 dígitos.', label: 'Código postal', clean: (s) => cleanDigits(s, 5), valid: (v) => /^\d{5}$/.test(v), bad: 'El código postal debe tener 5 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
      { id: 'addr-referencia', ask: 'Di una referencia para encontrar la casa, o di siguiente para omitirla.', label: 'Referencia', clean: (s) => cleanText(s, 220), valid: (v) => v.length >= 2, bad: 'No entendí la referencia. Dila otra vez, o di siguiente.', spoken: (v) => v },
    ],
    // Pago con tarjeta. El número y el CVV se escriben con el teclado (keyboard): no pasan por el servicio de
    // reconocimiento de voz del navegador y nunca se leen en voz alta (del número solo los últimos 4).
    tarjeta: [
      { id: 'pay-titular', ask: 'Di el nombre del titular, como figura en la tarjeta.', label: 'Titular', clean: cleanName, valid: (v) => v.length >= 3, bad: 'No entendí el nombre. Dilo otra vez.', spoken: (v) => v },
      { id: 'pay-numero', keyboard: true, ask: 'Ahora escribe el número de la tarjeta con el teclado y presiona Enter. Por seguridad no se dicta.', valid: cardValid, bad: 'El número de tarjeta no es válido.', done: (v) => `Tarjeta terminada en ${sayDigits(v.replace(/\D/g, '').slice(-4))}.` },
      { id: 'pay-vence', ask: 'Di el mes y el año de vencimiento. Por ejemplo: doce, veintisiete.', label: 'Vencimiento', clean: cleanExpiry, valid: expiryValid, bad: 'La fecha no es válida o ya venció. Dila otra vez: primero el mes y luego el año.', spoken: (v) => `${+v.slice(0, 2)} del ${v.slice(2)}` },
      { id: 'pay-cvv', keyboard: true, auto: true, ask: 'Por último escribe el código de seguridad, los 3 dígitos del reverso, con el teclado.', valid: (v) => /^\d{3}$/.test(v), bad: 'El código debe tener 3 dígitos.', done: () => 'Código de seguridad escrito.' },
    ],
    yape: [
      { id: 'pay-yape-tel', keep: true, ask: 'Di el número de celular de Yape o Plin, de 9 dígitos.', label: 'Celular', clean: (s) => cleanDigits(s, 9), valid: (v) => /^9\d{8}$/.test(v), bad: 'El celular debe tener 9 dígitos y empezar con 9. Dilo otra vez.', spoken: sayDigits },
      { id: 'pay-ref', sel: '.pay-ref', ask: 'Di el código de operación, de 6 dígitos.', label: 'Código de operación', clean: (s) => cleanDigits(s, 6), valid: (v) => /^\d{6}$/.test(v), bad: 'El código debe tener 6 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
    ],
    transferencia: [
      { id: 'pay-banco', ask: 'Di el banco desde el que transferiste. Por ejemplo: BCP, Interbank o BBVA.', label: 'Banco', clean: cleanBank, valid: (v) => v.length >= 2, bad: 'No entendí el banco. Dilo otra vez.', spoken: (v) => v },
      { id: 'pay-ref', sel: '.pay-ref', ask: 'Di el número de operación, de 6 dígitos.', label: 'Número de operación', clean: (s) => cleanDigits(s, 6), valid: (v) => /^\d{6}$/.test(v), bad: 'El número debe tener 6 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
    ],
    factura: [
      { id: 'pay-ruc', ask: 'Di el número de RUC, de 11 dígitos.', label: 'RUC', clean: (s) => cleanDigits(s, 11), valid: (v) => /^\d{11}$/.test(v), bad: 'El RUC debe tener 11 dígitos. Dilo otra vez, número por número.', spoken: sayDigits },
      { id: 'pay-razon', ask: 'Di la razón social de la empresa.', label: 'Razón social', clean: (s) => cleanText(s, 150).replace(/\b(s\.?a\.?c|s\.?a\.?a|s\.?r\.?l|e\.?i\.?r\.?l|s\.?a)\b\.?/gi, (m) => m.replace(/\./g, '').toUpperCase()), valid: (v) => v.length >= 3, bad: 'No entendí la razón social. Dila otra vez.', spoken: (v) => v },
    ],
  };
  const waitForEl = async (sel, ms = 2000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const el = document.querySelector(sel); if (el) return el; await new Promise((r) => setTimeout(r, 60)); } return null; };
  // Escucha una sola respuesta con tiempo de sobra: espera hasta 40 s a que empieces a hablar y
  // termina 4 s después de que dejas de hablar. Si el navegador corta el micrófono por silencio,
  // se vuelve a abrir solo (conservando lo ya dicho).
  const WAIT_MS = 40000, PAUSE_MS = 4000;
  // Errores pasajeros del reconocimiento (en Edge, el servicio en la nube a veces responde «network» un
  // instante): se reintenta solo, hasta 4 veces seguidas, antes de dejar de dictar. Los permanentes cortan.
  const FATAL_RECOG = new Set(['not-allowed', 'service-not-allowed']);
  const listenOnce = () => new Promise((resolve) => {
    const n = novaRef.current;
    let said = '', silence = 0, done = false, rec = null, fails = 0, retryIn = 0;
    const finish = (v) => { if (done) return; done = true; clearTimeout(silence); clearTimeout(max); try { rec?.stop(); } catch {} resolve(v); };
    const max = setTimeout(() => finish(said.trim()), WAIT_MS);
    const open = () => {
      if (done || !dictRef.current.on) return finish('');
      const base = said;
      rec = createRecognizer(RECOGNITION_LANGS[n.lang] || 'es-PE', { local: !!n.local });
      rec.continuous = true;
      dictRef.current.rec = rec;
      rec.onresult = (ev) => {
        let fin = '', part = '';
        for (let i = 0; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) fin += `${r[0].transcript} `; else part += r[0].transcript; }
        said = `${base}${fin}${part}`;
        fails = 0; // volvió a entender: se reinicia la cuenta de errores
        setDictInfo((x) => (x ? { ...x, heard: said.trim() } : x));
        clearTimeout(silence); silence = setTimeout(() => finish(said.trim()), PAUSE_MS);
      };
      rec.onerror = (ev) => {
        if (ev.error === 'no-speech' || ev.error === 'aborted') return;
        if (FATAL_RECOG.has(ev.error) || ++fails > 4) { finish({ error: ev.error }); return; }
        if (ev.error === 'language-not-supported') n.lang = (n.lang + 1) % RECOGNITION_LANGS.length; // prueba otra variante de español
        retryIn = 500 * fails; // se vuelve a abrir al terminar (onend), con una pausa creciente
      };
      // Cortó por silencio o por un error pasajero: se sigue escuchando, conservando lo ya dicho.
      rec.onend = () => { if (!done) { const ms = retryIn || 150; retryIn = 0; setTimeout(open, ms); } };
      try { rec.start(); } catch { setTimeout(open, 400); }
    };
    open();
  });
  // Espera a que el cliente escriba un campo con el teclado: Enter con un valor válido (o, con auto, apenas
  // queda completo). Escape → 'cancel'. Si se deja de dictar → 'stop'.
  const waitTyped = (el, s) => new Promise((resolve) => {
    let poll = 0;
    const fin = (r) => { clearInterval(poll); el.removeEventListener('keydown', onKey); el.removeEventListener('input', onInput); resolve(r); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fin('cancel'); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation(); // Enter no envía el formulario
      if (s.valid(el.value)) { fin('ok'); return; }
      // Dato no válido: el campo se limpia solo y queda seleccionado para escribirlo otra vez.
      fillInput(el, ''); el.focus({ preventScroll: true });
      say(`${s.bad} Limpié el campo: escríbelo otra vez.`, 'manual', { rate: NOVA_RATE });
    };
    const onInput = () => { if (s.auto && s.valid(el.value)) setTimeout(() => fin('ok'), 50); };
    el.addEventListener('keydown', onKey);
    el.addEventListener('input', onInput);
    poll = setInterval(() => { if (!dictRef.current.on || !el.isConnected) fin('stop'); }, 300);
  });
  // Una pregunta con respuesta por voz (p. ej. «Diga tarjeta, yape o transferencia»). Devuelve el texto
  // normalizado, o null si no se pudo escuchar. Usa el mismo micrófono que el dictado.
  const askVoice = async (question) => {
    const d = dictRef.current;
    if (d.on || !recognitionSupported()) return null;
    d.on = true; setDictating(true);
    try {
      let q = question;
      for (let tries = 0; tries < 3 && d.on; tries++) {
        setDictInfo({ state: 'speaking', q: question, heard: '' });
        await say(q, 'manual', { rate: NOVA_RATE });
        if (!d.on) return null;
        beep();
        setDictInfo({ state: 'listening', q: question, heard: '' });
        const heard = await listenOnce();
        if (heard && typeof heard === 'object') {
          await say(RECOG_ERRORS[heard.error] || 'No pude usar el micrófono. Sigue con el teclado.', 'manual', { rate: NOVA_RATE });
          return null;
        }
        const t = plain(heard).replace(/[.,;:!?¿¡]/g, ' ').replace(/\s+/g, ' ').trim();
        if (t) return t;
        q = 'No te escuché. ' + question;
      }
      return null;
    } finally { d.on = false; d.rec = null; setDictating(false); }
  };
  const stopDictation = useCallback(() => { const d = dictRef.current; d.on = false; try { d.rec?.abort(); } catch {} d.rec = null; setDictating(false); }, []);

  // Devuelve true si se completaron todos los campos. opts.brief: sin la explicación inicial.
  const dictateForm = useCallback(async (mode = 'register', intro = '', opts = {}) => {
    const d = dictRef.current;
    if (d.on) return false;
    if (!recognitionSupported()) { say('Tu navegador no permite dictar por voz. Completa los campos con el teclado.'); return false; }
    d.on = true; setDictating(true);
    stopSpeaking();
    let steps = STEPS[mode], i = 0, misses = 0, finished = false;
    const kept = new Set();
    try {
      if (intro) await say(intro, 'manual', { rate: NOVA_RATE });
      if (d.on && !opts.brief) await say('Te ayudo a completarlo por voz. Después de cada pregunta, cuando suene el tono, responde. Di anterior para corregir, o cancelar para escribir tú.', 'manual', { rate: NOVA_RATE });
      while (d.on && i < steps.length) {
        const s = steps[i];
        const el = await waitForEl(s.sel || `#${s.id}`);
        if (!el || !d.on) break;
        // Campo que se escribe con el teclado (número de tarjeta, CVV): se espera a que quede válido.
        if (s.keyboard) {
          el.focus({ preventScroll: true });
          setDictInfo({ state: 'speaking', q: s.ask, heard: '' });
          await say(s.ask, 'manual', { rate: NOVA_RATE });
          setDictInfo({ state: 'typing', q: s.ask, heard: '' });
          const r = await waitTyped(el, s);
          if (r !== 'ok' || !d.on) { if (r === 'cancel') await say('Listo, dejo de guiarte. Puedes seguir con el teclado.', 'manual', { rate: NOVA_RATE }); break; }
          await say(s.done(el.value), 'manual', { rate: NOVA_RATE });
          i += 1; finished = i >= steps.length; continue;
        }
        // Campo que ya venía bien completo (p. ej. el teléfono de tu cuenta): solo se confirma (o se pasa en silencio).
        if (s.keep && !kept.has(s.id) && s.valid(el.value)) {
          kept.add(s.id);
          if (!s.quiet) { el.focus({ preventScroll: true }); await say(`${s.label}: ${s.spoken(el.value)}.`, 'manual', { rate: NOVA_RATE }); }
          i += 1; finished = i >= steps.length; continue;
        }
        el.focus({ preventScroll: true });
        setDictInfo({ state: 'speaking', q: s.ask, heard: '' });
        await say(s.ask, 'manual', { rate: NOVA_RATE });
        if (!d.on) break;
        beep();
        setDictInfo({ state: 'listening', q: s.ask, heard: '' });
        const heard = await listenOnce();
        if (!d.on) break;
        if (heard && typeof heard === 'object') {
          const msg = heard.error === 'network' && ['Brave', 'Opera', 'Vivaldi'].includes(browserName())
            ? `${browserName()} no incluye el reconocimiento de voz. Completa los campos con el teclado, o abre NovaTech en Chrome o Edge.`
            : RECOG_ERRORS[heard.error] || 'No pude usar el micrófono. Completa los campos con el teclado.';
          await say(msg, 'manual', { rate: NOVA_RATE }); break;
        }
        const cmd = plain(heard).replace(/[.,!?¿¡]/g, '');
        if (!cmd) { if (++misses >= 3) { await say('No te escucho. Puedes completar los campos con el teclado.', 'manual', { rate: NOVA_RATE }); break; } await say('No te escuché.', 'manual', { rate: NOVA_RATE }); continue; }
        misses = 0;
        if (/^(cancelar|cancela|terminar|salir|dejar|basta)\b/.test(cmd)) { await say('Listo, dejo de dictar. Puedes seguir con el teclado.', 'manual', { rate: NOVA_RATE }); break; }
        if (/^(anterior|atras|volver|corregir)\b/.test(cmd)) { i = Math.max(0, i - 1); continue; }
        if (/^(siguiente|saltar|omitir)\b/.test(cmd)) { i += 1; finished = i >= steps.length; continue; }
        if (mode === 'register' && /(ya tengo (una )?cuenta|iniciar sesion|inicia sesion|ingresar)/.test(cmd)) {
          setAuthOpen('login'); mode = 'login'; steps = STEPS.login; i = 0;
          await say('Bien, inicia sesión.', 'manual', { rate: NOVA_RATE }); continue;
        }
        const v = s.clean(heard);
        // Dato no válido: el campo se limpia solo y se vuelve a preguntar.
        if (!s.valid(v)) { fillInput(el, ''); await say(s.bad, 'manual', { rate: NOVA_RATE }); continue; }
        fillInput(el, v);
        setDictInfo({ state: 'speaking', q: `${s.label}: ${v}`, heard: '' });
        await say(`${s.label}: ${s.spoken(v)}.`, 'manual', { rate: NOVA_RATE });
        i += 1;
        finished = i >= steps.length;
      }
      if (finished && d.on && (mode === 'register' || mode === 'login')) {
        const pass = await waitForEl('#af-pass');
        pass?.focus({ preventScroll: true });
        await say(mode === 'register'
          ? 'Ahora escribe tu contraseña con el teclado, de al menos 8 caracteres. Por seguridad no se dicta. Luego pulsa Tab, confírmala y pulsa Enter. Tu cuenta se activará al instante, sin código.'
          : 'Ahora escribe tu contraseña con el teclado y pulsa Enter. Por seguridad no se dicta.', 'manual', { rate: NOVA_RATE });
      }
    } finally { d.on = false; d.rec = null; setDictating(false); }
    return finished;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say, setAuthOpen]);
  // Si se cierra el formulario, se deja de escuchar.
  useEffect(() => { if (!authOpen && dictRef.current.on) stopDictation(); }, [authOpen, stopDictation]);

  // ---- Modo accesible: al agregar al carrito, «Presione la tecla F para ir al carrito» ----
  // F (fuera del asistente y de los campos de texto) lleva al carrito. Sin sesión abre «Crear cuenta»
  // y completa los campos por voz, igual que cuando Nova te envía al carrito.
  const cartHint = useRef(false);
  useEffect(() => {
    if (!narratorLive) return;
    const onAdd = (e) => {
      if (novaRef.current.on) return; // en la conversación con Nova responde Nova
      cartHint.current = true;
      lastCard.current = document.activeElement?.closest?.('.pc') || lastCard.current;
      afterAdd.current = !!lastCard.current; // la próxima J = seguir comprando
      say(`${e.detail?.nombre || 'Producto'} agregado al carrito. Presione F para ir al carrito, o J para seguir comprando.`, 'manual');
    };
    window.addEventListener('nt:cart-add', onAdd);
    return () => window.removeEventListener('nt:cart-add', onAdd);
  }, [narratorLive, say]);
  // Enter sobre el nombre de un producto (tarjeta con botón de carrito): lo agrega al carrito.
  // J justo después de agregar: seguir comprando (el foco pasa al producto siguiente).
  // Van en fase de captura, antes que Enter del enlace y que el atajo general de J (micrófono).
  const lastCard = useRef(null);
  const afterAdd = useRef(false);
  useEffect(() => {
    if (!narratorLive) { afterAdd.current = false; return; }
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'enter') {
        const card = e.target?.matches?.('.pc .pc-name a') ? e.target.closest('.pc') : null;
        const add = card?.querySelector('.pc-add');
        if (!add) return; // tarjeta compacta (sin carrito): Enter abre el producto
        e.preventDefault(); e.stopPropagation();
        lastCard.current = card;
        if (add.disabled) { say('Este producto está agotado.', 'manual'); return; }
        add.click(); // dispara addToCart → aviso «agregado al carrito»
        return;
      }
      if (k !== 'j' || !afterAdd.current || !location.pathname.match(/^\/(tienda|categoria|ofertas|$)/)) { afterAdd.current = false; return; }
      if (e.target?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]')) return;
      e.preventDefault(); e.stopPropagation();
      afterAdd.current = false;
      stopSpeaking();
      const names = [...document.querySelectorAll('#contenido .pc .pc-name a')];
      const i = names.findIndex((a) => lastCard.current?.contains(a));
      const next = names[i + 1];
      if (next) { lastNavKey.current = Date.now(); focusNoJump(next); return; } // el narrador lee el producto siguiente
      // Era el último producto: a «Ofertas» en la barra de navegación.
      const end = document.querySelector('[data-a11y-end]') || document.querySelector('[data-a11y-start]');
      say('Ya no hay más productos en esta pagina. Estás en Ofertas, en el menú. Presiona Enter para ver las ofertas, o muévete con Tab.', 'manual');
      if (end) focusNoJump(end);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [narratorLive, say]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() !== 'f' || !narratorLive || !cartHint.current || e.defaultPrevented || e.repeat) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || assistantOpen || authOpen) return;
      if (e.target?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      stopSpeaking();
      if (!user) { chat.setAfterLogin?.('/carrito/'); setAuthOpen('register'); dictateForm('register', 'Tienes que crear una cuenta.'); return; }
      const resumen = cartSummary(cart, cartSubtotal);
      cartAsk.current = true;
      if (path.startsWith('/carrito')) { say(resumen, 'manual'); return; }
      novaRef.current.pending = resumen; // se dice al llegar (cambiar de página corta la voz)
      router.push('/carrito/');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [narratorLive, assistantOpen, authOpen, user, path, router, say, setAuthOpen, dictateForm, cart, cartSubtotal, chat]);

  // ---- Modo accesible en el carrito ----
  // Al llegar: resumen + «¿Quisiera proceder con el pago?». J enciende el micrófono y se responde sí o no.
  // (Si se llegó con la F, la pregunta ya va en lo que se dice al llegar.)
  useEffect(() => {
    if (!path.startsWith('/carrito')) { cartAsk.current = false; return; }
    if (!narratorLive) return;
    // El foco queda en el primer artículo: la flecha abajo lleva a su botón «Eliminar».
    const f = setTimeout(() => { const a = document.querySelector('#contenido .cart-item .cart-name'); if (a) focusNoJump(a); }, 300);
    if (novaRef.current.on || cartAsk.current || !cart.length) return () => clearTimeout(f);
    cartAsk.current = true;
    const t = setTimeout(() => say(cartSummary(cart, cartSubtotal), 'manual'), 500);
    return () => { clearTimeout(t); clearTimeout(f); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  // ---- Al llegar a otra página con el narrador activo: su guía corta y luego el control seleccionado ----
  // No se dice en el carrito ni en el pago (tienen su propia guía hablada), ni cuando Nova o el final de una
  // compra ya van a hablar al llegar (skipTip / pending).
  const skipTip = useRef(false);
  useEffect(() => {
    if (!narratorLive) { tipPath.current = path; return; }
    if (tipPath.current === path) return; // ya se dijo (p. ej. al pulsar F en esta página)
    tipPath.current = path;
    if (skipTip.current || novaRef.current.pending || /^\/(carrito|checkout)/.test(path)) { skipTip.current = false; return; }
    let alive = true;
    tipWaiting.current = true;
    const t = setTimeout(async () => {
      if (!alive || novaRef.current.on || dictRef.current.on || isManualSpeaking()) { tipWaiting.current = false; return; }
      const ok = await say(pageTip(path), 'manual');
      tipWaiting.current = false;
      if (!alive || !ok || isManualSpeaking()) return;
      const el = document.activeElement;
      const txt = el && el !== document.body && describe(el);
      if (txt) say(txt, 'narrator');
    }, 700);
    return () => { alive = false; clearTimeout(t); tipWaiting.current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, narratorLive]);

  // ---- Modo accesible en el pago, paso «Datos de envío» ----
  // 1) Teléfono (se confirma o se dicta). 2) Dirección: si hay, queda seleccionada y Enter continúa al pago;
  // si no hay, se abre «Nueva dirección», se completa por voz (sin teléfono ni «principal») y se guarda sola.
  useEffect(() => {
    if (!path.startsWith('/checkout') || !narratorLive) return;
    let alive = true;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const talk = (t) => say(t, 'manual', { rate: NOVA_RATE });
    (async () => {
      await sleep(900);
      while (alive && isManualSpeaking()) await sleep(150); // deja terminar «Vamos al pago»
      const tel = alive && await waitForEl('#co-telefono', 5000);
      if (!tel || !alive) return;
      for (let t = 0; alive && document.querySelector('.co-ship-loading') && t < 60; t++) await sleep(100);
      if (!alive) return;
      const ok = await dictateForm('shipping', 'Estás en Datos de envío.', { brief: true });
      if (!ok || !alive) return;
      let radio = document.querySelector('input[name="addr"]:checked') || document.querySelector('input[name="addr"]');
      if (!radio) {
        document.querySelector('.co-ship-add')?.click();
        if (!(await waitForEl('#addr-alias', 3000)) || !alive) return;
        const done = await dictateForm('address', 'Dirección de envío. No tienes direcciones guardadas, así que te abrí el formulario de nueva dirección.');
        const form = document.getElementById('addr-alias')?.closest('form');
        if (!done || !alive || !form) return;
        await talk('Guardando la dirección.');
        form.requestSubmit();
        for (let t = 0; alive && document.getElementById('addr-alias') && t < 80; t++) await sleep(100);
        if (document.getElementById('addr-alias')) {
          const why = document.querySelector('.addr-modal .err, .adf-err')?.textContent || 'revisa los campos marcados';
          await talk(`No se pudo guardar la dirección: ${why}.`);
          return;
        }
        radio = await waitForEl('input[name="addr"]:checked', 3000);
        if (!radio || !alive) return;
        focusNoJump(radio);
        await talk('Dirección guardada y elegida para tu pedido. Presione Enter para continuar al pago.');
        return;
      }
      const n = document.querySelectorAll('input[name="addr"]').length;
      focusNoJump(radio);
      await talk(`Dirección de envío: está elegida la ${String(radio.dataset.a11y || 'dirección guardada').toLowerCase()}. `
        + `Presione Enter para continuar al pago${n > 1 ? ', o use las flechas para elegir otra de tus direcciones' : ''}.`);
    })();
    return () => { alive = false; if (dictRef.current.on) stopDictation(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, narratorLive, guideTick]);
  // Un formulario encontró un campo con error: ya lo limpió y lo dejó seleccionado; el narrador dice por qué.
  useEffect(() => {
    if (!narratorLive) return;
    const onErr = (e) => {
      const { campo, mensaje } = e.detail || {};
      say(`${campo ? `${campo}: ` : ''}${mensaje || 'dato no válido'} Limpié el campo y quedó seleccionado: escríbelo otra vez${location.pathname.startsWith('/checkout') ? ', o pulsa G para que te vuelva a guiar' : ''}.`, 'manual');
    };
    window.addEventListener('nt:field-error', onErr);
    return () => window.removeEventListener('nt:field-error', onErr);
  }, [narratorLive, say]);
  // Alt + G en el pago: retoma la guía por voz si se canceló (vuelve a empezar el paso en el que estás).
  // Lleva Alt para no ser un atajo de una sola letra (WCAG 2.1.4).
  useEffect(() => {
    if (!narratorLive) return;
    const onKey = (e) => {
      if (e.key.toLowerCase() !== 'g' || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.defaultPrevented) return;
      if (!location.pathname.startsWith('/checkout') || dictRef.current.on || assistantOpen) return;
      e.preventDefault();
      stopSpeaking();
      setGuideTick((n) => n + 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [narratorLive, assistantOpen]);
  // Enter sobre una dirección del pago: la elige y continúa al pago.
  useEffect(() => {
    if (!narratorLive) return;
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (!location.pathname.startsWith('/checkout') || !e.target?.matches?.('input[name="addr"]')) return;
      e.preventDefault(); e.stopPropagation();
      if (!e.target.checked) e.target.click();
      stopSpeaking();
      setTimeout(() => document.querySelector('.co-next')?.click(), 60); // el paso 2 lo guía payFlow
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [narratorLive, say]);

  // ---- Modo accesible en el pago, paso 2 «Método de pago» ----
  // 1) «Diga tarjeta, yape / plin o transferencia» (micrófono). 2) Campos del método por voz (número de
  // tarjeta y CVV con el teclado). 3) «Diga boleta o factura» (y RUC / razón social por voz). 4) Se confirma
  // por voz el total y, con el pedido creado, se vuelve a la Tienda.
  useEffect(() => {
    if (!path.startsWith('/checkout') || !narratorLive) return;
    let alive = true, running = false, seen = false;
    const talk = (t) => say(t, 'manual', { rate: NOVA_RATE });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const pick = (sel) => { const b = document.querySelector(sel); b?.click(); return !!b; };
    async function payFlow() {
      await sleep(300);
      // Método de pago
      let metodo = null;
      for (let k = 0; k < 3 && alive && !metodo; k++) {
        const a = await askVoice(k ? 'No te entendí. Diga tarjeta, yape o plin, o transferencia.' : 'Paso 2: método de pago. Diga tarjeta, yape / plin o transferencia para seleccionar un método de pago.');
        if (a === null) return;
        metodo = /(tarjeta|credito|debito|visa|mastercard)/.test(a) ? 'tarjeta' : /(yape|plin|yapear)/.test(a) ? 'yape' : /(transferencia|transferir|banco|deposito)/.test(a) ? 'transferencia' : null;
      }
      if (!metodo || !alive) return;
      pick(`[data-pay="${metodo}"]`);
      const nombre = { tarjeta: 'Tarjeta de crédito o débito', yape: 'Yape o Plin', transferencia: 'Transferencia bancaria' }[metodo];
      if (!(await dictateForm(metodo, `Elegiste ${nombre}.`, { brief: true })) || !alive) return;
      // Comprobante
      let doc = null;
      for (let k = 0; k < 3 && alive && !doc; k++) {
        const a = await askVoice(k ? 'No te entendí. Diga boleta o factura.' : 'Tipo de comprobante. Diga boleta o factura.');
        if (a === null) return;
        doc = /boleta/.test(a) ? 'boleta' : /factura/.test(a) ? 'factura' : null;
      }
      if (!doc || !alive) return;
      pick(`[data-doc="${doc}"]`);
      if (doc === 'factura') { if (!(await dictateForm('factura', 'Elegiste factura.', { brief: true })) || !alive) return; }
      else await talk('Elegiste boleta.');
      // Confirmación del pago
      const btn = document.querySelector('.co-next');
      const monto = (btn?.textContent.match(/S\/\s?([\d,]+(?:\.\d{1,2})?)/) || [])[1];
      const total = monto ? soles(Number(monto.replace(/,/g, ''))) : 'el total indicado';
      let si = null;
      for (let k = 0; k < 3 && alive && si === null; k++) {
        const a = await askVoice(`${k ? 'No te entendí. ' : 'Todo listo. '}El total de tu pedido es ${total}. ¿Confirmas el pago? Diga sí o no.`);
        if (a === null) return;
        si = /^(si|sip|claro|confirmo|confirmar|dale|ok|de acuerdo|acepto)\b/.test(a) ? true : /^no\b/.test(a) ? false : null;
      }
      if (!si || !alive) { if (si === false) await talk('No confirmé el pedido. Puedes revisar los datos con Tab y confirmar con el botón Confirmar pedido, o pulsar Alt más G para que te vuelva a guiar.'); return; }
      await talk('Procesando el pago.');
      document.querySelector('.co-next')?.click();
      for (let t = 0; alive && !document.querySelector('#ok-title') && t < 150; t++) {
        await sleep(100);
        if (document.querySelector('.co-field.bad')) return; // campo con error (lo anuncia «nt:field-error»)
        const err = document.querySelector('.co-main .err[role="alert"]');
        if (err && !document.querySelector('.co-next')?.disabled) { await talk(`No se pudo completar el pedido: ${err.textContent}`); return; }
      }
      if (!document.querySelector('#ok-title')) return; // un campo con error: ya se limpió, quedó seleccionado y se anunció
      // Se queda en «¡Pedido confirmado!» mientras se anuncia; luego pasa solo a la Tienda,
      // con el foco en el primer producto (el narrador lo lee).
      const codigo = document.querySelector('.ok-page p b')?.textContent || '';
      await talk(`¡Pedido confirmado! Tu pedido ${codigo} fue registrado y te llegará un correo con su seguimiento. En unos segundos te llevo a la tienda.`);
      await sleep(3000);
      if (!document.querySelector('#ok-title')) return; // ya saliste de la confirmación por tu cuenta
      skipTip.current = true; // al llegar ya se dice «Estás en la tienda»
      router.push('/tienda/');
      const first = await waitForEl('#contenido .pc .pc-name a', 10000);
      if (!first || !location.pathname.startsWith('/tienda')) return;
      await sleep(300);
      await talk('Estás en la tienda.');
      lastNavKey.current = Date.now();
      focusNoJump(first);
    }
    const iv = setInterval(() => {
      const on = !!document.querySelector('#pay-title');
      if (!on) { seen = false; return; }
      if (seen || running || dictRef.current.on) return;
      seen = true; running = true;
      payFlow().finally(() => { running = false; });
    }, 300);
    return () => { alive = false; clearInterval(iv); if (dictRef.current.on) stopDictation(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, narratorLive, guideTick]);

  // Enter sobre «Eliminar» de un artículo: lo quita, lo dice y pasa al artículo siguiente.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' || !narratorLive || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (!location.pathname.startsWith('/carrito') || !e.target?.matches?.('.cart-del')) return;
      const li = e.target.closest('.cart-item[data-id]');
      if (!li) return;
      e.preventDefault(); e.stopPropagation();
      if (novaRef.current.on) endNova(true);
      const id = li.dataset.id;
      const items = [...document.querySelectorAll('#contenido .cart-item[data-id]')];
      const idx = items.indexOf(li);
      const rest = cart.filter((i) => String(i.id) !== id);
      removeFromCart(cart.find((i) => String(i.id) === id)?.id ?? id);
      const units = rest.reduce((n, i) => n + i.cantidad, 0);
      const total = rest.reduce((t, i) => t + i.precio * i.cantidad, 0);
      if (!rest.length) cartAsk.current = false;
      say(rest.length
        ? `${li.dataset.name} eliminado del carrito. ${units === 1 ? 'Te queda 1 unidad' : `Te quedan ${units} unidades`} por ${soles(total)}. ¿Quisiera proceder con el pago? Presione la tecla J para activar el micrófono y diga sí o no.`
        : `${li.dataset.name} eliminado del carrito. Tu carrito está vacío.`, 'manual');
      // El foco pasa al artículo siguiente (o al anterior); sin artículos, al botón «Ir a la tienda».
      setTimeout(() => {
        const left = [...document.querySelectorAll('#contenido .cart-item .cart-name')];
        const next = left[Math.min(idx, left.length - 1)] || document.querySelector('#contenido .cart-empty a, #contenido .cart-pay');
        if (next) focusNoJump(next);
      }, 120);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [narratorLive, cart, removeFromCart, say, endNova]);

  // ---- Atajos globales: Alt + J (Nova) y Alt + A (asistente) ----
  // WCAG 2.1.4: la J sola solo funciona con el narrador de la tienda activo (al apagarlo se desactiva).
  useEffect(() => {
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      // J (fuera de campos de texto): abre o cierra «Hablar con Nova», con el micrófono encendido.
      if (k === 'j' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat && !e.defaultPrevented) {
        if (!narratorLive) return;
        const typing = e.target?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]');
        if (!typing) { e.preventDefault(); pressJ(); }
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (k === 'j') { e.preventDefault(); pressJ(); } // Alt + J: lo mismo, también desde un campo de texto
      if (k === 'a') { e.preventDefault(); setAssistantOpen(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggleNova, pressJ, narratorLive]);
  useEffect(() => () => { try { novaRef.current.rec?.abort(); } catch {} stopSpeaking(); }, []);

  // «Restaurar vista habitual»: apaga ambos perfiles y el narrador.
  const restore = useCallback(() => { stopSpeaking(); setNarratorLive(false); setNeedsReactivate(false); savePrefs({ narrador: false }); notify('Vista habitual restaurada.'); }, [savePrefs, notify]);

  const value = useMemo(() => ({
    prefs, savePrefs, hydrated, assistantOpen, setAssistantOpen, voiceInfo,
    reading, say, stopReading, readGuide, readPage, readProduct, product, setProduct,
    narratorLive, needsReactivate, startNarrator, muteNarrator, restore,
    nova, startNova, endNova, toggleNova, retryListen, pressJ, dictateForm, stopDictation, dictating, dictInfo,
    // Se muestran los botones de accesibilidad salvo que haya respondido «No» (y el narrador esté apagado).
    showA11yUi: !prefs.sinAccesibilidad || narratorLive,
    announce,
  }), [announce, dictInfo, dictateForm, stopDictation, dictating, pressJ, retryListen, prefs, savePrefs, hydrated, assistantOpen, voiceInfo, reading, say, stopReading, readGuide, readPage, readProduct, product, narratorLive, needsReactivate, startNarrator, muteNarrator, restore, nova, startNova, endNova, toggleNova]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div ref={live} className="sr-only" aria-live="polite" role="status" />
    </Ctx.Provider>
  );
}
