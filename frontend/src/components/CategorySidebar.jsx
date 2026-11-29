'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { catHref, loadStoreData } from '@/lib/storeData';
import { money } from '@/lib/format';
import Icon, { categoryIcon } from './Icon';

/**
 * Menú de categorías. Al pasar el ratón (o enfocar con Tab) por una categoría se
 * abre a la derecha un panel con sus subcategorías y el producto con mejor oferta.
 * Se muestra desplegado desde el botón CATEGORÍAS de la cabecera.
 */
export default function CategorySidebar({ variant = 'dropdown', onNavigate, id }) {
  const params = useSearchParams();
  const [data, setData] = useState(null);
  const [active, setActive] = useState(null);
  const closeTimer = useRef(null);
  const currentKey = (usePathname() || '').startsWith('/categoria') ? params.get('c') : null;

  useEffect(() => { loadStoreData().then(setData); }, []);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const open = (cid) => { clearTimeout(closeTimer.current); setActive(cid); };
  const closeSoon = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setActive(null), 120); };
  const done = () => { setActive(null); onNavigate?.(); };

  const cats = data?.categorias || [];
  const cat = cats.find((c) => c.id === active);
  const info = cat ? data.byCat[cat.id] : null;
  const f = info?.featured;

  return (
    <nav id={id} className={`cat-side is-${variant}`} aria-label="Categorías"
      onMouseLeave={closeSoon}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && active) { e.stopPropagation(); setActive(null); } }}>
      <ul className="cat-side-list">
        {!data && [0, 1, 2, 3].map((k) => <li key={k} className="cat-side-skel" aria-hidden="true" />)}
        {cats.map((c) => {
          const isCurrent = currentKey != null && (currentKey === c.slug || currentKey === c.id);
          return (
            <li key={c.id} onMouseEnter={() => open(c.id)}>
              <Link href={catHref(c)} onClick={done} onFocus={() => open(c.id)}
                className={`cat-side-item ${active === c.id ? 'hover' : ''} ${isCurrent ? 'current' : ''}`}
                aria-current={isCurrent ? 'page' : undefined}>
                <span className="cat-side-icon"><Icon name={categoryIcon(c.nombre)} size={19} /></span>
                <span className="cat-side-name">{c.nombre}</span>
                <Icon name="chevron-right" size={15} className="cat-side-arrow" />
              </Link>
            </li>
          );
        })}
      </ul>

      <Link href="/ofertas/" className="cat-side-promo" onClick={done} onMouseEnter={closeSoon}>
        <Icon name="sparkle" size={22} />
        <span><strong>Ofertas de la semana</strong><small>Precios especiales</small></span>
        <Icon name="arrow-right" size={16} />
      </Link>

      {cat && (
        <div className="cat-flyout" onMouseEnter={() => open(cat.id)} onMouseLeave={closeSoon}>
          <div className="cat-flyout-main">
            <span className="eyebrow">Categoría</span>
            <h3>{cat.nombre}</h3>
            {cat.descripcion && <p className="muted">{cat.descripcion}</p>}
            {cat.subcategorias.length > 0 ? (
              <ul className="cat-flyout-subs">
                {cat.subcategorias.map((s) => (
                  <li key={s.id}><Link href={catHref(cat, s.id)} onClick={done}>{s.nombre}</Link></li>
                ))}
              </ul>
            ) : <p className="muted">Descubre todo lo que tenemos en esta categoría.</p>}
            <Link href={catHref(cat)} className="cat-flyout-all" onClick={done}>Ver todo en {cat.nombre} <Icon name="arrow-right" size={15} /></Link>
          </div>
          {f && (
            <Link href={`/producto/?id=${f.id}`} className="cat-flyout-feat" onClick={done}>
              <span className="eyebrow">{f.en_oferta ? 'Mejor oferta' : 'Destacado'}</span>
              <span className="cat-flyout-img">{f.imagen ? <img src={f.imagen} alt="" /> : <Icon name={categoryIcon(cat.nombre)} size={54} />}</span>
              <strong>{f.nombre}</strong>
              <span className="cat-flyout-price">{money(f.precio_final)}{f.en_oferta && <s>{money(f.precio)}</s>}</span>
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}
