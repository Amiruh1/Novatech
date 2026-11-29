'use client';
import { useEffect, useState, useCallback } from 'react';
import Field from '@/components/Field';
import Icon from '@/components/Icon';
import { AdminModal, Chips, ConfirmModal, Empty, IconBtn, ModalFooter, PageHead, Pill, SearchBox, Switch } from '@/components/admin';
import { api, uploadImage } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { dateTime, money } from '@/lib/format';

const EMPTY = { nombre: '', sku: '', descripcion: '', categoria_id: '', subcategoria_id: '', marca_id: '', precio: '', precio_oferta: '', oferta_inicio: '', oferta_fin: '', precio_compra: '', stock: 0, stock_minimo: 0, imagen: '', imagenes: [], especificaciones: [], garantia: '', destacado: false, activo: true };
const SPEC_GROUPS = ['Información del producto', 'Rendimiento', 'Pantalla', 'Memoria y almacenamiento', 'Conectividad', 'Características físicas', 'Compatibilidad'];

/** Fotos adicionales de la galería: subir al bucket, pegar URL, ordenar y quitar. */
function GalleryEditor({ value, onChange, busy, setBusy, setErr }) {
  const { notify } = useApp();
  const [url, setUrl] = useState('');
  const add = (u) => onChange([...value, u].slice(0, 8));
  const onFile = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 8 - value.length); if (!files.length) return;
    setBusy(true); setErr('');
    try { const urls = []; for (const file of files) urls.push(await uploadImage(file)); onChange([...value, ...urls].slice(0, 8)); notify(urls.length === 1 ? 'Foto subida.' : `${urls.length} fotos subidas.`); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); e.target.value = ''; }
  };
  const move = (i, d) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <Field label={`Fotos adicionales (${value.length}/8)`} hint="Se muestran en la galería del producto, después de la imagen principal.">
      {value.length > 0 && (
        <div className="row" style={{ gap: 8, marginBottom: 8 }}>
          {value.map((u, i) => (
            <div key={u + i} className="gal-thumb">
              <img className="thumb" src={u} alt={`Foto ${i + 2}`} />
              <div className="row" style={{ gap: 2 }}>
                <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Mover a la izquierda">←</button>
                <button type="button" className="btn btn-sm" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Mover a la derecha">→</button>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label={`Quitar foto ${i + 2}`}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {value.length < 8 && (
        <div className="row" style={{ gap: 8 }}>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={busy} />
          <input className="input" style={{ flex: 1, minWidth: 180 }} placeholder="…o pega una URL https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="btn btn-sm" disabled={!url.trim()} onClick={() => { add(url.trim()); setUrl(''); }}>Agregar</button>
        </div>
      )}
    </Field>
  );
}

/** Especificaciones agrupadas (grupo · característica · valor). */
function SpecsEditor({ value, onChange }) {
  const upd = (i, k) => (e) => onChange(value.map((s, j) => (j === i ? { ...s, [k]: e.target.value } : s)));
  const move = (i, d) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <Field label="Especificaciones" hint="Se agrupan por título en la pestaña “Especificaciones”. Las 5 primeras aparecen junto al precio.">
      <datalist id="spec-groups">{SPEC_GROUPS.map((g) => <option key={g} value={g} />)}</datalist>
      {value.map((s, i) => (
        <div key={i} className="spec-row">
          <input className="input" list="spec-groups" placeholder="Grupo (ej. Pantalla)" value={s.grupo} onChange={upd(i, 'grupo')} aria-label={`Grupo de la especificación ${i + 1}`} />
          <input className="input" placeholder="Característica (ej. Tamaño)" value={s.nombre} onChange={upd(i, 'nombre')} aria-label={`Característica ${i + 1}`} />
          <input className="input" placeholder="Valor (ej. 15.6&quot;)" value={s.valor} onChange={upd(i, 'valor')} aria-label={`Valor ${i + 1}`} />
          <div className="spec-actions">
            <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir especificación ${i + 1}`} title="Subir">↑</button>
            <button type="button" className="btn btn-sm" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Bajar especificación ${i + 1}`} title="Bajar">↓</button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Quitar especificación ${i + 1}`} title="Quitar">✕</button>
          </div>
        </div>
      ))}
      {value.length < 40 && <button type="button" className="btn btn-sm" onClick={() => onChange([...value, { grupo: value.at(-1)?.grupo || 'Información del producto', nombre: '', valor: '' }])}>+ Agregar especificación</button>}
    </Field>
  );
}

function ProductForm({ initial, cat, onClose, onSaved }) {
  const { notify } = useApp();
  const [f, setF] = useState(() => {
    const s = { ...EMPTY, ...Object.fromEntries(Object.entries(initial || {}).map(([k, v]) => [k, v ?? ''])) };
    return { ...s, imagenes: Array.isArray(s.imagenes) ? s.imagenes : [], especificaciones: Array.isArray(s.especificaciones) ? s.especificaciones : [] };
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value, ...(k === 'categoria_id' ? { subcategoria_id: '' } : {}) }));
  const subs = cat.subcategorias.filter((s) => s.categoria_id === f.categoria_id);

  const onFile = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true); setErr('');
    try { const url = await uploadImage(file); setF((s) => ({ ...s, imagen: url })); notify('Imagen subida al bucket.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); e.target.value = ''; }
  };
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const body = { ...f, especificaciones: f.especificaciones.filter((s) => s.nombre.trim() && s.valor.trim()), categoria_id: f.categoria_id || null, subcategoria_id: f.subcategoria_id || null, marca_id: f.marca_id || null,
      precio_oferta: f.precio_oferta === '' || f.precio_oferta == null ? null : f.precio_oferta, oferta_inicio: f.oferta_inicio || null, oferta_fin: f.oferta_fin || null, precio_compra: f.precio_compra === '' ? null : f.precio_compra, stock: Number(f.stock), stock_minimo: Number(f.stock_minimo) };
    // Si la imagen principal es un enlace externo, el backend la copia al bucket; si no puede, devuelve un aviso.
    try { const r = initial?.id ? await api(`/products/${initial.id}`, { method: 'PUT', body }) : await api('/products', { method: 'POST', body }); onSaved(r?.aviso); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  };
  const margen = f.precio_compra !== '' && Number(f.precio) > 0 ? Number(f.precio_oferta || f.precio) - Number(f.precio_compra) : null;
  return (
    <AdminModal wide icon="package" title={initial?.id ? 'Editar producto' : 'Nuevo producto'}
      subtitle={initial?.id ? initial.nombre : 'Completa los datos; podrás editarlos cuando quieras.'} onClose={onClose}>
      <form onSubmit={submit}>
        <h3 className="um-section first">Información</h3>
        <div className="form-grid">
          <Field label="Nombre"><input className="input" required value={f.nombre} onChange={set('nombre')} placeholder="Ej. Laptop Lenovo LOQ 15&quot;" /></Field>
          <Field label="SKU"><input className="input" value={f.sku} onChange={set('sku')} placeholder="Ej. LAP-002" /></Field>
          <Field label="Categoría"><select className="input" value={f.categoria_id} onChange={set('categoria_id')}><option value="">—</option>{cat.categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Field>
          <Field label="Subcategoría"><select className="input" value={f.subcategoria_id} onChange={set('subcategoria_id')} disabled={!subs.length}><option value="">—</option>{subs.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Field>
          <Field label="Marca"><select className="input" value={f.marca_id} onChange={set('marca_id')}><option value="">—</option>{cat.marcas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Field>
        </div>
        <Field label="Descripción"><textarea className="input" rows={3} value={f.descripcion} onChange={set('descripcion')} /></Field>

        <h3 className="um-section">Precios</h3>
        <div className="form-grid three">
          <Field label="Precio de venta (S/, con IGV)" hint="Lo que paga el cliente."><input className="input" type="number" step="0.01" min="0.01" required value={f.precio} onChange={set('precio')} /></Field>
          <Field label="Precio de oferta (opcional)" hint="Menor al de venta."><input className="input" type="number" step="0.01" min="0" value={f.precio_oferta} onChange={set('precio_oferta')} /></Field>
          <Field label="Precio de compra (interno)" hint={margen != null ? `Margen por unidad: ${money(margen)}` : 'Solo lo ve el admin.'}><input className="input" type="number" step="0.01" min="0" value={f.precio_compra} onChange={set('precio_compra')} /></Field>
        </div>
        {/* RF-40: oferta temporal. Sin fechas, la oferta queda activa hasta que se quite. */}
        {f.precio_oferta !== '' && f.precio_oferta != null && (
          <div className="form-grid">
            <Field label="Oferta desde (opcional)" hint="Vacío: desde hoy."><input className="input" type="date" value={f.oferta_inicio || ''} max={f.oferta_fin || undefined} onChange={set('oferta_inicio')} /></Field>
            <Field label="Oferta hasta (opcional)" hint="Después de esta fecha vuelve al precio de venta."><input className="input" type="date" value={f.oferta_fin || ''} min={f.oferta_inicio || undefined} onChange={set('oferta_fin')} /></Field>
          </div>
        )}

        <h3 className="um-section">Inventario</h3>
        <div className="form-grid">
          {!initial?.id && <Field label="Stock inicial"><input className="input" type="number" min="0" value={f.stock} onChange={set('stock')} /></Field>}
          <Field label="Stock mínimo (alerta)" hint="Avisa cuando el stock llegue a este número."><input className="input" type="number" min="0" value={f.stock_minimo} onChange={set('stock_minimo')} /></Field>
        </div>
        {initial?.id && <p className="adm-note"><Icon name="storage" size={16} /> El stock se cambia desde el botón “Stock” de la tabla, para dejar registro del movimiento.</p>}

        <h3 className="um-section">Imágenes</h3>
        <Field label="Imagen principal (se guarda en el bucket S3)">
          <div className="adm-upload">
            <span className="adm-upload-preview">{f.imagen ? <img src={f.imagen} alt="Vista previa" /> : <Icon name="image" size={26} />}</span>
            <div>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={busy} aria-label="Subir imagen principal" />
              <input className="input" placeholder="…o pega una URL https://" value={f.imagen} onChange={set('imagen')} />
            </div>
          </div>
        </Field>
        <GalleryEditor value={f.imagenes} onChange={(imagenes) => setF((s) => ({ ...s, imagenes }))} busy={busy} setBusy={setBusy} setErr={setErr} />

        <h3 className="um-section">Detalles</h3>
        <SpecsEditor value={f.especificaciones} onChange={(especificaciones) => setF((s) => ({ ...s, especificaciones }))} />
        <Field label="Garantía (opcional)" hint="Ej. 12 meses con el fabricante por defectos de fábrica."><input className="input" maxLength={300} value={f.garantia} onChange={set('garantia')} /></Field>

        <h3 className="um-section">Visibilidad</h3>
        <div className="adm-switches">
          <Switch checked={f.activo !== false} onChange={(v) => setF((s) => ({ ...s, activo: v }))} label="Visible en la tienda" hint="Si lo apagas, los clientes no lo ven." />
          <Switch checked={!!f.destacado} onChange={(v) => setF((s) => ({ ...s, destacado: v }))} label="Destacado" hint="Se marca con ★ en el panel." />
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <ModalFooter onCancel={onClose} busy={busy} label={initial?.id ? 'Guardar cambios' : 'Crear producto'} />
      </form>
    </AdminModal>
  );
}

const MOVES = [['ENTRADA', 'Entrada', 'Suma unidades'], ['SALIDA', 'Salida', 'Resta unidades'], ['AJUSTE', 'Ajuste', 'Fija el stock exacto']];
const MOVE_TONE = { ENTRADA: 'ok', SALIDA: 'bad', AJUSTE: 'info', VENTA: 'gold', DEVOLUCION: 'info' };

function StockModal({ p, onClose, onSaved }) {
  const [f, setF] = useState({ tipo: 'ENTRADA', cantidad: 1, motivo: '' });
  const [moves, setMoves] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/products/${p.id}/movements`).then((r) => setMoves(r.movimientos)).catch(() => setMoves([])); }, [p.id]);
  const n = Number(f.cantidad) || 0;
  const despues = f.tipo === 'ENTRADA' ? p.stock + n : f.tipo === 'SALIDA' ? p.stock - n : n;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api(`/products/${p.id}/stock`, { method: 'PUT', body: { ...f, cantidad: n } }); onSaved(); } catch (ex) { setErr(ex.message); setBusy(false); }
  };
  return (
    <AdminModal wide icon="storage" title="Movimiento de stock" subtitle={p.nombre} onClose={onClose}>
      <div className="adm-stock-now">
        <div><small>Stock actual</small><strong>{p.stock}</strong></div>
        <Icon name="arrow-right" size={20} />
        <div className={despues < 0 ? 'bad' : ''}><small>Quedará en</small><strong>{despues}</strong></div>
        <div><small>Mínimo</small><strong>{p.stock_minimo}</strong></div>
      </div>
      <form onSubmit={submit}>
        <fieldset className="um-roles three">
          <legend>Tipo de movimiento</legend>
          {MOVES.map(([v, l, t]) => (
            <label key={v} className={`um-role ${f.tipo === v ? 'on' : ''}`}>
              <input type="radio" name="mov" value={v} checked={f.tipo === v} onChange={() => setF({ ...f, tipo: v })} />
              <span><strong>{l}</strong><small>{t}</small></span>
              <span className="um-check" aria-hidden="true"><Icon name="check" size={14} /></span>
            </label>
          ))}
        </fieldset>
        <div className="form-grid">
          <Field label={f.tipo === 'AJUSTE' ? 'Nuevo stock' : 'Cantidad'}><input className="input" type="number" min="0" required value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} /></Field>
          <Field label="Motivo"><input className="input" required value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder="Ej. Compra a proveedor" /></Field>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <ModalFooter onCancel={onClose} busy={busy} label="Aplicar movimiento" />
      </form>
      <h3 className="um-section">Historial</h3>
      {moves === null ? <p className="muted">Cargando…</p> : moves.length === 0 ? <p className="muted">Sin movimientos todavía.</p> : (
        <div className="table-wrap"><table className="db-table adm-compact"><thead><tr><th>Fecha</th><th>Tipo</th><th>Cant.</th><th>Antes → Después</th><th>Motivo</th></tr></thead>
          <tbody>{moves.map((m) => <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td><Pill tone={MOVE_TONE[m.tipo]}>{m.tipo}</Pill></td><td>{m.cantidad}</td><td>{m.stock_anterior} → <b>{m.stock_nuevo}</b></td><td>{m.motivo}</td></tr>)}</tbody></table></div>
      )}
    </AdminModal>
  );
}

export default function Productos() {
  const { notify } = useApp();
  const [items, setItems] = useState(null);
  const [cat, setCat] = useState({ categorias: [], subcategorias: [], marcas: [] });
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);   // null | {} | producto
  const [stock, setStock] = useState(null);
  const load = useCallback(() => api('/admin/products').then((r) => setItems(r.productos)).catch((e) => notify(e.message, 'error')), [notify]);
  useEffect(() => { load(); api('/admin/catalog').then(setCat).catch(() => {}); }, [load]);

  const [filtro, setFiltro] = useState('todos');
  const [toDelete, setToDelete] = useState(null);
  const del = async (p) => { try { await api(`/products/${p.id}`, { method: 'DELETE' }); notify('Producto eliminado.'); setToDelete(null); load(); } catch (e) { notify(e.message, 'error'); setToDelete(null); } };
  const all = items || [];
  const isLow = (p) => p.stock > 0 && p.stock <= Math.max(p.stock_minimo || 0, 5);
  const FILTERS = { todos: () => true, bajo: isLow, agotados: (p) => p.stock === 0, ocultos: (p) => p.activo === false, ofertas: (p) => p.en_oferta };
  const count = (k) => all.filter(FILTERS[k]).length;
  const shown = all.filter(FILTERS[filtro]).filter((p) => !q || `${p.nombre} ${p.sku} ${p.marca} ${p.categoria}`.toLowerCase().includes(q.toLowerCase()));
  const stockTone = (p) => (p.stock === 0 ? 'bad' : isLow(p) ? 'gold' : 'ok');
  return (
    <>
      <PageHead title="Productos e inventario" subtitle={`${all.length} productos · ${count('bajo') + count('agotados')} necesitan reposición`}>
        <button className="btn btn-primary" onClick={() => setForm({})}><Icon name="plus" size={17} /> Nuevo producto</button>
      </PageHead>
      <div className="adm-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Buscar por nombre, SKU, marca o categoría" />
        <Chips label="Filtrar productos" value={filtro} onChange={setFiltro}
          options={[['todos', 'Todos', all.length], ['bajo', 'Stock bajo', count('bajo')], ['agotados', 'Agotados', count('agotados')], ['ofertas', 'En oferta', count('ofertas')], ['ocultos', 'Ocultos', count('ocultos')]]} />
      </div>
      {items === null ? <p className="muted">Cargando…</p> : (
        <section className="card adm-card">
          {shown.length === 0 ? <Empty title="No hay productos con ese filtro" text="Prueba con otra búsqueda o crea uno nuevo." /> : (
            <div className="table-wrap"><table className="db-table">
              <thead><tr><th>Producto</th><th>Categoría</th><th className="right">Precio</th><th>Stock</th><th>Estado</th><th className="right">Acciones</th></tr></thead>
              <tbody>{shown.map((p) => (
                <tr key={p.id}>
                  <td><div className="adm-prod">
                    <span className="adm-thumb">{p.imagen ? <img src={p.imagen} alt="" /> : <Icon name="image" size={18} />}</span>
                    <span><b>{p.nombre}</b><small>{p.sku || 'sin SKU'} · {p.marca || 'sin marca'}</small></span>
                  </div></td>
                  <td>{p.categoria || '—'}{p.subcategoria && <small className="adm-sub">{p.subcategoria}</small>}</td>
                  <td className="right"><b>{money(p.precio_final)}</b>{p.en_oferta && <small className="adm-old">{money(p.precio)}</small>}{p.precio_oferta != null && !p.en_oferta && <small className="adm-sub">Oferta {p.oferta_fin && p.oferta_fin < new Date().toISOString().slice(0, 10) ? 'vencida' : 'programada'}</small>}</td>
                  <td><Pill tone={stockTone(p)}>{p.stock} unid.</Pill></td>
                  <td>{p.activo === false ? <Pill>Oculto</Pill> : <Pill tone="ok">Visible</Pill>}{p.destacado && <span className="adm-star" title="Destacado" aria-label="Destacado">★</span>}</td>
                  <td className="right"><div className="adm-actions">
                    <IconBtn icon="edit" label={`Editar ${p.nombre}`} onClick={() => setForm(p)} />
                    <IconBtn icon="storage" label={`Movimiento de stock de ${p.nombre}`} onClick={() => setStock(p)} />
                    <IconBtn icon="trash" tone="danger" label={`Eliminar ${p.nombre}`} onClick={() => setToDelete(p)} />
                  </div></td>
                </tr>))}</tbody>
            </table></div>)}
        </section>)}
      {form && <ProductForm initial={form.id ? form : undefined} cat={cat} onClose={() => setForm(null)} onSaved={(aviso) => { setForm(null); load(); notify(aviso || 'Producto guardado.', aviso ? 'error' : undefined); }} />}
      {stock && <StockModal p={stock} onClose={() => setStock(null)} onSaved={() => { setStock(null); load(); notify('Stock actualizado.'); }} />}
      {toDelete && <ConfirmModal title="Eliminar producto" text={`¿Seguro que quieres eliminar “${toDelete.nombre}”? Esta acción no se puede deshacer.`} onCancel={() => setToDelete(null)} onConfirm={() => del(toDelete)} />}
    </>
  );
}
