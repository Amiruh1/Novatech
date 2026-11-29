'use client';
// RF-09 / HU-007: "Vistos recientemente" (hasta 8 productos, guardados por cuenta en el navegador).
// Solo con sesión iniciada; al cerrar sesión deja de mostrarse (RN-06).
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { money } from '@/lib/format';
import Icon from './Icon';

export default function RecentlyViewed({ exclude, title = 'Vistos recientemente' }) {
  const { user, seen, clearSeen, addToCart } = useApp();
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const list = seen.filter((p) => p.id !== exclude);

  // Las flechas solo se activan si hay más tarjetas de las que caben.
  const measure = () => {
    const el = track.current; if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => { measure(); window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }, [list.length]);
  if (!user || !list.length) return null;
  const scroll = (dir) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <section className="rv" aria-labelledby="rv-title">
      <header className="rv-head">
        <span className="rv-tile" aria-hidden="true"><Icon name="clock" size={20} /></span>
        <div className="rv-titles">
          <span className="rv-eyebrow">Tu historial</span>
          <h2 id="rv-title">{title} <small>{list.length} producto{list.length === 1 ? '' : 's'}</small></h2>
        </div>
        <div className="rv-actions">
          <button type="button" className="rv-clear" onClick={clearSeen}><Icon name="trash" size={15} /> Borrar historial</button>
          <button type="button" className="rv-arrow" onClick={() => scroll(-1)} disabled={edges.start} aria-label="Anteriores"><Icon name="chevron-left" size={18} /></button>
          <button type="button" className="rv-arrow" onClick={() => scroll(1)} disabled={edges.end} aria-label="Siguientes"><Icon name="chevron-right" size={18} /></button>
        </div>
      </header>

      <ul className="rv-track" ref={track} onScroll={measure}>
        {list.map((p) => {
          const descuento = p.en_oferta && p.precio > p.precio_final ? Math.round((1 - p.precio_final / p.precio) * 100) : 0;
          return (
            <li key={p.id} className="rv-card">
              <Link href={`/producto/?id=${p.id}`} className="rv-img" tabIndex={-1} aria-hidden="true">
                {p.imagen ? <img src={p.imagen} alt="" loading="lazy" /> : <Icon name="package" size={34} />}
                {descuento > 0 && <span className="rv-off">-{descuento}%</span>}
              </Link>
              <div className="rv-body">
                {p.marca && <span className="rv-brand">{p.marca}</span>}
                <Link href={`/producto/?id=${p.id}`} className="rv-name" title={p.nombre}>{p.nombre}</Link>
                <div className="rv-foot">
                  <span className="rv-price">{money(p.precio_final)}{descuento > 0 && <s>{money(p.precio)}</s>}</span>
                  <button type="button" className="rv-add" disabled={!p.stock} onClick={() => addToCart(p)}
                    aria-label={p.stock ? `Agregar ${p.nombre} al carrito` : `${p.nombre} sin stock`} title={p.stock ? 'Agregar al carrito' : 'Sin stock'}>
                    <Icon name="cart" size={16} />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
