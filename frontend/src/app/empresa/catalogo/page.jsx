'use client';
import { useEffect, useState, useCallback } from 'react';
import Field from '@/components/Field';
import Icon from '@/components/Icon';
import { AdminModal, Chips, ConfirmModal, Empty, IconBtn, ModalFooter, PageHead, Pill, SearchBox, Switch } from '@/components/admin';
import { api, uploadImage } from '@/lib/api';
import { useApp } from '@/context/AppContext';

// Cada pestaña es un CRUD sencillo sobre el mismo endpoint.
const TABS = {
  categorias: { label: 'Categorías', one: 'categoría', nuevo: 'Nueva categoría', una: 'una categoría', icon: 'grid', path: '/categories', fields: [['nombre', 'Nombre'], ['descripcion', 'Descripción', 'text', 'Se muestra en la tienda bajo el nombre.'], ['orden', 'Orden', 'number', 'Las de menor número aparecen primero.']] },
  subcategorias: { label: 'Subcategorías', one: 'subcategoría', nuevo: 'Nueva subcategoría', una: 'una subcategoría', icon: 'layers2', path: '/subcategories', fields: [['nombre', 'Nombre'], ['orden', 'Orden', 'number', 'Las de menor número aparecen primero.']], parent: 'categoria_id' },
  marcas: { label: 'Marcas', one: 'marca', nuevo: 'Nueva marca', una: 'una marca', icon: 'tag', path: '/brands', fields: [['nombre', 'Nombre'], ['orden', 'Orden', 'number', 'Las de menor número aparecen primero.']] },
  banners: { label: 'Banners', one: 'banner', nuevo: 'Nuevo banner', una: 'un banner', icon: 'image', path: '/banners', fields: [['titulo', 'Título'], ['subtitulo', 'Subtítulo'], ['enlace', 'Enlace', 'text', 'Ej. /ofertas/ o /categoria/?c=laptops'], ['orden', 'Orden', 'number', 'Orden en el carrusel de la portada.']], image: true },
};

function ItemForm({ tab, initial, cats, onClose, onSaved }) {
  const { notify } = useApp();
  const [f, setF] = useState({ activo: true, orden: 0, ...(initial || {}) });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { initial?.id ? await api(`${tab.path}/${initial.id}`, { method: 'PUT', body: f }) : await api(tab.path, { method: 'POST', body: f }); onSaved(); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  };
  const onFile = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true);
    try { const url = await uploadImage(file); setF((s) => ({ ...s, imagen: url })); notify('Imagen subida.'); } catch (ex) { setErr(ex.message); } finally { setBusy(false); e.target.value = ''; }
  };
  return (
    <AdminModal icon={tab.icon} title={initial?.id ? `Editar ${tab.one}` : tab.nuevo}
      subtitle={initial?.id ? (initial.nombre || initial.titulo) : `Agrega ${tab.una} al catálogo.`} onClose={onClose}>
      <form onSubmit={submit}>
        {tab.parent && <Field label="Categoría"><select className="input" required value={f.categoria_id || ''} onChange={set('categoria_id')}><option value="">Elige…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Field>}
        {tab.fields.map(([k, label, type, hint]) => <Field key={k} label={label} hint={hint}><input className="input" type={type || 'text'} required={k === 'nombre' || k === 'titulo'} value={f[k] ?? ''} onChange={set(k)} /></Field>)}
        {tab.image && (
          <Field label="Imagen del banner" hint="Recomendado: 1920 × 580 px (JPG, PNG o WebP, hasta 5 MB).">
            <div className={`adm-banner-preview ${f.imagen ? '' : 'empty'}`}>{f.imagen ? <img src={f.imagen} alt="Vista previa del banner" /> : <span><Icon name="image" size={28} />Sin imagen</span>}</div>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={busy} aria-label="Subir imagen del banner" />
          </Field>
        )}
        <div className="adm-switches"><Switch checked={f.activo !== false} onChange={(v) => setF((s) => ({ ...s, activo: v }))} label="Activo" hint={tab.image ? 'Se muestra en la portada.' : 'Visible en la tienda.'} /></div>
        {err && <p className="err" role="alert">{err}</p>}
        <ModalFooter onCancel={onClose} busy={busy} label={initial?.id ? 'Guardar cambios' : 'Crear'} />
      </form>
    </AdminModal>
  );
}

export default function Catalogo() {
  const { notify } = useApp();
  const [tabKey, setTabKey] = useState('categorias');
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [q, setQ] = useState('');
  const tab = TABS[tabKey];
  const load = useCallback(async () => {
    try { const [c, b] = await Promise.all([api('/admin/catalog'), api('/admin/banners')]); setData({ ...c, banners: b.banners }); } catch (e) { notify(e.message, 'error'); }
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const del = async (it) => {
    try { await api(`${tab.path}/${it.id}`, { method: 'DELETE' }); notify('Eliminado.'); load(); } catch (e) { notify(e.message, 'error'); } finally { setToDelete(null); }
  };
  const nameOf = (it) => it.nombre || it.titulo;
  const parentName = (it) => data.categorias.find((c) => c.id === it.categoria_id)?.nombre;
  const subsOf = (c) => data.subcategorias.filter((s) => s.categoria_id === c.id).length;
  const rows = (data?.[tabKey] || []).filter((it) => !q || `${nameOf(it)} ${it.descripcion || ''} ${it.subtitulo || ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

  return (
    <>
      <PageHead title="Categorías, marcas y banners" subtitle="Organiza cómo se agrupa y presenta tu catálogo en la tienda.">
        <button className="btn btn-primary" onClick={() => setForm({})}><Icon name="plus" size={17} /> {tab.nuevo}</button>
      </PageHead>
      <div className="adm-toolbar">
        <Chips label="Sección" value={tabKey} onChange={(k) => { setTabKey(k); setQ(''); }}
          options={Object.entries(TABS).map(([k, t]) => [k, t.label, data?.[k]?.length ?? 0])} />
        <SearchBox value={q} onChange={setQ} placeholder={`Buscar en ${tab.label.toLowerCase()}`} />
      </div>
      {data === null ? <p className="muted">Cargando…</p> : (
        <section className="card adm-card">
          {rows.length === 0 ? <Empty icon={tab.icon} title={q ? 'Sin resultados' : `Aún no hay ${tab.label.toLowerCase()}`} text={q ? 'Prueba con otra búsqueda.' : 'Crea la primera con el botón de arriba.'} /> : (
            <div className="table-wrap"><table className="db-table">
              <thead><tr>
                <th>{tab.image ? 'Banner' : 'Nombre'}</th>
                {tabKey === 'categorias' && <th>Subcategorías</th>}
                {tab.parent && <th>Categoría</th>}
                {tab.image && <th>Enlace</th>}
                <th>Orden</th><th>Estado</th><th className="right">Acciones</th>
              </tr></thead>
              <tbody>{rows.map((it) => (
                <tr key={it.id}>
                  <td>{tab.image ? (
                    <div className="adm-prod"><span className="adm-thumb wide">{it.imagen ? <img src={it.imagen} alt="" /> : <Icon name="image" size={18} />}</span>
                      <span><b>{it.titulo}</b><small>{it.subtitulo || 'Sin subtítulo'}</small></span></div>
                  ) : <><b>{nameOf(it)}</b>{it.descripcion && <small className="adm-sub">{it.descripcion}</small>}</>}</td>
                  {tabKey === 'categorias' && <td><Pill tone="info">{subsOf(it)}</Pill></td>}
                  {tab.parent && <td>{parentName(it) || '—'}</td>}
                  {tab.image && <td>{it.enlace ? <code className="adm-code">{it.enlace}</code> : '—'}</td>}
                  <td>{it.orden ?? 0}</td>
                  <td>{it.activo === false ? <Pill>Inactivo</Pill> : <Pill tone="ok">Activo</Pill>}</td>
                  <td className="right"><div className="adm-actions">
                    <IconBtn icon="edit" label={`Editar ${nameOf(it)}`} onClick={() => setForm(it)} />
                    <IconBtn icon="trash" tone="danger" label={`Eliminar ${nameOf(it)}`} onClick={() => setToDelete(it)} />
                  </div></td>
                </tr>))}</tbody>
            </table></div>)}
        </section>)}
      {form && <ItemForm tab={tab} initial={form.id ? form : undefined} cats={data.categorias} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); notify('Guardado.'); }} />}
      {toDelete && <ConfirmModal title={`Eliminar ${tab.one}`} text={`¿Seguro que quieres eliminar “${nameOf(toDelete)}”? Esta acción no se puede deshacer.`} onCancel={() => setToDelete(null)} onConfirm={() => del(toDelete)} />}
    </>
  );
}
