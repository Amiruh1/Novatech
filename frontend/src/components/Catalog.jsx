'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import ProductCard from './ProductCard';
import Icon from './Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';

const LIMIT = 12;
const EMPTY = { q: '', categoria: '', subcategoria: '', marcas: [], specs: {}, min: '', max: '', orden: 'recientes', ofertas: false, disponibles: false, agotados: false };
const SHOW = 6; // opciones visibles antes de "Ver más"

/** Sección plegable del panel de filtros. */
function Section({ id, title, count, open, onToggle, children }) {
  return (
    <div className={`fsec ${open ? 'open' : ''}`}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={`fsec-${id}`} onClick={onToggle}>
          <span>{title}{count > 0 && <span className="fsec-count">{count}</span>}</span>
          <Icon name="chevron-down" size={17} />
        </button>
      </h3>
      {open && <div id={`fsec-${id}`} className="fsec-body">{children}</div>}
    </div>
  );
}

/** Lista de casillas con contador y "Ver más". */
function CheckList({ name, options, selected, onToggle }) {
  const [all, setAll] = useState(false);
  const shown = all ? options : options.slice(0, SHOW);
  return (
    <>
      <ul className="fopts">
        {shown.map((o) => (
          <li key={o.key}>
            <label className={selected.includes(o.key) ? 'on' : ''}>
              <input type="checkbox" name={name} checked={selected.includes(o.key)} onChange={() => onToggle(o.key)} />
              <span className="fopt-label">{o.label}</span>
              <span className="fopt-count">{o.count}</span>
            </label>
          </li>
        ))}
      </ul>
      {options.length > SHOW && <button type="button" className="link-btn fmore" onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver ${options.length - SHOW} más`}</button>}
    </>
  );
}

/**
 * Catálogo con panel de filtros por secciones.
 * fixed: alcance que impone la página ({ categoria } u { ofertas: true }); define qué filtros se ofrecen.
 * Las secciones de especificaciones (CPU, RAM, pantalla…) salen de los productos de ese alcance.
 * Lee de la URL: ?q=, ?marca=, ?sub=
 */
export default function Catalog({ fixed = {}, heading = 'Catálogo', backHref, defaultTitle = 'Todos los productos', eyebrow = 'Catálogo', onCount }) {
  const params = useSearchParams();
  const topRef = useRef(null);
  const base = useMemo(() => ({ ...EMPTY, ...fixed }), [fixed]);
  const [f, setF] = useState(base);
  const [debounced, setDebounced] = useState(f);
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ productos: [], total: 0 });
  const [facets, setFacets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [open, setOpen] = useState({});

  const paramsKey = params.toString();
  useEffect(() => {
    const marca = params.get('marca');
    setF((s) => ({ ...s, q: params.get('q') || '', marcas: marca ? [marca] : [], subcategoria: params.get('sub') || '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  useEffect(() => { const t = setTimeout(() => { setDebounced(f); setPage(0); }, 300); return () => clearTimeout(t); }, [f]);

  // Opciones de filtros del alcance actual (no dependen de las casillas marcadas, para no hacerlas desaparecer).
  const scopeKey = JSON.stringify([fixed.categoria || debounced.categoria, fixed.ofertas || debounced.ofertas, debounced.q]);
  useEffect(() => {
    let alive = true;
    api('/products/facets', { query: { categoria: fixed.categoria || debounced.categoria, ofertas: (fixed.ofertas || debounced.ofertas) ? 1 : '', q: debounced.q } })
      .then((r) => { if (alive) { setFacets(r); onCount?.(r.total); } }).catch(() => alive && setFacets(null));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    const specs = Object.fromEntries(Object.entries(debounced.specs).filter(([, v]) => v.length));
    api('/products', { query: {
      q: debounced.q, categoria: debounced.categoria, subcategoria: debounced.subcategoria, marcas: debounced.marcas.join(','),
      specs: Object.keys(specs).length ? JSON.stringify(specs) : '', min: debounced.min, max: debounced.max, orden: debounced.orden,
      ofertas: debounced.ofertas ? 1 : '', disponibles: debounced.disponibles ? 1 : '', agotados: debounced.agotados ? 1 : '', limit: LIMIT, offset: page * LIMIT,
    } }).then((r) => alive && setData(r)).catch((e) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [debounced, page]);

  const set = (k, v) => setF((s) => ({ ...s, [k]: v, ...(k === 'categoria' ? { subcategoria: '', specs: {} } : {}) }));
  const toggleIn = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const toggleSpec = (nombre, valor) => setF((s) => ({ ...s, specs: { ...s.specs, [nombre]: toggleIn(s.specs[nombre] || [], valor) } }));
  const sec = (id) => ({ id, open: !!open[id], onToggle: () => setOpen((o) => ({ ...o, [id]: !o[id] })) });

  // Filtros activos como etiquetas para quitarlos de uno en uno.
  const nameOf = (list, id) => list?.find((x) => x.id === id)?.nombre || id;
  const chips = [
    f.categoria && !fixed.categoria && { label: nameOf(facets?.categorias, f.categoria), clear: () => set('categoria', '') },
    f.subcategoria && { label: nameOf(facets?.subcategorias, f.subcategoria), clear: () => set('subcategoria', '') },
    ...f.marcas.map((m) => ({ label: nameOf(facets?.marcas, m), clear: () => set('marcas', f.marcas.filter((x) => x !== m)) })),
    ...Object.entries(f.specs).flatMap(([n, vals]) => vals.map((val) => ({ label: `${n}: ${val}`, clear: () => toggleSpec(n, val) }))),
    (f.min || f.max) && { label: `${f.min ? money(f.min) : 'S/ 0'} – ${f.max ? money(f.max) : 'más'}`, clear: () => setF((s) => ({ ...s, min: '', max: '' })) },
    f.ofertas && !fixed.ofertas && { label: 'Solo ofertas', clear: () => set('ofertas', false) },
    f.disponibles && { label: 'Solo con stock', clear: () => set('disponibles', false) },
    f.agotados && { label: 'No disponible', clear: () => set('agotados', false) },
    f.q && { label: `“${f.q}”`, clear: () => set('q', '') },
  ].filter(Boolean);
  const clearAll = () => setF(base);

  const pages = Math.max(1, Math.ceil(data.total / LIMIT));
  const sub = facets?.subcategorias.find((s) => s.id === f.subcategoria);
  const title = sub?.nombre || (f.q ? `Resultados para “${f.q}”` : defaultTitle);
  const goPage = (n) => { setPage(n); topRef.current?.scrollIntoView({ block: 'start' }); };
  const specCount = (n) => (f.specs[n] || []).length;
  const shownSpecs = (facets?.especificaciones || []).filter((s) => s.valores.length > 1 || specCount(s.nombre));

  return (
    <div className="layout catalog" ref={topRef}>
      <aside className={`card filters ${showFilters ? 'open' : ''}`} aria-label="Filtros">
        <div className="filters-head">
          <h2><Icon name="sliders" size={20} /> Filtros</h2>
          <button className="btn btn-sm filters-toggle" aria-expanded={showFilters} aria-controls="filters-body" onClick={() => setShowFilters((v) => !v)}>
            {showFilters ? 'Ocultar' : `Mostrar${chips.length ? ` (${chips.length})` : ''}`}
          </button>
        </div>
        <div id="filters-body" className="filters-body">
          <div className="fscope">
            {backHref && <Link href={backHref} className="fback"><span><Icon name="chevron-left" size={13} /></span> Ver todo el catálogo</Link>}
            <strong>{heading}</strong>
          </div>

          <label className="fsearch">
            <Icon name="search" size={16} />
            <input placeholder="Buscar en esta sección" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Buscar en esta sección" />
          </label>

          <Section title="Rango de precio" count={f.min || f.max ? 1 : 0} {...sec('precio')}>
            <div className="fprice">
              <label>Mín.<input className="input" type="number" min="0" inputMode="numeric" placeholder={facets ? String(facets.precio.min) : '0'} value={f.min} onChange={(e) => set('min', e.target.value)} /></label>
              <span aria-hidden="true">—</span>
              <label>Máx.<input className="input" type="number" min="0" inputMode="numeric" placeholder={facets ? String(facets.precio.max) : ''} value={f.max} onChange={(e) => set('max', e.target.value)} /></label>
            </div>
            {facets && facets.precio.max > 0 && <p className="fhint">Precios entre {money(facets.precio.min)} y {money(facets.precio.max)}</p>}
          </Section>

          {!('categoria' in fixed) && facets?.categorias.length > 1 && (
            <Section title="Categoría" count={f.categoria ? 1 : 0} {...sec('categoria')}>
              <ul className="fopts">
                {[{ id: '', nombre: 'Todas', count: facets.total }, ...facets.categorias].map((c) => (
                  <li key={c.id || 'all'}><label className={f.categoria === c.id ? 'on' : ''}>
                    <input type="radio" name="f-categoria" checked={f.categoria === c.id} onChange={() => set('categoria', c.id)} />
                    <span className="fopt-label">{c.nombre}</span><span className="fopt-count">{c.count}</span>
                  </label></li>
                ))}
              </ul>
            </Section>
          )}

          {facets?.subcategorias.length > 0 && (fixed.categoria || f.categoria) && (
            <Section title="Subcategoría" count={f.subcategoria ? 1 : 0} {...sec('sub')}>
              <ul className="fopts">
                {[{ id: '', nombre: 'Todas', count: facets.total }, ...facets.subcategorias].map((s) => (
                  <li key={s.id || 'all'}><label className={f.subcategoria === s.id ? 'on' : ''}>
                    <input type="radio" name="f-sub" checked={f.subcategoria === s.id} onChange={() => set('subcategoria', s.id)} />
                    <span className="fopt-label">{s.nombre}</span><span className="fopt-count">{s.count}</span>
                  </label></li>
                ))}
              </ul>
            </Section>
          )}

          {facets?.marcas.length > 0 && (
            <Section title="Marca" count={f.marcas.length} {...sec('marca')}>
              <CheckList name="f-marca" options={facets.marcas.map((m) => ({ key: m.id, label: m.nombre, count: m.count }))}
                selected={f.marcas} onToggle={(id) => set('marcas', toggleIn(f.marcas, id))} />
            </Section>
          )}

          {shownSpecs.map((s) => (
            <Section key={s.nombre} title={s.nombre} count={specCount(s.nombre)} {...sec(`spec-${s.nombre}`)}>
              <CheckList name={`f-${s.nombre}`} options={s.valores.map((v) => ({ key: v.valor, label: v.valor, count: v.count }))}
                selected={f.specs[s.nombre] || []} onToggle={(val) => toggleSpec(s.nombre, val)} />
            </Section>
          ))}

          <Section title="Disponibilidad" count={(f.disponibles ? 1 : 0) + (f.agotados ? 1 : 0) + (f.ofertas && !fixed.ofertas ? 1 : 0)} {...sec('stock')}>
            <ul className="fopts">
              {/* "Solo con stock" y "No disponible" se excluyen: marcar una desmarca la otra. */}
              <li><label className={f.disponibles ? 'on' : ''}><input type="checkbox" checked={f.disponibles} onChange={(e) => setF((s) => ({ ...s, disponibles: e.target.checked, agotados: e.target.checked ? false : s.agotados }))} /><span className="fopt-label">Solo con stock</span></label></li>
              <li><label className={f.agotados ? 'on' : ''}><input type="checkbox" checked={f.agotados} onChange={(e) => setF((s) => ({ ...s, agotados: e.target.checked, disponibles: e.target.checked ? false : s.disponibles }))} /><span className="fopt-label">No disponible</span><small className="fopt-hint">Sin stock</small></label></li>
              {!('ofertas' in fixed) && <li><label className={f.ofertas ? 'on' : ''}><input type="checkbox" checked={f.ofertas} onChange={(e) => set('ofertas', e.target.checked)} /><span className="fopt-label">Solo ofertas</span></label></li>}
            </ul>
          </Section>
        </div>
      </aside>

      <section aria-labelledby="catalog-title" aria-busy={loading}>
        <div className="catalog-head">
          <div>
            <h2 id="catalog-title"><span className="eyebrow">{eyebrow}</span>{title}</h2>
            {/* La cantidad no se muestra; solo se anuncia a lectores de pantalla al cambiar los filtros. */}
            <p className="sr-only" role="status">{loading ? 'Buscando…' : `${data.total} producto${data.total === 1 ? '' : 's'} encontrado${data.total === 1 ? '' : 's'}`}</p>
          </div>
          <label className="sort">Ordenar
            <select className="input" value={f.orden} onChange={(e) => set('orden', e.target.value)}>
              <option value="recientes">Más recientes</option><option value="precio_asc">Precio: menor a mayor</option><option value="precio_desc">Precio: mayor a menor</option><option value="nombre">Nombre A-Z</option>
            </select>
          </label>
        </div>
        {chips.length > 0 && (
          <div className="fchips" aria-label="Filtros aplicados">
            {chips.map((c, k) => <button key={k} className="fchip" onClick={c.clear} aria-label={`Quitar filtro ${c.label}`}>{c.label} <Icon name="x" size={13} /></button>)}
            <button className="link-btn" onClick={clearAll}>Limpiar todo</button>
          </div>
        )}
        {error && <p className="err" role="alert">{error}</p>}
        {!loading && !error && data.productos.length === 0 && (
          <div className="empty">No encontramos productos con esos filtros.{chips.length > 0 && <><br /><button className="btn mt" onClick={clearAll}>Quitar filtros</button></>}</div>
        )}
        <div className="grid products">{data.productos.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        {pages > 1 && (
          <div className="pager">
            <button className="btn" disabled={page === 0} onClick={() => goPage(page - 1)}>← Anterior</button>
            <span>Página {page + 1} de {pages}</span>
            <button className="btn" disabled={page + 1 >= pages} onClick={() => goPage(page + 1)}>Siguiente →</button>
          </div>
        )}
      </section>
    </div>
  );
}
