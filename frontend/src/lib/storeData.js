import { api } from './api';

// Archivos de /public respetando NEXT_PUBLIC_BASE_PATH (GitHub Pages).
export const asset = (p) => `${process.env.NEXT_PUBLIC_BASE_PATH || ''}${p}`;

// Página de una categoría: /categoria/?c=laptops (slug; si no tiene, su id).
export const catHref = (c, sub) => `/categoria/?c=${encodeURIComponent(c.slug || c.id)}${sub ? `&sub=${sub}` : ''}`;
export const findCategory = (cats, key) => cats.find((c) => c.slug === key || c.id === key);

// RF-40: solo cuenta la oferta vigente (el backend la marca con en_oferta y precio_final).
export const discountOf =(p) => (p.en_oferta && p.precio_final < p.precio ? 1 - p.precio_final / p.precio : 0);

let cache = null;
/**
 * Categorías + resumen de productos para la portada y el menú lateral.
 * Se pide una sola vez por visita y lo comparten la cabecera y la tienda.
 */
export function loadStoreData() {
  cache ||= Promise.all([
    api('/catalog').catch(() => ({ categorias: [], marcas: [] })),
    api('/products', { query: { limit: 100 } }).then((r) => r.productos).catch(() => []),
  ]).then(([catalog, productos]) => {
    const byCat = {};
    for (const c of catalog.categorias) byCat[c.id] = { count: 0, image: null, featured: null };
    for (const p of productos) {
      const s = byCat[p.categoria_id];
      if (!s) continue;
      s.count += 1;
      if (!s.image && p.imagen) s.image = p.imagen;
      // Destacado del menú: la mayor oferta; si no hay, el primero con stock.
      if (!s.featured || discountOf(p) > discountOf(s.featured) || (!s.featured.stock && p.stock)) s.featured = p;
    }
    const ofertas = productos.filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a));
    return { categorias: catalog.categorias, marcas: catalog.marcas, byCat, ofertas, productos };
  });
  cache.catch(() => { cache = null; });
  return cache;
}
