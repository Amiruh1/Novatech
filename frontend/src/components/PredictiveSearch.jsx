'use client';
// RF-11 / HU-006 CA-1: buscador global con autocompletado por nombre, marca o SKU.
// Sugiere desde el primer carácter, sin recargar; Enter busca o abre la sugerencia elegida con las flechas.
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import Icon from './Icon';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Resalta la parte que coincide con lo escrito.
function Mark({ text, q }) {
  const i = norm(text).indexOf(norm(q.trim()));
  if (!q.trim() || i < 0) return text;
  const n = q.trim().length;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + n)}</mark>{text.slice(i + n)}</>;
}

export default function PredictiveSearch() {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    const t = q.trim();
    if (!t) { setItems([]); setTotal(0); setLoading(false); return; }
    setLoading(true);
    let alive = true;
    const timer = setTimeout(() => {
      api('/products', { query: { q: t, limit: 6 } })
        .then((r) => { if (alive) { setItems(r.productos); setTotal(r.total); setActive(-1); } })
        .catch(() => alive && setItems([]))
        .finally(() => alive && setLoading(false));
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const click = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', click);
    return () => document.removeEventListener('mousedown', click);
  }, [open]);

  const go = (href) => { setOpen(false); setActive(-1); router.push(href); };
  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && items[active]) return go(`/producto/?id=${items[active].id}`);
    const t = q.trim();
    go(t ? `/tienda/?q=${encodeURIComponent(t)}` : '/tienda/');
  };
  const onKey = (e) => {
    // Sin sugerencias (o al pasar de la última / primera), las flechas quedan libres para ir al siguiente control.
    if (e.key === 'ArrowDown') { if (!items.length || active >= items.length - 1) return; e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { if (active < 0) return; e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
  };
  const show = open && q.trim().length > 0;

  return (
    <form className="sh-search ps" role="search" onSubmit={submit} ref={wrap}>
      <input type="search" value={q} placeholder="Buscar por producto, marca o SKU…" aria-label="Buscar productos"
        role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      <button type="submit" aria-label="Buscar"><Icon name="search" size={19} /></button>
      {show && (
        <div className="ps-pop">
          <ul id={listId} role="listbox" aria-label="Sugerencias" className="ps-list">
            {items.map((p, i) => (
              <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); go(`/producto/?id=${p.id}`); }}>
                <span className="ps-img">{p.imagen ? <img src={p.imagen} alt="" /> : <Icon name="package" size={18} />}</span>
                <span className="ps-copy">
                  <b><Mark text={p.nombre} q={q} /></b>
                  <small>{p.marca && <Mark text={p.marca} q={q} />}{p.marca && p.sku && ' · '}{p.sku && <>SKU <Mark text={p.sku} q={q} /></>}</small>
                </span>
                <span className="ps-price">{money(p.precio_final)}{p.stock === 0 && <small>Agotado</small>}</span>
              </li>
            ))}
          </ul>
          {!loading && !items.length && <p className="ps-empty">Sin coincidencias para “{q.trim()}”.</p>}
          {loading && !items.length && <p className="ps-empty">Buscando…</p>}
          {items.length > 0 && (
            <button type="submit" className="ps-all" onMouseDown={(e) => e.preventDefault()}>
              Ver los {total} resultado{total === 1 ? '' : 's'} para “{q.trim()}” <Icon name="arrow-right" size={15} />
            </button>
          )}
        </div>
      )}
    </form>
  );
}
