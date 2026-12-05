'use client';
// Panel lateral «Hablar con Nova»: preguntas escritas o por voz sobre la tienda y el catálogo.
// Nova no compra, no vacía el carrito ni modifica datos: solo responde y ofrece accesos.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useNovaChat, MAX_LEN } from '@/context/NovaChatContext';
import { useA11y } from '@/context/A11yContext';
import { useApp } from '@/context/AppContext';
import { money } from '@/lib/format';
import Icon from './Icon';
import { NovaIndicator, DictIndicator } from './A11yAssistant';

// El botón flotante se ve en toda la tienda, con o sin sesión; no en el panel de empresa.
// El panel también se abre con Alt + J en cualquier página (la J sola, solo con el narrador de la tienda).
const HIDE_ON = /^\/empresa/;
const QUICK = ['¿Qué categorías tienen?', 'Monitor de menos de 1500 soles', '¿Qué laptop tiene más RAM?', '¿Dónde está mi pedido?', '¿Qué productos están en oferta?', '¿Cómo pago mi pedido?', '¿Cuánto cuesta el envío?', '¿Puedo pedir factura?'];
const SHORTCUTS = [
  { label: 'Ver carrito', icon: 'cart', href: '/carrito/' },
  { label: 'Ofertas', icon: 'percent', href: '/ofertas/' },
  { label: 'Mis pedidos', icon: 'package', href: '/mis-compras/' },
  { label: 'Accesibilidad', icon: 'a11y', accion: 'abrir-accesibilidad' },
];

function VoiceBar({ a }) {
  const { state, partial, error, level } = a.nova;
  const label = { listening: 'Te escucho… habla ahora', speaking: 'Nova está hablando', thinking: 'Pensando…', error: 'No se pudo escuchar' }[state] || 'Conversación por voz';
  return (
    <div className={`nc-voice ${state}`} role="status">
      <span className="nc-voice-orb" aria-hidden="true"><Icon name={state === 'speaking' ? 'volume' : 'mic'} size={18} /></span>
      <div className="nc-voice-copy">
        <b>{label}</b>
        {state === 'listening' && (
          <span className="nova-meter" role="img" aria-label={level > 0.12 ? 'El micrófono capta sonido' : 'El micrófono no capta sonido'}>
            {[0.15, 0.35, 0.55, 0.75, 0.95].map((t) => <i key={t} className={level >= t ? 'on' : ''} />)}
            <em>{level > 0.12 ? 'Te oigo' : 'Sin sonido'}</em>
          </span>
        )}
        {partial && <small>“{partial}”</small>}
        {error && <small className="nc-voice-err">{error}</small>}
      </div>
      {state === 'error'
        ? <button type="button" className="nc-voice-btn" onClick={a.retryListen}>Reintentar</button>
        : <button type="button" className="nc-voice-btn" onClick={() => a.endNova()}>Terminar</button>}
    </div>
  );
}

export default function NovaChat() {
  const chat = useNovaChat();
  const a = useA11y();
  const { setAuthOpen } = useApp();
  const router = useRouter();
  const path = usePathname() || '/';
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const openerRef = useRef(null);
  const panelRef = useRef(null);
  const typeFocus = useRef(false); // abierto con el botón: foco en el campo de texto; con J: en el panel

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [chat?.messages.length, chat?.busy]);
  useEffect(() => {
    if (!chat?.open) return;
    // Con J el foco va al panel (no a escribir), así otra J lo cierra y la voz sigue al mando.
    const t = setTimeout(() => { (typeFocus.current ? inputRef.current : panelRef.current)?.focus(); typeFocus.current = false; }, 80);
    return () => clearTimeout(t);
  }, [chat?.open]);
  if (!chat || !a) return null;

  const close = () => { chat.setOpen(false); setMenu(false); openerRef.current?.focus?.(); };
  const send = async (q) => { const v = (q ?? text).trim(); if (!v || chat.busy) return; setText(''); setMenu(false); const r = await chat.send(v);
    // Sin sesión se abre «Crear cuenta»; con el narrador activo, Nova completa los campos por voz.
    if (r?.requiereCuenta) { chat.setOpen(false); if (a.narratorLive) a.dictateForm('register', 'Tienes que crear una cuenta.'); return; }
    if (r?.navegar && window.innerWidth < 720) { chat.setOpen(false); return; } inputRef.current?.focus(); };
  const act = (x, m) => {
    if (x.accion === 'abrir-accesibilidad') { a.setAssistantOpen(true); return; }
    // «Iniciar sesión» (p. ej. para ver tus pedidos): se cierra el panel para que se vea la ventana.
    if (x.accion === 'iniciar-sesion') { chat.setOpen(false); setAuthOpen('login'); return; }
    // Botón «Agregar …» cuando Nova encontró varios productos parecidos.
    if (x.accion === 'agregar') { const extra = chat.addFromNova(m?.productos?.find((p) => p.id === x.id), 1); if (extra) a.say(extra); return; }
    if (x.href) { router.push(x.href); if (window.innerWidth < 720) chat.setOpen(false); }
  };
  const last = [...chat.messages].reverse().find((m) => m.rol === 'nova');

  return (
    <>
      {!chat.open && !HIDE_ON.test(path) && (
        <button type="button" ref={openerRef} className="nc-fab" onClick={() => { typeFocus.current = true; chat.setOpen(true); }}
          aria-label="Hablar con Nova, asistente de la tienda. Atajo: Alt + J" aria-keyshortcuts="Alt+J" title="Hablar con Nova (Alt + J)">
          <span className="nc-fab-orb" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
          <span className="nc-fab-text">Hablar con Nova</span>
          <kbd className="nc-fab-key" aria-hidden="true">Alt+J</kbd>
        </button>
      )}

      {/* Micrófono encendido sin el panel (respuesta sí / no en el carrito): indicador flotante. */}
      {!chat.open && a.nova.on && <NovaIndicator />}
      {/* Llenado de formularios por voz: pregunta actual, micrófono y lo que se entendió. */}
      <DictIndicator />

      {chat.open && (
        <aside className="nc-panel" ref={panelRef} tabIndex={-1} role="dialog" aria-label="Nova, asistente de NovaTech. Pulsa Escape o Alt + J para cerrar" aria-keyshortcuts="Alt+J Escape" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
          <header className="nc-head">
            <span className="nc-avatar" aria-hidden="true"><Icon name="sparkle" size={20} /></span>
            <div className="nc-title">
              <b>Nova</b>
              <small>{chat.ia ? 'Asistente con IA · datos del catálogo' : 'Asistente de NovaTech · datos del catálogo'}</small>
            </div>
            {chat.messages.length > 0 && <button type="button" className="nc-icon" onClick={chat.clear} aria-label="Borrar conversación" title="Borrar conversación"><Icon name="trash" size={17} /></button>}
            <button type="button" className="nc-icon" onClick={close} aria-label="Cerrar el panel de Nova" title="Cerrar"><Icon name="x" size={18} /></button>
          </header>

          {a.nova.on && <VoiceBar a={a} />}

          <div className="nc-list" ref={listRef} role="log" aria-live="polite" aria-label="Conversación con Nova">
            {chat.messages.length === 0 && (
              <div className="nc-welcome">
                <span className="nc-welcome-orb" aria-hidden="true"><Icon name="sparkle" size={26} /></span>
                <h2>¡Hola! Soy Nova</h2>
                <p>Pregúntame por productos, precios y stock, o cómo pagar, envíos y comprobantes. Los precios salen siempre del catálogo.</p>
                <div className="nc-chips">{QUICK.slice(0, 4).map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>
              </div>
            )}
            {chat.messages.map((m) => (
              <div key={m.id} className={`nc-msg ${m.rol} ${m.error ? 'err' : ''}`}>
                {m.rol === 'nova' && <span className="nc-msg-avatar" aria-hidden="true"><Icon name="sparkle" size={13} /></span>}
                <div className="nc-bubble">
                  <span className="sr-only">{m.rol === 'user' ? 'Tú dijiste:' : 'Nova:'}</span>
                  <p>{m.texto}</p>
                  {m.productos?.length > 0 && (
                    <ul className="nc-products">
                      {m.productos.map((p) => (
                        <li key={p.id}>
                          <Link href={`/producto/?id=${p.id}`} className="nc-prod" onClick={() => window.innerWidth < 720 && chat.setOpen(false)}>
                            <span className="nc-prod-img">{p.imagen ? <img src={p.imagen} alt="" /> : <Icon name="package" size={18} />}</span>
                            <span className="nc-prod-copy">
                              <b>{p.nombre}</b>
                              <small>{[p.marca, p.stock === 0 ? 'Agotado' : `${p.stock} en stock`].filter(Boolean).join(' · ')}</small>
                            </span>
                            <span className="nc-prod-price">{money(p.precio_final)}{p.en_oferta && <s>{money(p.precio)}</s>}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.acciones?.length > 0 && (
                    <div className="nc-actions">{m.acciones.map((x) => <button key={x.label} type="button" onClick={() => act(x, m)}>{x.accion === 'agregar' && <Icon name="cart" size={13} />}{x.label} {x.accion !== 'agregar' && <Icon name="arrow-right" size={13} />}</button>)}</div>
                  )}
                </div>
              </div>
            ))}
            {chat.busy && <div className="nc-msg nova"><span className="nc-msg-avatar" aria-hidden="true"><Icon name="sparkle" size={13} /></span><div className="nc-bubble nc-typing" aria-label="Nova está escribiendo"><i /><i /><i /></div></div>}
            {!chat.busy && last?.sugerencias?.length > 0 && (
              <div className="nc-chips follow" aria-label="Preguntas sugeridas">{last.sugerencias.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>
            )}
          </div>

          {menu && (
            <div className="nc-menu" role="group" aria-label="Preguntas rápidas y accesos">
              <span className="nc-menu-title">Preguntas rápidas</span>
              {QUICK.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}
              <span className="nc-menu-title">Accesos directos</span>
              <div className="nc-menu-grid">{SHORTCUTS.map((s) => <button key={s.label} type="button" onClick={() => { setMenu(false); act(s); }}><Icon name={s.icon} size={16} /> {s.label}</button>)}</div>
            </div>
          )}

          <form className="nc-compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <button type="button" className={`nc-plus ${menu ? 'on' : ''}`} onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label="Preguntas rápidas y accesos directos"><Icon name="plus" size={18} /></button>
            <label className="sr-only" htmlFor="nc-input">Escribe tu pregunta para Nova</label>
            <textarea id="nc-input" ref={inputRef} rows={1} value={text} maxLength={MAX_LEN} placeholder="Escribe tu pregunta…"
              onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
            {a.nova.on
              ? <button type="button" className="nc-talk on" onClick={() => a.endNova()} aria-label="Terminar conversación por voz"><Icon name="stop" size={17} /></button>
              : <button type="button" className="nc-talk" onClick={a.startNova} aria-label="Hablar con Nova por voz" title="Hablar por voz"><Icon name="mic" size={17} /></button>}
            <button className="nc-send" disabled={!text.trim() || chat.busy} aria-label="Enviar pregunta"><Icon name="arrow-right" size={18} /></button>
          </form>
          <p className="nc-foot">{text.length > 800 ? `${text.length}/${MAX_LEN} caracteres · ` : ''}Nova puede equivocarse al entenderte; los precios y el stock vienen del catálogo.</p>
        </aside>
      )}
    </>
  );
}
