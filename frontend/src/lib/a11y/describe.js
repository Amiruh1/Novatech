// Describe en voz el control que recibe el foco: «nombre, tipo, estado».
// Privacidad: nunca lee lo escrito en un campo, contraseñas, códigos ni datos de pago.
// Un elemento puede fijar su propia descripción con data-a11y="…" (p. ej. «Dirección guardada 1»).
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const SENSITIVE = /password|cc-|one-time-code|card|tarjeta|cvv|csc|otp|codigo|code|regcode|vence/i;

function labelOf(el) {
  if (el.dataset?.a11y) return el.dataset.a11y;
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  const by = el.getAttribute('aria-labelledby');
  if (by) { const t = by.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '); if (clean(t)) return t; }
  if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l && clean(l.textContent)) return l.textContent; }
  const wrap = el.closest('label');
  if (wrap) { const t = [...wrap.childNodes].filter((n) => n !== el && !(n.matches?.('input,select,textarea'))).map((n) => n.textContent).join(' '); if (clean(t)) return t; }
  // Campos dentro de un contenedor con <span> de etiqueta (formularios de la tienda).
  const field = el.closest('.co-field, .af-field, .acc-field, .adf-field, .field, .vt-field, .au-field');
  if (field && el.matches('input,select,textarea')) { const l = field.querySelector('label, span, .acc-label'); if (l && clean(l.textContent)) return l.textContent; }
  if (el.matches('input,textarea') && el.placeholder) return el.placeholder;
  const txt = clean(el.textContent);
  if (txt) return txt.length > 120 ? `${txt.slice(0, 117)}…` : txt;
  return el.title || el.querySelector?.('img[alt]')?.alt || '';
}

function roleOf(el) {
  const role = el.getAttribute('role');
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (role === 'switch' || (type === 'checkbox' && el.getAttribute('role') === 'switch')) return ['interruptor', el.checked || el.getAttribute('aria-checked') === 'true' ? 'activado' : 'desactivado'];
  if (role === 'radio' || type === 'radio') return ['opción', (el.checked || el.getAttribute('aria-checked') === 'true') ? 'seleccionada' : 'no seleccionada'];
  if (role === 'checkbox' || type === 'checkbox') return ['casilla', (el.checked || el.getAttribute('aria-checked') === 'true') ? 'marcada' : 'sin marcar'];
  if (role === 'tab') return ['pestaña', el.getAttribute('aria-selected') === 'true' ? 'seleccionada' : ''];
  if (role === 'option') return ['opción', el.getAttribute('aria-selected') === 'true' ? 'resaltada' : ''];
  if (role === 'combobox' || (tag === 'input' && type === 'search')) return ['campo de búsqueda', el.getAttribute('aria-expanded') === 'true' ? 'con sugerencias' : ''];
  if (role === 'menuitem') return ['opción de menú', ''];
  if (tag === 'select') {
    const opt = el.options?.[el.selectedIndex];
    return ['lista desplegable', opt ? `seleccionado: ${clean(opt.textContent)}` : ''];
  }
  if (tag === 'textarea') return ['área de texto', ''];
  if (tag === 'input') {
    if (type === 'password') return ['campo de contraseña', ''];
    if (type === 'email') return ['campo de correo', ''];
    if (type === 'number') return ['campo numérico', ''];
    if (type === 'date') return ['campo de fecha', ''];
    if (type === 'range') return ['control deslizante', ''];
    return ['campo de texto', ''];
  }
  if (tag === 'a' || role === 'link') return ['enlace', ''];
  if (tag === 'button' || role === 'button') {
    const st = [];
    if (el.getAttribute('aria-pressed') === 'true') st.push('activado');
    if (el.getAttribute('aria-expanded') === 'true') st.push('desplegado');
    else if (el.getAttribute('aria-expanded') === 'false') st.push('contraído');
    return ['botón', st.join(', ')];
  }
  if (/^h[1-6]$/.test(tag)) return ['título', ''];
  return ['', ''];
}

/** Texto a decir para el elemento enfocado, o '' si no hay nada que decir. */
export function describe(el) {
  if (!el || el === document.body) return '';
  const [role, state] = roleOf(el);
  let name = clean(labelOf(el)).replace(/\*/g, '');
  // Nunca se lee el contenido de campos sensibles; solo su etiqueta.
  if (el.matches?.('input,textarea') && SENSITIVE.test(`${el.type} ${el.autocomplete} ${el.id} ${el.name} ${el.className}`) && !name) name = 'dato protegido';
  const parts = [name, role, state];
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') parts.push('no disponible');
  if (el.getAttribute('aria-invalid') === 'true') parts.push('con error');
  if (el.required || el.getAttribute('aria-required') === 'true') parts.push('obligatorio');
  return parts.filter(Boolean).join(', ');
}

/** Solo el estado (para anunciar cambios del control enfocado: casillas, favoritos, etc.). */
export function describeState(el) {
  const [, state] = roleOf(el);
  return state;
}
