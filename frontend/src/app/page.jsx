'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import RecentlyViewed from '@/components/RecentlyViewed';
import Icon, { categoryIcon } from '@/components/Icon';
import { api } from '@/lib/api';
import { FREE_FROM, money } from '@/lib/format';
import { asset, catHref, loadStoreData } from '@/lib/storeData';

const BENEFITS = [
  { icon: 'truck', title: 'Envíos a todo el Perú', text: `Gratis desde ${money(FREE_FROM).replace(/\.00$/, '')}` },
  { icon: 'support', title: 'Atención personalizada', text: 'Te asesoramos en tu compra' },
  { icon: 'shield', title: 'Productos originales', text: 'Compra con respaldo' },
  { icon: 'card', title: 'Pagos seguros', text: 'Tarjeta, Yape y transferencia' },
];

// Sin animaciones: preferencia del sistema o la opción «Sin animaciones» de la tienda (WCAG 2.2.2).
const reducedMotion = () => typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-quieto'));

/** Carrusel: primero el banner de la marca y después los banners creados en el panel. */
function HeroBanner({ banners }) {
  const router = useRouter();
  const slides = [{ id: 'brand', brand: true }, ...banners];
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const n = slides.length;
  useEffect(() => {
    if (n < 2 || hold || reducedMotion()) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 7000);
    return () => clearInterval(t);
  }, [n, hold]);

  return (
    <section className="hero" aria-roledescription="carrusel" aria-label="Promociones"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      {slides.map((b, k) => (
        <div key={b.id || k} className={`hero-slide ${k === i ? 'on' : ''} ${b.brand || b.imagen ? 'brand' : ''}`} aria-hidden={k !== i}>
          {b.brand ? (
            // Todo el banner lleva a la tienda; el texto ya está dentro de la imagen.
            <button className="hero-brand" tabIndex={k === i ? 0 : -1} onClick={() => router.push('/tienda/')}
              aria-label="NovaTech, tecnología con carácter. Laptops, monitores, teclados y mouse. Ir a la tienda">
              <img src={asset('/brand/banner-novatech.png')} alt="" />
            </button>
          ) : b.imagen ? (
            // Banner con imagen diseñada: se muestra completa (el texto va en la imagen) y lleva a su enlace.
            <button className="hero-brand" tabIndex={k === i ? 0 : -1} onClick={() => b.enlace && router.push(b.enlace)}
              aria-label={[b.titulo, b.subtitulo].filter(Boolean).join('. ')} style={b.enlace ? undefined : { cursor: 'default' }}>
              <img src={b.imagen.startsWith('/') ? asset(b.imagen) : b.imagen} alt="" />
            </button>
          ) : (
            <div className="hero-copy">
              <span className="eyebrow">NovaTech</span>
              <h2>{b.titulo}</h2>
              {b.subtitulo && <p>{b.subtitulo}</p>}
              {b.enlace && <Link href={b.enlace} className="hero-cta" tabIndex={k === i ? 0 : -1}>Comprar ahora <Icon name="arrow-right" size={16} /></Link>}
            </div>
          )}
        </div>
      ))}
      {n > 1 && (
        <>
          <button className="hero-arrow prev" aria-label="Promoción anterior" onClick={() => setI((i - 1 + n) % n)}><Icon name="chevron-left" size={18} /></button>
          <button className="hero-arrow next" aria-label="Promoción siguiente" onClick={() => setI((i + 1) % n)}><Icon name="chevron-right" size={18} /></button>
          <div className="hero-dots">
            {slides.map((b, k) => <button key={b.id || k} className={k === i ? 'on' : ''} aria-label={`Ver promoción ${k + 1}`} aria-current={k === i} onClick={() => setI(k)} />)}
          </div>
        </>
      )}
    </section>
  );
}

// RF-16 / HU-007 CA-4: vitrinas en carrusel (destacados y ofertas, por separado).
function Rail({ id, eyebrow, title, href, linkText, products }) {
  const ref = useRef(null);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: reducedMotion() ? 'auto' : 'smooth' });
  if (!products.length) return null;
  return (
    <section className="block" aria-labelledby={`${id}-title`}>
      <div className="section-head">
        <h2 id={`${id}-title`}><span className="eyebrow">{eyebrow}</span>{title}</h2>
        <div className="row" style={{ gap: 8 }}>
          <Link href={href} className="link-btn">{linkText} <Icon name="arrow-right" size={16} /></Link>
          <button className="rail-arrow" aria-label={`${title}: anteriores`} onClick={() => scroll(-1)}><Icon name="chevron-left" size={18} /></button>
          <button className="rail-arrow" aria-label={`${title}: siguientes`} onClick={() => scroll(1)}><Icon name="chevron-right" size={18} /></button>
        </div>
      </div>
      <div className="rail-track" ref={ref}>
        {products.map((p) => <ProductCard key={p.id} p={p} compact />)}
      </div>
    </section>
  );
}

export default function Inicio() {
  const router = useRouter();
  const [store, setStore] = useState(null);
  const [banners, setBanners] = useState([]);
  const [destacados, setDestacados] = useState([]);

  // Enlaces antiguos (/?ofertas=1, /?categoria=…, /?q=…), p. ej. de banners ya guardados.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('ofertas') === '1') router.replace('/ofertas/');
    else if (p.get('categoria')) router.replace(`/categoria/?c=${encodeURIComponent(p.get('categoria'))}`);
    else if (p.get('q') || p.get('marca')) router.replace(`/tienda/?${p.toString()}`);
  }, [router]);

  useEffect(() => {
    loadStoreData().then(setStore);
    api('/banners').then((r) => setBanners(r.banners)).catch(() => {});
    api('/products', { query: { destacados: 1, limit: 12 } }).then((r) => setDestacados(r.productos)).catch(() => {});
  }, []);

  const cats = store?.categorias || [];
  // La portada muestra una selección: hasta 8 ofertas y los 8 productos más nuevos que no salen en ellas.
  const ofertas = (store?.ofertas || []).slice(0, 8);
  const nuevos = (store?.productos || []).filter((p) => !ofertas.includes(p)).slice(0, 8);

  return (
    <>
      <HeroBanner banners={banners} />

      <section className="benefits" aria-label="Por qué comprar en NovaTech">
        {BENEFITS.map((b) => (
          <div className="benefit" key={b.title}>
            <span className="benefit-icon"><Icon name={b.icon} size={22} /></span>
            <div><strong>{b.title}</strong><span>{b.text}</span></div>
          </div>
        ))}
      </section>

      {cats.length > 0 && (
        <section className="block" aria-labelledby="cats-title">
          <div className="section-head">
            <h2 id="cats-title"><span className="eyebrow">Explora</span>Nuestras categorías</h2>
            <Link href="/tienda/" className="link-btn">Ver toda la tienda <Icon name="arrow-right" size={16} /></Link>
          </div>
          <div className="tiles">
            {cats.slice(0, 4).map((c) => {
              return (
                <Link key={c.id} href={catHref(c)} className="tile">
                  <span className="tile-copy"><strong>{c.nombre}</strong><small>Ver productos →</small></span>
                  <span className="tile-art"><Icon name={categoryIcon(c.nombre)} size={56} /></span>
                </Link>
              );
            })}
            <Link href="/ofertas/" className="tile gold">
              <span className="tile-copy"><strong>Ofertas</strong><small>Precios especiales →</small></span>
              <span className="tile-art"><span className="tile-badge"><Icon name="percent" size={30} /></span></span>
            </Link>
          </div>
        </section>
      )}

      <Rail id="destacados" eyebrow="Selección NovaTech" title="Productos destacados" href="/tienda/" linkText="Ver la tienda" products={destacados} />

      <Rail id="ofertas" eyebrow="Precios especiales" title="Ofertas" href="/ofertas/" linkText="Ver todas las ofertas" products={ofertas} />

      <RecentlyViewed />

      {nuevos.length > 0 && (
        <section className="block" aria-labelledby="nuevos-title">
          <div className="section-head">
            <h2 id="nuevos-title"><span className="eyebrow">Recién llegados</span>Lo más nuevo</h2>
            <Link href="/tienda/" className="link-btn">Ver todos los productos <Icon name="arrow-right" size={16} /></Link>
          </div>
          <div className="grid products home-grid">{nuevos.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          <div className="center-cta"><Link href="/tienda/" className="btn btn-primary btn-lg">Explorar la tienda <Icon name="arrow-right" size={16} /></Link></div>
        </section>
      )}
    </>
  );
}
