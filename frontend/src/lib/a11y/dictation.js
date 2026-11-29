// Dictado de formularios por voz: convierte lo que dice el cliente en el valor de cada campo.
// Nunca se dictan contraseñas ni códigos: esos campos se escriben con el teclado.
const strip = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const NUM_WORDS = { cero: '0', uno: '1', una: '1', un: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9' };

/** «juan carlos pérez» → «Juan Carlos Pérez» (solo letras, espacios, apóstrofo y guion). */
export function cleanName(s) {
  return String(s || '').replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map((w) => (/^(de|del|la|las|los|y)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ')
    .replace(/^./, (c) => c.toUpperCase()).slice(0, 80);
}

/** Texto libre (dirección, referencias): sin el punto final que agrega el reconocimiento, con mayúscula inicial. */
export function cleanText(s, max = 220) {
  return String(s || '').replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '').replace(/^./, (c) => c.toUpperCase()).slice(0, max);
}
/** Solo letras (distrito, provincia, alias…), con mayúsculas en cada palabra. */
export const cleanPlace = (s) => cleanName(s).slice(0, 120);

/** Vencimiento de tarjeta: «12 27», «diciembre 2027», «0 3 / 28» → «1227» (MMAA). */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
export function cleanExpiry(s) {
  let t = ` ${strip(s).toLowerCase().replace(/septiembre/g, 'setiembre')} `;
  MONTHS.forEach((m, i) => { t = t.replace(new RegExp(`\\s${m}\\s`, 'g'), ` ${String(i + 1).padStart(2, '0')} `); });
  // «diez», «once», «doce» (mes) y «veinticinco» … «treinta y cinco» (año), por si el reconocimiento los escribe en letras.
  const TENS = { diez: '10', once: '11', doce: '12', veinte: '20', veintiuno: '21', veintidos: '22', veintitres: '23', veinticuatro: '24', veinticinco: '25', veintiseis: '26', veintisiete: '27', veintiocho: '28', veintinueve: '29', treinta: '30' };
  t = t.replace(/\streinta y (uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\s/g, (_, u) => ` 3${NUM_WORDS[u]} `);
  t = t.replace(/\s(\w+)(?=\s)/g, (all, w) => (TENS[w] ? ` ${TENS[w]}` : all));
  // Un mes de un dígito dicho solo («tres veintiocho») va con cero delante.
  t = t.replace(/^\s*(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|\d)\s+(\d{2,4})\s*$/, (_, m, y) => ` 0${NUM_WORDS[m] ?? m} ${y} `);
  let d = t.replace(/\s(del|de)\s/g, ' ').split(/[\s/.,-]+/).map((w) => NUM_WORDS[w] ?? w).join('').replace(/\D/g, '');
  if (d.length === 6) d = d.slice(0, 2) + d.slice(4); // MM + AAAA → MMAA
  if (d.length === 3) d = `0${d}`; // «3 28» → 0328
  return d.slice(0, 4);
}
export function expiryValid(v) {
  if (!/^\d{4}$/.test(v)) return false;
  const mm = +v.slice(0, 2), yy = 2000 + +v.slice(2);
  const now = new Date();
  return mm >= 1 && mm <= 12 && (yy > now.getFullYear() || (yy === now.getFullYear() && mm >= now.getMonth() + 1));
}
/** Número de tarjeta: algoritmo de Luhn (13 a 19 dígitos). */
export function cardValid(v) {
  const n = String(v || '').replace(/\D/g, '');
  let s = 0; for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; }
  return n.length >= 13 && n.length <= 19 && s % 10 === 0;
}
/** «banco de crédito» → «BCP», «interbank» → «Interbank»… (si no coincide, el texto tal cual). */
export function cleanBank(s) {
  const t = strip(s).toLowerCase();
  const BANKS = [[/bcp|credito/, 'BCP'], [/interbank/, 'Interbank'], [/bbva|continental/, 'BBVA'], [/scotia/, 'Scotiabank'],
    [/banbif|ban bif|interamericano/, 'BanBif'], [/nacion/, 'Banco de la Nación'], [/pichincha/, 'Banco Pichincha']];
  return BANKS.find(([rx]) => rx.test(t))?.[1] || cleanText(s, 60);
}

/** «juan punto pérez arroba gmail punto com» → «juan.perez@gmail.com». */
export function cleanEmail(s) {
  let t = ` ${strip(s).toLowerCase()} `;
  // (?=\s): así «punto punto» o «arroba arroba» seguidos también se convierten.
  t = t.replace(/\s(arroba|aroba|at)(?=\s)/g, ' @')
    .replace(/\s(punto|dot)(?=\s)/g, ' .')
    .replace(/\s(guion bajo|guion abajo|underscore)(?=\s)/g, ' _')
    .replace(/\s(guion|menos)(?=\s)/g, ' -')
    .replace(/\s(gmail|hotmail|outlook|yahoo|icloud|live)\s(com|es|pe)\s/g, ' $1.$2 '); // «gmail com» sin decir «punto»
  t = t.split(/\s+/).map((w) => NUM_WORDS[w] ?? w).join('');
  // El reconocimiento de voz suele cerrar la frase con un punto («…gmail.com.»): se quitan los signos sobrantes de los extremos.
  return t.replace(/[^a-z0-9@._+-]/g, '').replace(/^[._+-]+|[._+-]+$/g, '').replace(/\.{2,}/g, '.').slice(0, 120);
}
export const emailValid = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v);

/** «cuatro cinco 67 89…» → «456789…»: solo dígitos. */
export function cleanDigits(s, max = 8) {
  return strip(s).toLowerCase().split(/[\s,.-]+/).map((w) => NUM_WORDS[w] ?? w).join('').replace(/\D/g, '').slice(0, max);
}

/** Cómo se lee en voz lo que se escribió (el correo letra a letra en sus símbolos, el DNI dígito a dígito). */
export const sayEmail = (v) => v.replace(/@/g, ' arroba ').replace(/\./g, ' punto ').replace(/_/g, ' guion bajo ').replace(/-/g, ' guion ');
export const sayDigits = (v) => v.split('').join(' ');

/** Escribe en un campo controlado por React (dispara su onChange). */
export function fillInput(el, value) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
