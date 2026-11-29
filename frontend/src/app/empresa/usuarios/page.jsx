'use client';
import { useEffect, useState, useCallback } from 'react';
import Icon from '@/components/Icon';
import { Chips, ConfirmModal, Empty, IconBtn, PageHead, Pill, SearchBox } from '@/components/admin';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { dateTime } from '@/lib/format';

// Reglas del número según el documento (las mismas que valida el backend).
const DOCS = {
  DNI: { len: 8, digits: true, hint: '8 dígitos' },
  RUC: { len: 11, digits: true, hint: '11 dígitos' },
  CE: { min: 8, len: 12, digits: false, hint: 'Entre 8 y 12 caracteres' },
  PASAPORTE: { min: 6, len: 12, digits: false, hint: 'Entre 6 y 12 caracteres' },
};
const ROLE_OPTIONS = [
  { value: 'cliente', icon: 'user', title: 'Cliente', text: 'Compra en la tienda y ve sus pedidos.' },
  { value: 'admin', icon: 'shield', title: 'Administrador', text: 'Acceso completo al panel de empresa.' },
];

function UField({ id, label, icon, hint, error, children }) {
  return (
    <div className="af-field">
      <label htmlFor={id}>{label}</label>
      <div className={`af-input ${error ? 'invalid' : ''}`}>{icon && <Icon name={icon} size={18} />}{children}</div>
      {(error || hint) && <span className={`af-hint ${error ? 'is-error' : ''}`} id={`${id}-hint`}>{error || hint}</span>}
    </div>
  );
}

function UserForm({ initial, onClose, onSaved }) {
  const editing = Boolean(initial?.id);
  const [f, setF] = useState({ nombre: '', email: '', rol: 'cliente', tipo_documento: 'DNI', numero_documento: '', telefono: '', password: '', ...(initial || {}), ...(initial ? { telefono: initial.telefono || '', password: '' } : {}) });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [touched, setTouched] = useState({});
  const doc = DOCS[f.tipo_documento] || DOCS.DNI;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  // Solo números: se descarta cualquier otro carácter mientras se escribe.
  const digits = (k, max) => (e) => setF((s) => ({ ...s, [k]: e.target.value.replace(/\D/g, '').slice(0, max) }));
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const missing = 9 - f.telefono.length;
  const phoneError = f.telefono && missing > 0 ? `${missing === 1 ? 'Falta 1 dígito' : `Faltan ${missing} dígitos`} (mínimo 9).` : '';
  const docOk = doc.digits ? f.numero_documento.length === doc.len : f.numero_documento.length >= doc.min;
  const docError = f.numero_documento && !docOk ? (doc.digits ? `Debe tener ${doc.len} dígitos (lleva ${f.numero_documento.length}).` : doc.hint) : '';

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    setTouched({ telefono: true, numero_documento: true });
    if (phoneError || !docOk) { setErr('Revisa los campos marcados.'); return; }
    setBusy(true);
    const body = { ...f };
    if (editing && !body.password) delete body.password;
    try { editing ? await api(`/users/${initial.id}`, { method: 'PUT', body }) : await api('/users', { method: 'POST', body }); onSaved(); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  };

  return (
    <div className="um-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="um-modal" role="dialog" aria-modal="true" aria-labelledby="um-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <header className="um-head">
          <span className="um-avatar" aria-hidden="true">{f.nombre.trim() ? f.nombre.trim()[0].toUpperCase() : <Icon name="user" size={22} />}</span>
          <div>
            <h2 id="um-title">{editing ? 'Editar usuario' : 'Nuevo usuario'}</h2>
            <p>{editing ? `Actualiza los datos de ${initial.nombre}.` : 'Crea una cuenta y define qué puede hacer en la tienda.'}</p>
          </div>
          <button type="button" className="um-close" onClick={onClose} aria-label="Cerrar"><Icon name="x" size={18} /></button>
        </header>

        <form onSubmit={submit} noValidate className="um-body">
          <fieldset className="um-roles">
            <legend>Rol</legend>
            {ROLE_OPTIONS.map((r) => (
              <label key={r.value} className={`um-role ${f.rol === r.value ? 'on' : ''}`}>
                <input type="radio" name="um-rol" value={r.value} checked={f.rol === r.value} onChange={set('rol')} />
                <span className="um-role-icon"><Icon name={r.icon} size={20} /></span>
                <span><strong>{r.title}</strong><small>{r.text}</small></span>
                <span className="um-check" aria-hidden="true"><Icon name="check" size={14} /></span>
              </label>
            ))}
          </fieldset>

          <h3 className="um-section">Datos personales</h3>
          <UField id="um-nombre" label="Nombre completo" icon="user">
            <input id="um-nombre" required value={f.nombre} onChange={set('nombre')} autoComplete="name" placeholder="Ej. Ana Pérez" autoFocus />
          </UField>
          <div className="um-row">
            <UField id="um-email" label="Correo" icon="mail">
              <input id="um-email" type="email" required value={f.email} onChange={set('email')} autoComplete="email" placeholder="correo@ejemplo.com" />
            </UField>
            <UField id="um-tel" label="Teléfono (opcional)" icon="phone" hint="Solo números, mínimo 9 dígitos." error={touched.telefono && phoneError}>
              <input id="um-tel" type="tel" inputMode="numeric" pattern="\d{9,15}" minLength={9} maxLength={15} value={f.telefono}
                onChange={digits('telefono', 15)} onBlur={touch('telefono')} placeholder="987654321" aria-describedby="um-tel-hint" aria-invalid={Boolean(touched.telefono && phoneError)} />
            </UField>
          </div>
          <div className="um-row um-doc">
            <div className="af-field">
              <label htmlFor="um-tipo">Documento</label>
              <div className="af-input"><Icon name="card" size={18} />
                <select id="um-tipo" value={f.tipo_documento} onChange={(e) => setF((s) => ({ ...s, tipo_documento: e.target.value, numero_documento: '' }))}>
                  <option value="DNI">DNI</option><option value="RUC">RUC</option><option value="CE">Carné de extranjería</option><option value="PASAPORTE">Pasaporte</option>
                </select>
              </div>
            </div>
            <UField id="um-doc" label="Número" icon="tag" hint={doc.hint} error={touched.numero_documento && docError}>
              <input id="um-doc" required value={f.numero_documento} onBlur={touch('numero_documento')}
                onChange={doc.digits ? digits('numero_documento', doc.len) : (e) => setF((s) => ({ ...s, numero_documento: e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, doc.len) }))}
                inputMode={doc.digits ? 'numeric' : 'text'} maxLength={doc.len} placeholder={doc.digits ? '0'.repeat(doc.len) : ''}
                aria-describedby="um-doc-hint" aria-invalid={Boolean(touched.numero_documento && docError)} />
            </UField>
          </div>

          <h3 className="um-section">Acceso</h3>
          <UField id="um-pass" label={editing ? 'Nueva contraseña (opcional)' : 'Contraseña'} icon="lock" hint={editing ? 'Déjala vacía para mantener la actual.' : 'Entre 8 y 64 caracteres.'}>
            <input id="um-pass" type={showPass ? 'text' : 'password'} minLength={8} maxLength={64} required={!editing} value={f.password} onChange={set('password')} autoComplete="new-password" aria-describedby="um-pass-hint" />
            <button type="button" className="af-eye" onClick={() => setShowPass((v) => !v)} aria-pressed={showPass} aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
              <Icon name={showPass ? 'eye' : 'eye-off'} size={18} />
            </button>
          </UField>

          {err && <p className="err" role="alert">{err}</p>}
          <footer className="um-foot">
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Guardando…</> : <><Icon name="check" size={17} /> {editing ? 'Guardar cambios' : 'Crear usuario'}</>}</button>
          </footer>
        </form>
      </div>
    </div>
  );
}

export default function Usuarios() {
  const { notify, user: me } = useApp();
  const [users, setUsers] = useState(null);
  const [form, setForm] = useState(null);
  const load = useCallback(() => api('/users').then((r) => setUsers(r.usuarios)).catch((e) => notify(e.message, 'error')), [notify]);
  useEffect(() => { load(); }, [load]);
  const [q, setQ] = useState('');
  const [rol, setRol] = useState('todos');
  const [toDelete, setToDelete] = useState(null);
  const act = async (fn, msg) => { try { await fn(); if (msg) notify(msg); load(); } catch (e) { notify(e.message, 'error'); } };
  const all = users || [];
  const count = (r) => (r === 'todos' ? all.length : r === 'inactivos' ? all.filter((u) => u.activo === false).length : all.filter((u) => u.rol === r).length);
  const shown = all
    .filter((u) => rol === 'todos' || (rol === 'inactivos' ? u.activo === false : u.rol === rol))
    .filter((u) => !q || `${u.nombre} ${u.email} ${u.numero_documento || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead title="Usuarios" subtitle={`${count('admin')} administrador(es) · ${count('cliente')} cliente(s)`}>
        <button className="btn btn-primary" onClick={() => setForm({})}><Icon name="plus" size={17} /> Nuevo usuario</button>
      </PageHead>
      <div className="adm-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Buscar por nombre, correo o documento" />
        <Chips label="Filtrar por rol" value={rol} onChange={setRol}
          options={[['todos', 'Todos', count('todos')], ['admin', 'Administradores', count('admin')], ['cliente', 'Clientes', count('cliente')], ['inactivos', 'Inactivos', count('inactivos')]]} />
      </div>
      {users === null ? <p className="muted">Cargando…</p> : (
        <section className="card adm-card">
          {shown.length === 0 ? <Empty icon="users" title="No hay usuarios con ese filtro" /> : (
            <div className="table-wrap"><table className="db-table">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Documento</th><th>Último acceso</th><th>Estado</th><th className="right">Acciones</th></tr></thead>
              <tbody>{shown.map((u) => (
                <tr key={u.id}>
                  <td><div className="adm-prod">
                    <span className={`adm-avatar ${u.rol === 'admin' ? 'admin' : ''}`} aria-hidden="true">{u.nombre.trim()[0]?.toUpperCase()}</span>
                    <span><b>{u.nombre}{u.id === me.id && <em className="adm-you">Tú</em>}</b><small>{u.email}</small></span>
                  </div></td>
                  <td>{u.rol === 'admin' ? <Pill tone="navy"><Icon name="shield" size={12} /> Administrador</Pill> : <Pill tone="info"><Icon name="user" size={12} /> Cliente</Pill>}</td>
                  <td>{u.tipo_documento ? <><small className="adm-sub inline">{u.tipo_documento}</small> {u.numero_documento}</> : '—'}</td>
                  <td>{u.ultimo_acceso ? dateTime(u.ultimo_acceso) : <span className="muted">Nunca</span>}</td>
                  <td>{u.activo === false ? <Pill tone="bad">Inactivo</Pill> : <Pill tone="ok">Activo</Pill>}</td>
                  <td className="right"><div className="adm-actions">
                    <IconBtn icon="edit" label={`Editar a ${u.nombre}`} onClick={() => setForm(u)} />
                    {u.id !== me.id && <>
                      <IconBtn icon={u.activo === false ? 'check' : 'x'} label={u.activo === false ? `Activar a ${u.nombre}` : `Desactivar a ${u.nombre}`}
                        onClick={() => act(() => api(`/users/${u.id}/active`, { method: 'PATCH', body: { activo: u.activo === false } }), u.activo === false ? 'Usuario activado.' : 'Usuario desactivado.')} />
                      <IconBtn icon="trash" tone="danger" label={`Eliminar a ${u.nombre}`} onClick={() => setToDelete(u)} />
                    </>}
                  </div></td>
                </tr>))}</tbody>
            </table></div>)}
        </section>)}
      {form && <UserForm initial={form.id ? form : undefined} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); notify('Usuario guardado.'); }} />}
      {toDelete && <ConfirmModal title="Eliminar usuario" text={`¿Seguro que quieres eliminar a ${toDelete.nombre} (${toDelete.email})? Si tiene compras, no se podrá eliminar: desactívalo en su lugar.`}
        onCancel={() => setToDelete(null)} onConfirm={async () => { await act(() => api(`/users/${toDelete.id}`, { method: 'DELETE' }), 'Usuario eliminado.'); setToDelete(null); }} />}
    </>
  );
}
