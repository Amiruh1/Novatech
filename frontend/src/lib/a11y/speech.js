// Voz del navegador (speechSynthesis). No se envía nada a la tienda; la voz la genera el sistema
// (puede ser local o en línea, según el navegador). Se prioriza español de Perú / Latinoamérica.
const PREF = ['es-PE', 'es-MX', 'es-419', 'es-US', 'es-CO', 'es-AR', 'es-CL'];

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** Espera brevemente a que el navegador cargue las voces (Chrome las carga de forma asíncrona). */
export function loadVoices(timeout = 1500) {
  if (!speechSupported()) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); resolve(speechSynthesis.getVoices()); };
    const t = setTimeout(done, timeout);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

/** Elige la mejor voz en español. Devuelve { voice, note } (note avisa si no es latinoamericana). */
export function pickVoice(voices) {
  const es = voices.filter((v) => /^es([-_]|$)/i.test(v.lang));
  const norm = (l) => l.replace('_', '-').toLowerCase();
  for (const lang of PREF) {
    const list = es.filter((v) => norm(v.lang) === lang.toLowerCase());
    // Entre varias del mismo país, se prefieren las "naturales" / en línea (suenan mejor).
    const best = list.find((v) => /natural|online|neural/i.test(v.name)) || list[0];
    if (best) return { voice: best, note: '' };
  }
  if (es.length) return { voice: es.find((v) => /natural|online/i.test(v.name)) || es[0], note: `Solo encontramos una voz en español de otra variante (${es[0].lang}). No se instala ninguna voz adicional.` };
  return { voice: null, note: 'Tu navegador no tiene voces en español; se usará la voz predeterminada del sistema.' };
}

let current = null;
/**
 * Lee un texto. kind: 'manual' (guía, producto: tiene prioridad) o 'narrator' (no interrumpe una lectura manual).
 * Devuelve una promesa que se resuelve al terminar (true) o falla si el navegador no permite hablar.
 */
export function speak(text, { voice, kind = 'manual', rate = 1 } = {}) {
  if (!speechSupported() || !text) return Promise.resolve(false);
  if (kind === 'narrator' && current?.kind === 'manual' && speechSynthesis.speaking) return Promise.resolve(false);
  speechSynthesis.cancel();
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || 'es-PE';
    if (voice) u.voice = voice;
    u.rate = rate;
    const me = { kind, u };
    current = me;
    // Chrome a veces no avisa el final de una lectura larga: se da por terminada tras un tiempo estimado.
    const guard = setTimeout(() => { if (current === me) current = null; resolve(true); }, 4000 + text.length * 90);
    u.onend = () => { clearTimeout(guard); if (current === me) current = null; resolve(true); };
    u.onerror = (e) => {
      clearTimeout(guard);
      if (current === me) current = null;
      // 'interrupted' / 'canceled' = otra lectura tomó su lugar: no es un error.
      if (e.error === 'interrupted' || e.error === 'canceled') resolve(false); else reject(e);
    };
    speechSynthesis.speak(u);
    // Chrome a veces deja la cola en pausa tras cambiar de pestaña.
    if (speechSynthesis.paused) speechSynthesis.resume();
  });
}
export function stopSpeaking() { if (speechSupported()) speechSynthesis.cancel(); current = null; }
export const isManualSpeaking = () => current?.kind === 'manual' && speechSupported() && speechSynthesis.speaking;

// ---- Reconocimiento de voz (conversación con Nova) ----
export const recognitionSupported = () => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
// Idiomas a probar en orden: si el servicio no acepta uno, se usa el siguiente.
export const RECOGNITION_LANGS = ['es-PE', 'es-419', 'es-MX', 'es-US', 'es-ES'];
/** Navegador actual (para explicar errores de voz). Brave y Opera no tienen el servicio de voz en línea de Google. */
export function browserName() {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  if (navigator.brave) return 'Brave';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Vivaldi/.test(ua)) return 'Vivaldi';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return '';
}
const Rec = () => window.SpeechRecognition || window.webkitSpeechRecognition;
/**
 * Reconocimiento en el propio equipo (sin internet), si el navegador lo ofrece (Chrome reciente).
 * Devuelve 'available' | 'downloadable' | 'downloading' | 'unavailable'.
 */
export async function onDeviceStatus(lang) {
  const R = Rec();
  try {
    if (R?.available) return await R.available({ langs: [lang], processLocally: true });
    if (R?.availableOnDevice) return await R.availableOnDevice(lang);
  } catch {}
  return 'unavailable';
}
export async function installOnDevice(lang) {
  const R = Rec();
  try {
    if (R?.install) return !!(await R.install({ langs: [lang], processLocally: true }));
    if (R?.installOnDevice) return !!(await R.installOnDevice(lang));
  } catch {}
  return false;
}
export function createRecognizer(lang = 'es-PE', { local = false } = {}) {
  const R = Rec();
  const r = new R();
  r.lang = lang;
  if (local) { try { r.processLocally = true; } catch {} try { r.mode = 'ondevice-only'; } catch {} }
  r.interimResults = true; // muestra lo que va entendiendo mientras hablas
  r.maxAlternatives = 1;
  r.continuous = false;
  return r;
}
