// Órdenes de Nova para ir a una vista: «ver carrito», «pagar», «ir a ofertas», «mis pedidos»…
// Se usa igual para lo que se escribe en el panel y para lo que se dice por voz.
// Solo reconoce frases cortas de navegación: «¿cómo pago mi pedido?» sigue siendo una pregunta.
const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();

const FILLER = /^(por favor|porfa|nova|oye|hola|ya|ahora|quiero|quisiera|deseo|me gustaria|puedes|podrias|necesito|ayudame a|vamos a|voy a)\s+/;
const VERB = /^(ver|veo|ir|ve|vamos|anda|llevame|lleveme|llevarme|abre|abrir|abreme|muestrame|mostrar|mostrame|ensename|entrar|entra|regresar|regresa|volver|vuelve|dirigeme|redirigeme|pasa|pasar)\s+/;
const ARTICLE = /^(a|al|a la|a los|a las|en|en el|en la|el|la|los|las|mi|mis|de)\s+/;

const TARGETS = [
  { rx: /^(carrito|carro|carrito de compras?|bolsa|canasta|cesta)$/, href: '/carrito/', name: 'carrito' },
  { rx: /^(pagar|pago|a pagar|caja|checkout|finalizar( la)? compra|terminar( la)? compra|proceder al pago|realizar( el)? pago|hacer( el)? pago|comprar ya|completar( la)? compra)$/, href: '/checkout/', name: 'pagar' },
  { rx: /^(ofertas?|promociones|descuentos)$/, href: '/ofertas/', name: 'ofertas' },
  { rx: /^(tienda|catalogo|productos|todos los productos)$/, href: '/tienda/', name: 'tienda' },
  { rx: /^(inicio|pagina (de )?inicio|pagina principal|principal|home)$/, href: '/', name: 'inicio' },
  { rx: /^(pedidos|mis pedidos|compras|mis compras|ordenes)$/, href: '/mis-compras/', name: 'pedidos' },
  { rx: /^(favoritos|mis favoritos|lista de deseos)$/, href: '/favoritos/', name: 'favoritos' },
  { rx: /^(comparador|comparar|comparacion)$/, href: '/comparar/', name: 'comparador' },
  { rx: /^(cuenta|mi cuenta|perfil|mi perfil|configuracion)$/, href: '/configuracion/', name: 'cuenta' },
];

/**
 * Devuelve { href, name } si el texto es una orden de ir a una vista, o null.
 * @param {string} text
 */
export function navIntent(text) {
  let t = plain(text).replace(/\s+(por favor|porfa|nova|ahora|ya)$/, '');
  if (!t || t.split(' ').length > 7) return null;
  for (let k = 0; k < 6; k++) { // quita «quiero», «ir», «al», «mi»… en cualquier orden
    const before = t;
    t = t.replace(FILLER, '').replace(VERB, '').replace(ARTICLE, '');
    if (t === before) break;
  }
  const hit = TARGETS.find((x) => x.rx.test(t));
  return hit ? { href: hit.href, name: hit.name } : null;
}

/** Lo que Nova responde al llevarte a la vista (cart: [{cantidad, nombre}], subtotal en soles). */
export function navReply(name, { cart = [], money = (n) => `S/ ${n}` } = {}) {
  const units = cart.reduce((n, i) => n + (i.cantidad || 0), 0);
  const total = cart.reduce((n, i) => n + (i.cantidad || 0) * (i.precio ?? i.precio_final ?? 0), 0);
  switch (name) {
    case 'carrito': return units ? `Te llevé a tu carrito. Tienes ${units} ${units === 1 ? 'unidad' : 'unidades'} por ${money(total)}.` : 'Te llevé a tu carrito. Está vacío.';
    case 'pagar': return units ? `Te llevé a finalizar la compra. El total de tus productos es ${money(total)}.` : 'Tu carrito está vacío, así que te llevé al carrito. Agrega productos antes de pagar.';
    case 'ofertas': return 'Te llevé a las ofertas.';
    case 'tienda': return 'Te llevé a la tienda.';
    case 'inicio': return 'Te llevé a la página de inicio.';
    case 'pedidos': return 'Te llevé a tus pedidos.';
    case 'favoritos': return 'Te llevé a tus favoritos.';
    case 'comparador': return 'Te llevé al comparador.';
    case 'cuenta': return 'Te llevé a tu cuenta.';
    default: return 'Listo.';
  }
}
