export const money = (n) => `S/ ${Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const dateTime = (iso) => (iso ? new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const FREE_FROM = Number(process.env.NEXT_PUBLIC_FREE_SHIPPING_FROM ?? 500);
// RF-32: tarifa de envío por zona (la misma tabla que backend/src/lib/shipping.js; el backend decide el cobro).
export const SHIPPING_ZONES = [
  { id: 'lima', nombre: 'Lima Metropolitana', costo: 10 },
  { id: 'callao', nombre: 'Callao', costo: 12 },
  { id: 'lima-prov', nombre: 'Lima provincias', costo: 18 },
  { id: 'costa', nombre: 'Costa (Arequipa, La Libertad, Piura, Ica…)', costo: 22 },
  { id: 'nacional', nombre: 'Resto del país', costo: 28 },
];
export const SHIP_COST = SHIPPING_ZONES[0].costo; // tarifa mínima (Lima Metropolitana)
const COSTA = ['arequipa', 'la libertad', 'lambayeque', 'piura', 'ica', 'ancash', 'tacna', 'moquegua', 'tumbes'];
const normTxt = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export function shippingZone(dir) {
  const prov = normTxt(dir?.provincia);
  const dep = normTxt(dir?.departamento) || prov;
  if (prov === 'callao' || dep === 'callao') return SHIPPING_ZONES[1];
  if (prov === 'lima' || prov === 'lima metropolitana') return SHIPPING_ZONES[0];
  if (dep === 'lima') return SHIPPING_ZONES[2];
  if (COSTA.includes(dep)) return SHIPPING_ZONES[3];
  return SHIPPING_ZONES[4];
}
/** Envío según la dirección; gratis desde FREE_FROM. Sin dirección aún: null (se calcula al elegirla). */
export const shippingFor = (subtotal, dir) => (subtotal >= FREE_FROM ? 0 : dir && typeof dir === 'object' ? shippingZone(dir).costo : null);
export const STATUS_LABEL = { pendiente: 'Pendiente', pagado: 'Pagado', preparando: 'Preparando', 'en camino': 'En camino', entregado: 'Entregado', cancelado: 'Cancelado', reembolsado: 'Reembolsado' };
export const NEXT_STATES = {
  pendiente: ['pagado', 'cancelado'], pagado: ['preparando', 'cancelado', 'reembolsado'], preparando: ['en camino', 'cancelado'],
  'en camino': ['entregado'], entregado: ['reembolsado'], cancelado: [], reembolsado: [],
};
