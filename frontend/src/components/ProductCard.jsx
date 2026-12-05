'use client';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { money } from '@/lib/format';
import { soles } from '@/context/A11yContext';
import Icon from './Icon';

export function ProductImage({ p, className }) {
  return p.imagen ? <img src={p.imagen} alt={p.nombre} loading="lazy" className={className} /> : <span aria-hidden="true">{p.nombre.slice(0, 2).toUpperCase()}</span>;
}

// "S/ 4,990" grande; los céntimos solo se muestran si existen.
function BigPrice({ value }) {
  const n = Number(value || 0);
  const decimals = Math.round(n * 100) % 100 !== 0;
  return (
    <span className="pc-price"><small>S/</small> {n.toLocaleString('es-PE', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: 2 })}</span>
  );
}

/** compact: versión del carrusel de ofertas (sin botón de carrito). */
export default function ProductCard({ p, compact = false }) {
  const { addToCart, toggleFav, favs, compare, toggleCompare } = useApp();
  // RF-40: solo cuenta como oferta si está vigente (el backend lo indica con en_oferta / precio_final).
  const offer = p.en_oferta ?? (p.precio_final != null && p.precio_final < p.precio);
  const ahorro = offer ? p.precio - p.precio_final : 0;
  const inCompare = compare.some((x) => x.id === p.id);
  const descuento = offer ? Math.round((ahorro / p.precio) * 100) : 0;
  const isFav = favs.includes(p.id);
  const href = `/producto/?id=${p.id}`;
  // Lo que dice el narrador al llegar al producto: nombre, precio, oferta y disponibilidad.
  const say = [p.nombre, `precio ${soles(p.precio_final)}`, offer && `en oferta, antes ${soles(p.precio)}`,
    p.stock === 0 ? 'agotado' : p.stock <= 3 ? `quedan ${p.stock}` : 'disponible'].filter(Boolean).join(', ')
    // Modo accesible: Enter sobre el nombre agrega al carrito (lo maneja A11yContext).
    + (!compact && p.stock > 0 ? '. Presione Enter para agregar al carrito' : '');

  return (
    <article className={`pc ${compact ? 'compact' : ''}`}>
      <div className="pc-tags">
        {descuento > 0 && <span className="pc-discount" title="Con descuento">-{descuento}%</span>}
        {p.categoria && <span className="pc-chip">{p.categoria}</span>}
      </div>
      <button className={`pc-fav ${isFav ? 'on' : ''}`} onClick={() => toggleFav(p.id)} aria-pressed={isFav} aria-label={isFav ? `Quitar ${p.nombre} de favoritos` : `Agregar ${p.nombre} a favoritos`}>
        <Icon name="heart" size={17} filled={isFav} />
      </button>
      <button className={`pc-cmp ${inCompare ? 'on' : ''}`} onClick={() => toggleCompare(p)} aria-pressed={inCompare}
        aria-label={inCompare ? `Quitar ${p.nombre} del comparador` : `Comparar ${p.nombre}`} title={inCompare ? 'Quitar del comparador' : 'Comparar'}>
        <Icon name="layers" size={16} />
      </button>
      <Link href={href} className="pc-img" tabIndex={-1} aria-hidden="true"><ProductImage p={p} /></Link>
      <div className="pc-body">
        <span className="pc-brand">{p.marca || p.categoria || 'NovaTech'}</span>
        <h3 className="pc-name"><Link href={href} title={p.nombre} data-a11y={say}>{p.nombre}</Link></h3>
        {!compact && (
          <p className="pc-meta">
            <span><b>Stock:</b> {p.stock > 10 ? 'Más de 10' : p.stock}</span>
            {p.sku && <span><b>Ref.:</b> {p.sku}</span>}
          </p>
        )}
        <div className="pc-price-row">
          <div>
            <BigPrice value={p.precio_final} />
            {offer && <span className="pc-old">{money(p.precio)}</span>}
          </div>
          {offer && <span className="pc-save"><small>Ahorra</small>{money(ahorro).replace(/\.00$/, '')}</span>}
        </div>
        {offer && <span className="pc-offer-tag">Con descuento</span>}
        {p.stock === 0 ? <span className="badge bad">Agotado</span> : p.stock <= 3 ? <span className="badge pendiente">¡Últimas {p.stock}!</span> : null}
        {!compact && (
          <button className="btn btn-primary pc-add" disabled={!p.stock} onClick={() => addToCart(p)} aria-label={p.stock ? `Agregar ${p.nombre} al carrito` : `${p.nombre}: sin stock`} data-a11y={`Agregar ${p.nombre} al carrito`}>
            <Icon name="cart" size={17} /> {p.stock ? 'Agregar al carrito' : 'Sin stock'}
          </button>
        )}
      </div>
    </article>
  );
}
