'use client';
// Asistente de accesibilidad: aparece al abrir o recargar la página (no al navegar entre secciones).
// El narrador empieza apagado: F lo activa, cierra la ventana y lee la guía.
// Teclas dentro del asistente: F activar narrador · J conversar con Nova · K o Escape cerrar sin narrador.
import { useEffect, useRef, useState } from 'react';
import { useA11y, focusables } from '@/context/A11yContext';
import { lockScroll } from '@/lib/scrollLock';
import Icon from './Icon';

const INTRO = 'Bienvenido a NovaTech. ¿Usted es una persona con discapacidad visual? Si es así, pulse la tecla F: se activará el narrador y le explicaré cómo usar la tienda. Si no, cierre esta ventana con el botón Cerrar o la tecla Escape.';
const KEYS = [
  ['F', 'Sí: activar el narrador y escuchar la guía'],
  ['J', 'Abrir o cerrar «Hablar con Nova»; el micrófono se enciende solo (en cualquier página)'],
  ['Enter en una sección', 'Ir directo al primer producto (por ejemplo, en Ofertas)'],
  ['Enter en un producto', 'Con el narrador: agregarlo al carrito'],
  ['F', 'Después de agregar un producto: ir al carrito'],
  ['J', 'Después de agregar un producto: seguir con el siguiente'],
  ['G', 'En el pago: retomar la guía por voz'],
  ['Alt + A', 'Volver a abrir este asistente'],
  ['K o Escape', 'Cerrar el asistente sin activar el narrador'],
  ['↓ o →', 'Siguiente control'],
  ['↑ o ←', 'Control anterior'],
  ['Enter', 'Activar botones y enlaces, y marcar o desmarcar casillas'],
];

export default function A11yAssistant() {
  const a = useA11y();
  const ref = useRef(null);
  const lastFocus = useRef(null);
  const introDone = useRef(false);
  const [hide, setHide] = useState(false);
  const open = a?.assistantOpen;

  useEffect(() => {
    if (!open || !a) return;
    setHide(a.prefs.ocultarAsistente);
    lastFocus.current = document.activeElement;
    const unlock = lockScroll(); // la página de atrás no se mueve (también en el iPhone)
    const t = setTimeout(() => ref.current?.querySelector('[data-autofocus]')?.focus(), 60);
    // Presentación breve en voz. Si el navegador aún no permite hablar, se dirá con la primera tecla.
    introDone.current = false;
    a.say(INTRO, 'manual', { silent: true }).then((ok) => { if (ok) introDone.current = true; });
    return () => { clearTimeout(t); unlock(); lastFocus.current?.focus?.({ preventScroll: true }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!a || !open) return null;

  // Cerrar sin activar el narrador. declined: respondió «No» (X, «No, cerrar», Escape o K): se ocultan el
  // botón «Accesibilidad» y «Escuchar producto». Con J (hablar con Nova) solo se cierra.
  const close = (declined = false) => {
    a.stopReading();
    const patch = {};
    if (hide !== a.prefs.ocultarAsistente) patch.ocultarAsistente = hide;
    if (declined && !a.narratorLive) patch.sinAccesibilidad = true;
    if (Object.keys(patch).length) a.savePrefs(patch);
    a.setAssistantOpen(false);
  };
  const decline = () => close(true);
  // F: activa el narrador y dice solo lo básico y lo de esta página (no la guía completa).
  const activate = () => { close(); a.startNarrator(); };

  const onKeyDown = (e) => {
    const typing = e.target.matches('input[type=text], input[type=search], textarea');
    const k = e.key.toLowerCase();
    const plainKey = !typing && !e.altKey && !e.ctrlKey && !e.metaKey;
    if (e.key === 'Escape' || (k === 'k' && plainKey)) { e.preventDefault(); decline(); return; }
    if (k === 'f' && plainKey) { e.preventDefault(); activate(); return; }
    if (k === 'j' && plainKey && !e.repeat) { e.preventDefault(); close(); a.pressJ(); return; }
    // Primera tecla sin presentación (el navegador no dejó hablar al abrir): se dice ahora.
    if (!introDone.current && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { introDone.current = true; if (e.key !== 'Enter' && e.key !== ' ') a.say(INTRO, 'manual', { silent: true }); }
    if (e.key === 'Tab') { // foco atrapado dentro del asistente
      const list = focusables(ref.current);
      if (!list.length) return;
      if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
    }
  };

  return (
    <div className="ax-overlay">
      <div ref={ref} className="ax-dialog ax-simple" role="dialog" aria-modal="true" aria-labelledby="ax-title" aria-describedby="ax-desc" onKeyDown={onKeyDown}>
        <header className="ax-head">
          <span className="ax-badge" aria-hidden="true"><Icon name="a11y" size={24} /></span>
          <div>
            <h2 id="ax-title">¿Usted es una persona con discapacidad visual?</h2>
            <p id="ax-desc">Pulse <kbd>F</kbd> para decir que sí: se activa el narrador y le explica cómo usar la tienda. Si no, cierre esta ventana.</p>
          </div>
          <button type="button" className="ax-x" onClick={decline} aria-label="No, cerrar"><Icon name="x" size={18} /></button>
        </header>

        <div className="ax-answer">
          <button type="button" className="ax-guide" onClick={activate} data-autofocus>
            <span className="ax-guide-icon" aria-hidden="true"><Icon name="volume" size={22} /></span>
            <span className="ax-guide-copy"><b>Sí, activar el narrador</b><small>Le guía por voz con las flechas y Enter</small></span>
            <kbd className="ax-guide-key">F</kbd>
          </button>
          <button type="button" className="ax-no" onClick={decline}>No, cerrar <kbd>Esc</kbd></button>
        </div>
        <p className="ax-tip"><Icon name="mic" size={15} /> En cualquier página, la tecla <kbd>J</kbd> abre «Hablar con Nova» con el micrófono encendido.</p>

        <p className={`ax-voice ${a.voiceInfo.ok ? '' : 'bad'}`}>
          <Icon name="volume" size={15} />
          {!a.voiceInfo.ok ? 'Tu navegador no permite la lectura por voz; la guía escrita sigue disponible.'
            : a.voiceInfo.name ? <>Voz: <b>{a.voiceInfo.name}</b>{a.voiceInfo.note && <> · {a.voiceInfo.note}</>}</> : 'Cargando voces del navegador…'}
        </p>

        <details className="ax-keys">
          <summary><Icon name="keyboard" size={16} /> Atajos de teclado</summary>
          <table><tbody>{KEYS.map(([k, d]) => <tr key={d}><th scope="row"><kbd>{k}</kbd></th><td>{d}</td></tr>)}</tbody></table>
          <p>F y K solo funcionan en esta ventana. J funciona en cualquier página, salvo mientras escribes en un campo.</p>
        </details>

        <footer className="ax-foot">
          <label className="ax-hide"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> No volver a preguntar</label>
        </footer>
      </div>
    </div>
  );
}

/** Barra «Tus ayudas»: con el narrador activo o una lectura en curso. */
export function A11yBar() {
  const a = useA11y();
  if (!a?.hydrated) return null;
  const any = a.prefs.narrador || a.narratorLive || a.reading;
  if (!any) return null;
  return (
    <div className="ax-bar" role="region" aria-label="Tus ayudas de accesibilidad">
      <div className="container ax-bar-row">
        <span className="ax-bar-title"><Icon name="a11y" size={17} /> Tus ayudas</span>
        <span className="ax-bar-spacer" />
        {a.narratorLive
          ? <button type="button" className="ax-bbtn on" onClick={a.muteNarrator}><Icon name="volume" size={15} /> Silenciar narrador</button>
          : <button type="button" className="ax-bbtn" onClick={a.startNarrator}><Icon name="volume" size={15} /> {a.prefs.narrador ? 'Reactivar narrador' : 'Activar narrador'}</button>}
        <button type="button" className="ax-bbtn" onClick={a.readPage}><Icon name="file" size={15} /> Escuchar ayuda de esta página</button>
        {a.product && <button type="button" className="ax-bbtn" onClick={a.readProduct}><Icon name="package" size={15} /> Escuchar producto</button>}
        {a.reading && <button type="button" className="ax-bbtn stop" onClick={a.stopReading}><Icon name="stop" size={15} /> Detener lectura</button>}
        <button type="button" className="ax-bbtn" onClick={() => a.pressJ()}><Icon name="mic" size={15} /> Hablar con Nova <kbd>J</kbd></button>
        <button type="button" className="ax-bbtn" onClick={() => a.setAssistantOpen(true)}><Icon name="a11y" size={15} /> Asistente</button>
      </div>
    </div>
  );
}
/** Indicador del llenado por voz (crear cuenta, dirección, pago): qué se pregunta, si escucha y qué entendió. */
export function DictIndicator() {
  const a = useA11y();
  const d = a?.dictInfo;
  if (!d) return null;
  const label = { listening: 'Te escucho… habla ahora', speaking: 'Nova está hablando', typing: 'Escribe con el teclado' }[d.state];
  return (
    <aside className={`nova-ind dict ${d.state}`} aria-hidden="true">
      <span className="nova-orb"><Icon name={d.state === 'listening' ? 'mic' : d.state === 'typing' ? 'keyboard' : 'volume'} size={20} /></span>
      <div className="nova-copy">
        <b>{label}</b>
        <small className="nova-q">{d.q}</small>
        {d.heard && <small className="nova-partial">“{d.heard}”</small>}
      </div>
      <button type="button" className="nova-x" tabIndex={-1} onClick={() => { a.stopReading(); a.stopDictation(); }} title="Dejar de dictar"><Icon name="x" size={16} /></button>
    </aside>
  );
}
/** Indicador de la conversación con Nova: estado, volumen del micrófono, lo que va entendiendo y errores. */
export function NovaIndicator() {
  const a = useA11y();
  if (!a?.nova.on) return null;
  const { state, heard, said, partial, error, level } = a.nova;
  const label = { listening: 'Nova te escucha… habla ahora', speaking: 'Nova está hablando', thinking: 'Nova está pensando…', paused: 'Nova está en pausa', error: 'No se pudo escuchar' }[state] || 'Nova';
  const bars = [0.15, 0.35, 0.55, 0.75, 0.95];
  return (
    <aside className={`nova-ind ${state}`} aria-label="Conversación con Nova">
      <span className="nova-orb" aria-hidden="true"><Icon name={state === 'speaking' ? 'volume' : 'mic'} size={20} /></span>
      <div className="nova-copy">
        <b>{label}</b>
        {state === 'listening' && (
          <span className="nova-meter" role="img" aria-label={level > 0.12 ? 'El micrófono capta sonido' : 'El micrófono no capta sonido'}>
            {bars.map((t) => <i key={t} className={level >= t ? 'on' : ''} />)}
            <em>{level > 0.12 ? 'Te oigo' : 'Sin sonido del micrófono'}</em>
          </span>
        )}
        {partial && <small className="nova-partial">“{partial}…”</small>}
        {error && <small className="nova-err" role="alert">{error}</small>}
        {!partial && !error && heard && <small>Tú: “{heard}”</small>}
        {!error && said && state !== 'listening' && <small className="nova-said">{said}</small>}
        {(state === 'paused' || state === 'error') && <button type="button" className="nova-retry" onClick={a.retryListen}><Icon name="mic" size={14} /> Volver a escuchar</button>}
      </div>
      <button type="button" className="nova-x" onClick={() => a.endNova()} aria-label="Apagar el micrófono (J)"><Icon name="x" size={16} /></button>
    </aside>
  );
}