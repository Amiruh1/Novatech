'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { FREE_FROM, SHIPPING_ZONES, money } from '@/lib/format';
import { catHref, loadStoreData } from '@/lib/storeData';
import ProductCard from '@/components/ProductCard';
import RecentlyViewed from '@/components/RecentlyViewed';
import { useA11y } from '@/context/A11yContext';
import Icon from '@/components/Icon';

const short = (n) => money(n).replace(/\.00$/, '');

// Icono de cada especificación destacada según su nombre.
function specIcon(nombre) {
  const n = nombre.toLowerCase();
  if (/pantalla|tamaño|monitor|resoluci/.test(n)) return 'desktop';
  if (/procesador|cpu|chip|gráfica|grafica|gpu/.test(n)) return 'cpu';
  if (/memoria|ram|almacen|ssd|disco/.test(n)) return 'storage';
  if (/bater/.test(n)) return 'battery';
  if (/marca|modelo|tipo|sku/.test(n)) return 'tag';
  return 'check';
}

/** Especificaciones del producto, tal como se cargan en el admin (sin añadir marca, categoría ni SKU). */
function specsOf(p) {
  // Se quitan los ":" finales del nombre (se agregan al mostrarlo).
  return (Array.isArray(p.especificaciones) ? p.especificaciones : []).map((s) => ({ ...s, nombre: s.nombre.replace(/\s*:+\s*$/, '') }));
}

/** Une las filas con la misma característica (sin distinguir mayúsculas) en una sola, con todos sus valores en orden. */
function mergeSame(items) {
  const out = [];
  for (const s of items) {
    const prev = out.find((x) => x.nombre.toLowerCase() === s.nombre.toLowerCase());
    if (prev) prev.valores.push(s.valor);
    else out.push({ ...s, valores: [s.valor] });
  }
  return out;
}

function Gallery({ p, isFav, onFav }) {
  const images = [p.imagen, ...(p.imagenes || [])].filter(Boolean);
  const [i, setI] = useState(0);
  const n = images.length;
  const go = (d) => setI((x) => (x + d + n) % n);
  return (
    <div className="pd-gallery">
      <div className="pd-main" aria-roledescription="galería" aria-label={`Fotos de ${p.nombre}`}
        tabIndex={n > 1 ? 0 : undefined} onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
        {n ? <img key={images[i]} src={images[i]} alt={`${p.nombre}${n > 1 ? `, foto ${i + 1} de ${n}` : ''}`} />
          : <span className="pd-placeholder" aria-hidden="true">{p.nombre.slice(0, 2).toUpperCase()}</span>}
        <button className={`pd-gfav ${isFav ? 'on' : ''}`} onClick={onFav} aria-pressed={isFav}
          aria-label={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}><Icon name="heart" size={19} filled={isFav} /></button>
        {n > 1 && (
          <>
            <button className="pd-arrow prev" aria-label="Foto anterior" onClick={() => go(-1)}><Icon name="chevron-left" size={18} /></button>
            <button className="pd-arrow next" aria-label="Foto siguiente" onClick={() => go(1)}><Icon name="chevron-right" size={18} /></button>
            <span className="pd-count">{i + 1} / {n}</span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="pd-thumbs">
          {images.map((src, k) => (
            <button key={src + k} className={k === i ? 'on' : ''} aria-label={`Ver foto ${k + 1}`} aria-current={k === i} onClick={() => setI(k)}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Tabs({ p, specs, tab, setTab }) {
  const tabs = [['desc', 'Descripción'], ['specs', 'Especificaciones'], ['envio', 'Envío y Garantía']];
  const refs = useRef({});
  const onKey = (e) => {
    const k = tabs.findIndex(([id]) => id === tab);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const next = tabs[(k + d + tabs.length) % tabs.length][0];
    setTab(next); refs.current[next]?.focus();
  };
  const groups = specs.reduce((acc, s) => { (acc[s.grupo] ||= []).push(s); return acc; }, {});
  return (
    <section className="pd-tabs card">
      <div className="pd-tablist" role="tablist" aria-label="Detalles del producto" onKeyDown={onKey}>
        {tabs.map(([id, label]) => (
          <button key={id} ref={(el) => { refs.current[id] = el; }} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      <div className="pd-panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'desc' && <p className="pd-desc">{p.descripcion || 'Este producto aún no tiene descripción.'}</p>}
        {tab === 'specs' && !specs.length && <p className="pd-desc">Este producto aún no tiene especificaciones.</p>}
        {tab === 'specs' && specs.length > 0 && (
          <div className="spec-groups">
            {Object.entries(groups).map(([g, items]) => (
              <div key={g} className="spec-group">
                <h3>{g}</h3>
                <dl>{mergeSame(items).map((s, k) => (
                  <div key={s.nombre + k}>
                    <dt>{s.nombre}</dt>
                    <dd>{s.valores.length > 1 ? <ul className="spec-values">{s.valores.map((v, j) => <li key={j}>{v}</li>)}</ul> : s.valores[0]}</dd>
                  </div>
                ))}</dl>
              </div>
            ))}
          </div>
        )}
        {tab === 'envio' && (
          <div className="pd-ship">
            <div><Icon name="truck" size={22} /><div><strong>Envío a domicilio</strong><p>Envíos a todo el Perú. Gratis en compras desde {short(FREE_FROM)}; si no, la tarifa depende de tu zona:</p>
              <ul className="pd-zones">{SHIPPING_ZONES.map((z) => <li key={z.id}><span>{z.nombre}</span><b>{short(z.costo)}</b></li>)}</ul></div></div>
            <div><Icon name="mail" size={22} /><div><strong>Seguimiento de tu pedido</strong><p>Te avisamos por correo cada vez que cambie el estado de tu pedido, hasta que llegue a tu puerta.</p></div></div>
            <div><Icon name="shield" size={22} /><div><strong>Garantía</strong><p>{p.garantia || 'Producto original. Ante cualquier defecto de fábrica, contáctanos con tu comprobante.'}</p></div></div>
          </div>
        )}
      </div>
    </section>
  );
}

function Detalle() {
  const router = useRouter();
  const id = useSearchParams().get('id');
  const { addToCart, toggleFav, favs, cart, compare, toggleCompare, addSeen } = useApp();
  const a11y = useA11y();
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const [qty, setQty] = useState(1);
  const [related, setRelated] = useState([]);
  const [cat, setCat] = useState(null);
  const [tab, setTab] = useState('desc');

  useEffect(() => {
    if (!id) { setErr('Producto no especificado.'); return; }
    setErr(''); setP(null); setQty(1); setRelated([]); setTab('desc'); window.scrollTo(0, 0);
    api(`/products/${id}`).then((r) => {
      const prod = r.producto;
      setP(prod);
      document.title = `${prod.nombre} — NovaTech`;
      loadStoreData().then((d) => setCat(d.categorias.find((c) => c.id === prod.categoria_id) || null));
      // RF-15: productos de la misma categoría y, si faltan, de la misma marca.
      Promise.all([
        prod.categoria_id ? api('/products', { query: { categoria: prod.categoria_id, limit: 5 } }).catch(() => ({ productos: [] })) : { productos: [] },
        prod.marca_id ? api('/products', { query: { marcas: prod.marca_id, limit: 5 } }).catch(() => ({ productos: [] })) : { productos: [] },
      ]).then(([a, b]) => {
        const seenIds = new Set([prod.id]);
        setRelated([...a.productos, ...b.productos].filter((x) => !seenIds.has(x.id) && seenIds.add(x.id)).slice(0, 4));
      });
    }).catch((e) => setErr(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // RF-14: la visita actualiza los vistos recientemente (también si la sesión termina de cargar después).
  // eslint-disable-next-line react-hooks/rules-of-hooks, react-hooks/exhaustive-deps
  useEffect(() => { if (p) addSeen(p); }, [p?.id, addSeen]);
  // Accesibilidad: producto disponible para «Escuchar producto» y para Nova (leer / agregar al carrito).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { a11y?.setProduct(p || null); return () => a11y?.setProduct(null); }, [p]);

  if (err) return <div className="empty"><p>{err}</p><Link className="btn btn-primary" href="/tienda/">Ir a la tienda</Link></div>;
  if (!p) return <p className="muted">Cargando…</p>;

  const offer = p.en_oferta ?? (p.precio_final < p.precio); // RF-40: solo si la oferta está vigente
  const descuento = offer ? Math.round((1 - p.precio_final / p.precio) * 100) : 0;
  const inCompare = compare.some((x) => x.id === p.id);
  const inCart = cart.find((i) => i.id === p.id)?.cantidad || 0;
  const max = Math.max(0, Math.min(p.stock, 99) - inCart);
  const isFav = favs.includes(p.id);
  const specs = specsOf(p);
  const highlights = mergeSame(specs).slice(0, 5);
  const stockTone = p.stock === 0 ? 'bad' : p.stock <= 5 ? 'low' : 'ok';
  const stockText = p.stock === 0 ? 'Agotado' : `${p.stock} unidad${p.stock === 1 ? '' : 'es'} disponible${p.stock === 1 ? '' : 's'}`;
  const qtySafe = Math.min(qty, Math.max(1, max));
  // Las filas de garantía y envío abren la pestaña correspondiente.
  const openShipping = () => { setTab('envio'); requestAnimationFrame(() => document.getElementById('tab-envio')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); };
  const buyNow = () => { addToCart(p, qtySafe); router.push('/carrito/'); };

  return (
    <>
      <nav className="crumbs pd-crumbs" aria-label="Ruta">
        <Link href="/">Inicio</Link><Icon name="chevron-right" size={13} />
        {cat ? <><Link href={catHref(cat)}>{cat.nombre}</Link><Icon name="chevron-right" size={13} /></> : <><Link href="/tienda/">Tienda</Link><Icon name="chevron-right" size={13} /></>}
        <span aria-current="page">{p.nombre}</span>
      </nav>

      <article className="pd card">
        <Gallery p={p} isFav={isFav} onFav={() => toggleFav(p.id)} />

        <div className="pd-info">
          {p.marca && <Link href={p.marca_id ? `/tienda/?marca=${p.marca_id}` : '/tienda/'} className="pd-brand">{p.marca}</Link>}
          <h1>{p.nombre}</h1>
          {/* Se oculta si respondió que no es una persona con discapacidad visual (vuelve al activar el narrador). */}
          {a11y?.showA11yUi !== false && (
            <button type="button" className="pd-listen" onClick={a11y?.reading ? a11y.stopReading : a11y?.readProduct}>
              <Icon name={a11y?.reading ? 'stop' : 'volume'} size={15} /> {a11y?.reading ? 'Detener lectura' : 'Escuchar producto'}
            </button>
          )}
          <p className="pd-meta">
            {p.sku && <span>SKU: <b>{p.sku}</b></span>}
            {p.marca && <span>Marca: {p.marca}</span>}
          </p>

          <div className="pd-price">
            <div className="pd-price-main">
              <span className="pd-now"><small>S/</small> {Number(p.precio_final).toLocaleString('es-PE', { minimumFractionDigits: Number.isInteger(p.precio_final) ? 0 : 2, maximumFractionDigits: 2 })}</span>
              {offer && <span className="pd-off">-{descuento}%</span>}
              {offer && <span className="pd-offer-tag">Con descuento</span>}
            </div>
            {offer && <div className="pd-price-old"><s>{short(p.precio)}</s><span className="pd-save">Ahorras {short(p.precio - p.precio_final)}</span>{p.oferta_fin && <span className="pd-until">Oferta válida hasta el {p.oferta_fin.split('-').reverse().join('/')}</span>}</div>}
          </div>

          <p className={`pd-stock ${stockTone}`}><span className="dot" aria-hidden="true" />{stockText}{inCart > 0 && <span className="muted"> · {inCart} en tu carrito</span>}</p>

          {p.stock > 0 && (
            <>
              <span className="pd-label" id="qty-label">Cantidad:</span>
              <div className="pd-buy">
                <div className="qty" role="group" aria-labelledby="qty-label">
                  <button aria-label="Quitar uno" disabled={qtySafe <= 1} onClick={() => setQty(qtySafe - 1)}><Icon name="minus" size={16} /></button>
                  <input type="number" min="1" max={Math.max(1, max)} value={qtySafe} aria-label="Cantidad"
                    onChange={(e) => setQty(Math.max(1, Math.min(Number(e.target.value) || 1, Math.max(1, max))))} />
                  <button aria-label="Agregar uno" disabled={qtySafe >= max} onClick={() => setQty(qtySafe + 1)}><Icon name="plus" size={16} /></button>
                </div>
                <button className="btn btn-primary pd-add" disabled={max === 0} onClick={() => addToCart(p, qtySafe)}>
                  <Icon name="cart" size={19} /> {max === 0 ? 'Ya tienes todo el stock' : 'Añadir al carrito'}
                </button>
              </div>
              <button className="btn pd-now-btn" disabled={max === 0} onClick={buyNow}><Icon name="cart" size={18} /> Comprar ahora</button>
            </>
          )}
          <button type="button" className={`btn pd-cmp ${inCompare ? 'on' : ''}`} onClick={() => toggleCompare(p)} aria-pressed={inCompare}>
            <Icon name="layers" size={17} /> {inCompare ? 'En el comparador' : 'Comparar'}
          </button>

          {highlights.length > 0 && (
            <ul className="pd-highlights">
              {highlights.map((s, k) => <li key={s.nombre + k}><Icon name={specIcon(s.nombre)} size={19} /><span><b>{s.nombre}:</b> {s.valores.join(' · ')}</span></li>)}
            </ul>
          )}

          <div className="pd-services">
            <button onClick={openShipping}><Icon name="shield" size={22} /><span><strong>{p.garantia ? 'Garantía' : 'Producto original'}</strong><small>{p.garantia || 'Compra con respaldo de NovaTech.'}</small></span><Icon name="chevron-right" size={17} /></button>
            <button onClick={openShipping}><Icon name="truck" size={22} /><span><strong>Envío a todo el Perú</strong><small>Tarifa según tu zona · gratis desde {short(FREE_FROM)}</small></span><Icon name="chevron-right" size={17} /></button>
          </div>
        </div>
      </article>

      <Tabs p={p} specs={specs} tab={tab} setTab={setTab} />

      {related.length > 0 && (
        <section className="block pd-related" aria-labelledby="rel-title">
          <div className="section-head">
            <h2 id="rel-title"><span className="eyebrow">También te puede gustar</span>Productos relacionados</h2>
            {cat && <Link href={catHref(cat)} className="link-btn">Ver más en {cat.nombre} <Icon name="arrow-right" size={16} /></Link>}
          </div>
          <div className="grid products home-grid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}

      <RecentlyViewed exclude={p.id} />
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="muted">Cargando…</p>}><Detalle /></Suspense>;
}
