'use client';
// RF-25 / HU-010 CA-3: tabla comparativa de 2 o 3 productos con características, precio, stock
// y botón "Agregar al carrito".
import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useApp, COMPARE_MAX } from '@/context/AppContext';
import Icon from '@/components/Icon';

const norm = (s) => String(s || '').trim().toLowerCase();
const plain = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Solo estas características se marcan como diferencia (y son las que muestra "Solo diferencias").
const KEY_SPECS = [
  ['Procesador', /procesador|cpu/],
  ['Memoria RAM', /memoria ram|^ram\b|\bram$/],
  ['Almacenamiento', /almacenamiento|ssd|disco/],
  ['Gráficos', /grafic|gpu|tarjeta de video/],
  ['Conectividad', /conectividad|wi-?fi|bluetooth/],
  ['Batería', /bateria|autonomia/],
];
const isKey = (name) => KEY_SPECS.some(([, rx]) => rx.test(plain(name)));

function ProductHead({ p, best, onRemove, onAdd }) {
  const descuento = p.en_oferta && p.precio > p.precio_final ? Math.round((1 - p.precio_final / p.precio) * 100) : 0;
  return (
    <div className={`cx-prod ${best ? 'best' : ''}`}>
      {best && <span className="cx-ribbon"><Icon name="sparkle" size={12} /> Mejor precio</span>}
      <button type="button" className="cx-remove" onClick={onRemove} aria-label={`Quitar ${p.nombre} del comparador`} title="Quitar"><Icon name="x" size={14} /></button>
      <Link href={`/producto/?id=${p.id}`} className="cx-img">
        {p.imagen ? <img src={p.imagen} alt="" /> : <Icon name="package" size={34} />}
        {descuento > 0 && <span className="cx-off">-{descuento}%</span>}
      </Link>
      {p.marca && <span className="cx-brand">{p.marca}</span>}
      <Link href={`/producto/?id=${p.id}`} className="cx-name" title={p.nombre}>{p.nombre}</Link>
      <div className="cx-price">
        <strong>{money(p.precio_final)}</strong>
        {descuento > 0 && <s>{money(p.precio)}</s>}
      </div>
      <span className={`cx-stock ${p.stock === 0 ? 'out' : p.stock <= 5 ? 'low' : ''}`}>
        <span className="dot" aria-hidden="true" />{p.stock === 0 ? 'Agotado' : p.stock <= 5 ? `Últimas ${p.stock} unidades` : `${p.stock} disponibles`}
      </span>
      <button className="btn cx-add" disabled={!p.stock} onClick={onAdd}><Icon name="cart" size={15} /> {p.stock ? 'Agregar' : 'Sin stock'}</button>
    </div>
  );
}

export default function Comparar() {
  const { compare, toggleCompare, clearCompare, addToCart } = useApp();
  const [items, setItems] = useState(null);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const ids = compare.map((p) => p.id).join(',');

  useEffect(() => {
    if (!ids) { setItems([]); return; }
    let alive = true;
    Promise.all(ids.split(',').map((id) => api(`/products/${id}`).then((r) => r.producto).catch(() => null)))
      .then((list) => alive && setItems(list.filter(Boolean)));
    return () => { alive = false; };
  }, [ids]);

  // Características agrupadas como en la ficha del producto (grupo → nombres), sin repetir.
  const groups = useMemo(() => {
    const map = new Map();
    for (const p of items || []) for (const s of p.especificaciones || []) {
      const g = s.grupo || 'General';
      if (!map.has(g)) map.set(g, []);
      if (!map.get(g).some((n) => norm(n) === norm(s.nombre))) map.get(g).push(s.nombre);
    }
    return [...map];
  }, [items]);

  if (items === null) return <p className="muted">Cargando comparación…</p>;
  if (items.length < 2) {
    return (
      <div className="cx-empty">
        <span className="cx-empty-icon"><Icon name="layers" size={34} /></span>
        <h1>Compara productos</h1>
        <p>{items.length === 1 ? 'Ya elegiste un producto. Elige uno o dos más' : 'Elige 2 o 3 productos'} con el botón <b><Icon name="layers" size={14} /> Comparar</b> de cada tarjeta para verlos lado a lado.</p>
        {items.length === 1 && <p className="cx-empty-chosen"><Icon name="check" size={14} /> {items[0].nombre}</p>}
        <Link href="/tienda/" className="btn cx-cta">Ir a la tienda <Icon name="arrow-right" size={16} /></Link>
      </div>
    );
  }

  const specOf = (p, name) => (p.especificaciones || []).filter((s) => norm(s.nombre) === norm(name)).map((s) => s.valor).join(' · ');
  const differs = (vals) => new Set(vals.map(norm)).size > 1;
  const best = Math.min(...items.map((p) => p.precio_final));
  const slots = COMPARE_MAX - items.length;
  const cols = { gridTemplateColumns: `150px repeat(${COMPARE_MAX}, minmax(0, 1fr))` };

  // Filas generales + características. Con "Solo diferencias" se ocultan las filas iguales.
  const general = [
    ['Categoría', items.map((p) => [p.categoria, p.subcategoria].filter(Boolean).join(' › '))],
    ['Garantía', items.map((p) => p.garantia || '')],
    ['SKU', items.map((p) => p.sku || '')],
  ];
  // "Solo diferencias": solo las características clave que cambian entre productos.
  const visible = (vals, name) => !onlyDiff || (isKey(name) && differs(vals));
  const Row = ({ label, vals, mark = false }) => {
    const diff = mark && differs(vals);
    return (
      <div className={`cx-row ${diff ? 'diff' : ''}`} style={cols} role="row">
        <span className="cx-label" role="rowheader">{label}</span>
        {vals.map((v, i) => <span key={i} className="cx-cell" role="cell">{v || <em>—</em>}</span>)}
        {Array.from({ length: slots }, (_, i) => <span key={`e${i}`} className="cx-cell ghost" />)}
      </div>
    );
  };
  const shownGroups = groups.map(([g, names]) => [g, names.filter((n) => visible(items.map((p) => specOf(p, n)), n))]).filter(([, n]) => n.length);
  const shownGeneral = onlyDiff ? [] : general;
  const diffCount = groups.reduce((t, [, names]) => t + names.filter((n) => isKey(n) && differs(items.map((p) => specOf(p, n)))).length, 0);

  return (
    <div className="cx">
      <nav className="crumbs" aria-label="Ruta"><Link href="/">Inicio</Link><Icon name="chevron-right" size={13} /><span aria-current="page">Comparador</span></nav>

      <header className="cx-head">
        <span className="cx-tile" aria-hidden="true"><Icon name="layers" size={22} /></span>
        <div className="cx-titles">
          <h1>Comparador de productos</h1>
          <p>{items.length} productos · {diffCount} característica{diffCount === 1 ? '' : 's'} diferente{diffCount === 1 ? '' : 's'}</p>
        </div>
        <label className="cx-toggle">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
          <span className="cx-switch" aria-hidden="true" /> Solo diferencias
        </label>
        <button type="button" className="cx-clear" onClick={clearCompare}><Icon name="trash" size={15} /> Vaciar</button>
      </header>

      <div className="cx-table" role="table" aria-label="Comparación de productos">
        <div className="cx-row cx-top" style={cols} role="row">
          <span className="cx-label cx-corner" role="columnheader"><Icon name="layers" size={16} /> {items.length}/{COMPARE_MAX}</span>
          {items.map((p) => (
            <div key={p.id} className="cx-cell" role="columnheader">
              <ProductHead p={p} best={p.precio_final === best && items.some((x) => x.precio_final !== best)} onRemove={() => toggleCompare(p)} onAdd={() => addToCart(p)} />
            </div>
          ))}
          {Array.from({ length: slots }, (_, i) => (
            <div key={`s${i}`} className="cx-cell" role="columnheader">
              <Link href="/tienda/" className="cx-slot"><span><Icon name="plus" size={22} /></span><b>Agregar producto</b><small>Busca en la tienda y pulsa “Comparar”</small></Link>
            </div>
          ))}
        </div>

        {shownGeneral.length > 0 && <div className="cx-group" role="row"><span role="cell"><Icon name="file" size={14} /> General</span></div>}
        {shownGeneral.map(([label, vals]) => <Row key={label} label={label} vals={vals} />)}

        {shownGroups.map(([g, names]) => (
          <Fragment key={g}>
            <div className="cx-group" role="row"><span role="cell"><Icon name="sliders" size={14} /> {g}</span></div>
            {names.map((n) => <Row key={n} label={n} vals={items.map((p) => specOf(p, n))} mark={isKey(n)} />)}
          </Fragment>
        ))}

        {onlyDiff && !shownGroups.length && <p className="cx-none">No hay diferencias en procesador, memoria RAM, almacenamiento, gráficos, conectividad ni batería.</p>}
      </div>

      <p className="cx-legend"><span className="cx-diff-dot" aria-hidden="true" /> Resaltamos las diferencias en procesador, memoria RAM, almacenamiento, gráficos, conectividad y batería.</p>
    </div>
  );
}
