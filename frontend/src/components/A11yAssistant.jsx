'use client';
// Asistente de accesibilidad: aparece al abrir o recargar la página (no al navegar entre secciones).
// Cuatro respuestas: lector de pantalla propio · visión reducida (opciones de visualización) ·
// narrador de la tienda (F) · no necesita ayuda (Escape).
// Teclas dentro del asistente (solo mientras está abierto, WCAG 2.1.4): F narrador · K o Escape cerrar.
import { useEffect, useRef, useState } from 'react';
import { useA11y, focusables, TEXT_SIZES, RESET_DISPLAY } from '@/context/A11yContext';
import { lockScroll } from '@/lib/scrollLock';
import Icon from './Icon';

const INTRO = 'Bienvenido a NovaTech. ¿Necesita ayuda de accesibilidad? Elija con Tab y Enter: uso un lector de pantalla, veo poco, o activar el narrador de la tienda con la tecla F. Si no la necesita, pulse Escape.';
// Teclas de la tienda. Navegación estándar: Tab, Mayús + Tab, Enter, Espacio, flechas y Escape.
export const KEYS = [
  ['Tab', 'Ir al siguiente enlace, botón o campo'],
  ['Mayús + Tab', 'Volver al anterior'],
  ['Enter', 'Activar enlaces y botones'],
  ['Espacio', 'Activar botones y marcar casillas'],
  ['Flechas', 'Desplazar la página; en grupos de opciones, sugerencias del buscador y fotos del producto: elegir'],
  ['Escape', 'Cerrar ventanas, menús y sugerencias'],
  ['Primer Tab', '«Saltar al contenido»: evita el menú'],
  ['Alt + A', 'Abrir este asistente y las opciones de visualización'],
  ['Alt + J', 'Abrir o cerrar «Hablar con Nova» con el micrófono'],
  ['Alt + G', 'En el pago, con el narrador: retomar la guía por voz'],
  ['F', 'En este asistente: activar el narrador de la tienda'],
  ['J', 'Solo con el narrador: Nova, o seguir comprando tras agregar un producto'],
  ['F (tras agregar)', 'Solo con el narrador: ir al carrito'],
];

/** Opciones de visualización para personas con visión reducida. */
export function DisplayOptions() {
  const a = useA11y();
  if (!a) return null;
  const p = a.prefs;
  const set = (patch) => a.savePrefs(patch);
  // Función (no componente): así React no vuelve a crear la casilla al cambiarla y el foco se queda en ella.
  const toggle = (k, label, hint) => (
    <label className="ax-opt" key={k}>
      <input type="checkbox" checked={!!p[k]} onChange={(e) => set({ [k]: e.target.checked })} />
      <span><b>{label}</b><small>{hint}</small></span>
    </label>
  );
  const changed = p.texto !== 100 || p.contraste || p.foco || p.espaciado || p.quieto;
  return (
    <div className="ax-display">
      <fieldset className="ax-sizes">
        <legend>Tamaño del texto</legend>
        <div className="ax-size-row">
          {TEXT_SIZES.map((t) => (
            <label key={t} className={`ax-size ${p.texto === t ? 'on' : ''}`}>
              <input type="radio" name="ax-texto" value={t} checked={p.texto === t} onChange={() => set({ texto: t })} />
              <span style={{ fontSize: 12 + (t - 100) / 12 }}>A</span> {t} %
            </label>
          ))}
        </div>
      </fieldset>
      {toggle('contraste', 'Alto contraste', 'Texto más oscuro, bordes marcados y enlaces subrayados')}
      {toggle('foco', 'Foco resaltado y controles grandes', 'Marco amarillo grueso y botones de al menos 44 píxeles')}
      {toggle('espaciado', 'Más espacio entre líneas y letras', 'Facilita la lectura')}
      {toggle('quieto', 'Sin animaciones', 'Detiene el carrusel y los efectos de movimiento')}
      {changed && <button type="button" className="ax-reset" onClick={() => { set(RESET_DISPLAY); a.announce('Vista habitual restaurada.'); }}>Restaurar vista habitual</button>}
    </div>
  );
}

export default function A11yAssistant() {
  const a = useA11y();
  const ref = useRef(null);
  const lastFocus = useRef(null);
  const introDone = useRef(false);
  const [hide, setHide] = useState(false);
  const [view, setView] = useState('ask'); // 'ask' | 'vision'
  const open = a?.assistantOpen;

  useEffect(() => {
    if (!open || !a) return;
    setView('ask');
    setHide(a.prefs.ocultarAsistente);
    lastFocus.current = document.activeElement;
    const unlock = lockScroll(); // la página de atrás no se mueve (también en el iPhone)
    const t = setTimeout(() => ref.current?.querySelector('[data-autofocus]')?.focus(), 60);
    // Presentación breve en voz. Si el navegador aún no permite hablar, se dirá con la primera tecla.
    // Con su propio lector de pantalla no se habla (serían dos voces a la vez): el lector lee la ventana.
    introDone.current = !!a.prefs.lector;
    if (!a.prefs.lector) a.say(INTRO, 'manual', { silent: true }).then((ok) => { if (ok) introDone.current = true; });
    return () => { clearTimeout(t); unlock(); lastFocus.current?.focus?.({ preventScroll: true }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!a || !open) return null;

  // Cerrar sin activar el narrador. declined: respondió «No» (X, «No necesito ayuda», Escape o K): se ocultan
  // el botón «Accesibilidad» y «Escuchar producto».
  const close = (declined = false, extra = {}) => {
    a.stopReading();
    const patch = { ...extra };
    if (hide !== a.prefs.ocultarAsistente && !('ocultarAsistente' in patch)) patch.ocultarAsistente = hide;
    if (declined && !a.narratorLive) patch.sinAccesibilidad = true;
    if (Object.keys(patch).length) a.savePrefs(patch);
    a.setAssistantOpen(false);
  };
  const decline = () => close(true);
  // F: activa el narrador y dice solo lo básico y lo de esta página (no la guía completa).
  const activate = () => { close(); a.startNarrator(); };
  // Lector de pantalla propio: la tienda no habla ni usa letras sueltas; no se vuelve a preguntar.
  const useReader = () => {
    if (a.narratorLive) a.muteNarrator();
    close(false, { lector: true, sinAccesibilidad: false, ocultarAsistente: true });
    setTimeout(() => a.announce('Listo. La tienda no usará su propia voz. Navegue con Tab. Alt más J abre a Nova y Alt más A estas opciones.'), 300);
  };
  // Visión reducida: muestra las opciones de visualización en esta misma ventana.
  const showVision = () => {
    a.stopReading();
    a.savePrefs({ sinAccesibilidad: false });
    setView('vision');
    setTimeout(() => ref.current?.querySelector('.ax-display input')?.focus(), 30);
  };
  const doneVision = () => close(false, { ocultarAsistente: true });

  const onKeyDown = (e) => {
    const k = e.key.toLowerCase();
    // F y K solo en la primera pantalla y sin modificadores (en las opciones son casillas normales).
    const plainKey = view === 'ask' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.target.matches('input[type=text], input[type=search], textarea');
    if (e.key === 'Escape') { e.preventDefault(); if (view === 'vision') doneVision(); else decline(); return; }
    if (k === 'k' && plainKey) { e.preventDefault(); decline(); return; }
    if (k === 'f' && plainKey) { e.preventDefault(); activate(); return; }
    // Primera tecla sin presentación (el navegador no dejó hablar al abrir): se dice ahora.
    if (!introDone.current && !['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Enter', ' '].includes(e.key)) { introDone.current = true; a.say(INTRO, 'manual', { silent: true }); }
    if (e.key === 'Tab') { // foco atrapado dentro del asistente (se sale con Escape)
      introDone.current = true; a.stopReading();
      const list = focusables(ref.current);
      if (!list.length) return;
      if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
    }
  };

  const vision = view === 'vision';
  return (
    <div className="ax-overlay">
      <div ref={ref} className="ax-dialog ax-simple" role="dialog" aria-modal="true" aria-labelledby="ax-title" aria-describedby="ax-desc" onKeyDown={onKeyDown}>
        <header className="ax-head">
          <span className="ax-badge" aria-hidden="true"><Icon name={vision ? 'eye' : 'a11y'} size={24} /></span>
          <div>
            <h2 id="ax-title">{vision ? 'Opciones de visualización' : '¿Necesita ayuda de accesibilidad?'}</h2>
            <p id="ax-desc">{vision
              ? 'Los cambios se aplican al instante y se recuerdan en este navegador.'
              : <>Elija una opción con <kbd>Tab</kbd> y <kbd>Enter</kbd>. Si no la necesita, pulse <kbd>Esc</kbd>.</>}</p>
          </div>
          <button type="button" className="ax-x" onClick={vision ? doneVision : decline} aria-label={vision ? 'Cerrar opciones' : 'No necesito ayuda, cerrar'}><Icon name="x" size={18} /></button>
        </header>

        {vision ? (
          <>
            <DisplayOptions />
            <div className="ax-answer">
              <button type="button" className="ax-guide ax-guide-sm" onClick={doneVision}><span className="ax-guide-copy"><b>Listo</b><small>Volver a la tienda</small></span><kbd className="ax-guide-key">Esc</kbd></button>
              <button type="button" className="ax-no" onClick={() => setView('ask')}>Volver a las opciones de ayuda</button>
            </div>
          </>
        ) : (
          <>
            <div className="ax-answer">
              <button type="button" className="ax-guide ax-guide-sm" onClick={useReader} data-autofocus>
                <span className="ax-guide-icon" aria-hidden="true"><Icon name="keyboard" size={20} /></span>
                <span className="ax-guide-copy"><b>Uso un lector de pantalla</b><small>NVDA, JAWS, VoiceOver o TalkBack: la tienda no hablará por su cuenta</small></span>
              </button>
              <button type="button" className="ax-guide ax-guide-sm" onClick={showVision}>
                <span className="ax-guide-icon" aria-hidden="true"><Icon name="eye" size={20} /></span>
                <span className="ax-guide-copy"><b>Veo poco</b><small>Texto más grande, alto contraste y foco resaltado</small></span>
              </button>
              <button type="button" className="ax-guide ax-guide-sm" onClick={activate}>
                <span className="ax-guide-icon" aria-hidden="true"><Icon name="volume" size={20} /></span>
                <span className="ax-guide-copy"><b>Activar el narrador de la tienda</b><small>Le guía por voz mientras avanza con Tab y Enter</small></span>
                <kbd className="ax-guide-key">F</kbd>
              </button>
              <button type="button" className="ax-no" onClick={decline}>No necesito ayuda <kbd>Esc</kbd></button>
            </div>
            <p className="ax-tip"><Icon name="mic" size={15} /> En cualquier página, <kbd>Alt</kbd> + <kbd>J</kbd> abre «Hablar con Nova» con el micrófono encendido.</p>

            {!a.prefs.lector && (
              <p className={`ax-voice ${a.voiceInfo.ok ? '' : 'bad'}`}>
                <Icon name="volume" size={15} />
                {!a.voiceInfo.ok ? 'Tu navegador no permite la lectura por voz; la guía escrita sigue disponible.'
                  : a.voiceInfo.name ? <>Voz: <b>{a.voiceInfo.name}</b>{a.voiceInfo.note && <> · {a.voiceInfo.note}</>}</> : 'Cargando voces del navegador…'}
              </p>
            )}

            <details className="ax-keys">
              <summary><Icon name="keyboard" size={16} /> Teclas de la tienda</summary>
              <table><tbody>{KEYS.map(([k, d]) => <tr key={k + d}><th scope="row"><kbd>{k}</kbd></th><td>{d}</td></tr>)}</tbody></table>
              <p>Las teclas de una sola letra (F, J, K) solo funcionan en esta ventana o con el narrador de la tienda activo; al apagar el narrador se desactivan.</p>
            </details>

            <footer className="ax-foot">
              <label className="ax-hide"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> No volver a preguntar</label>
            </footer>
          </>
        )}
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
        <button type="button" className="ax-bbtn" onClick={() => a.pressJ()}><Icon name="mic" size={15} /> Hablar con Nova <kbd>Alt + J</kbd></button>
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
      <button type="button" className="nova-x" onClick={() => a.endNova()} aria-label="Apagar el micrófono (Alt + J)"><Icon name="x" size={16} /></button>
    </aside>
  );
}
