'use client';
import { Suspense, createContext, useContext, useEffect, useState } from 'react';
import Guard from '@/components/Guard';
import AccountShell, { useAccountSection } from '@/components/AccountShell';
import AddressForm from '@/components/AddressForm';
import { ConfirmModal } from '@/components/admin';
import Icon from '@/components/Icon';
import { api } from '@/lib/api';
import { useApp, THEMES } from '@/context/AppContext';
import { DOCS, docValid, docClean } from '@/lib/docs';

/** Campo de "Mi cuenta": etiqueta, control con icono, ayuda o error. */
function AccField({ label, req, icon, hint, error, children, extra }) {
  return (
    <div className={`acc-field ${error ? 'bad' : ''}`}>
      <span className="acc-label">{label}{req && <i aria-hidden="true"> *</i>}</span>
      <div className="acc-control">
        {extra}
        <div className="acc-input">{icon && <Icon name={icon} size={18} />}{children}</div>
      </div>
      {error ? <small className="acc-err" role="alert">{error}</small> : hint && <small className="acc-hint">{hint}</small>}
    </div>
  );
}

// true en la vista del administrador (una sola página con tarjetas); false en "Mi cuenta" del cliente.
const AdminView = createContext(false);

function Card({ icon, tone = 'violet', title, text, actions, children }) {
  const admin = useContext(AdminView);
  if (admin) {
    return (
      <section className={`card cfg-card tone-${tone}`}>
        <header className="cfg-card-head">
          <span className="cfg-tile"><Icon name={icon} size={20} /></span>
          <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
          {actions}
        </header>
        {children}
      </section>
    );
  }
  return (
    <div className="acc-card">
      <div className="acc-card-head"><h2><Icon name={icon} size={20} /> {title}</h2>{text && <p>{text}</p>}</div>
      {children}
    </div>
  );
}

/** Botones del formulario: en la vista admin, un solo botón a todo el ancho. */
function Actions({ busy, canSave, canCancel, onCancel, label, busyLabel, icon }) {
  const admin = useContext(AdminView);
  if (admin) {
    return (
      <div className="cfg-actions">
        <button className="btn cfg-save" disabled={busy || !canSave}><Icon name={icon} size={17} /> {busy ? busyLabel : label}</button>
      </div>
    );
  }
  return (
    <div className="acc-actions">
      <button type="button" className="btn acc-cancel" disabled={!canCancel || busy} onClick={onCancel}>Cancelar</button>
      <button className="btn acc-save" disabled={busy || !canSave}>{busy ? busyLabel : label}</button>
    </div>
  );
}

function Perfil() {
  const { user, setUser, notify } = useApp();
  // RF-06: el documento queda bloqueado después del registro; si la cuenta no tiene (p. ej. Google), se registra una sola vez.
  const hasDoc = !!user.numero_documento && user.numero_documento !== '00000000';
  const initial = () => ({ nombre: user.nombre || '', email: user.email || '', telefono: user.telefono || '', tipo_documento: user.tipo_documento || 'DNI', numero_documento: hasDoc ? user.numero_documento : '' });
  const [p, setP] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const doc = DOCS[p.tipo_documento] || DOCS.DNI;
  const errs = {
    nombre: p.nombre.trim().length < 3 ? 'Escribe tu nombre completo.' : '',
    doc: !hasDoc && p.numero_documento && !docValid(p.tipo_documento, p.numero_documento) ? doc.msg : '',
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email.trim()) ? 'Escribe un correo válido.' : '',
    telefono: p.telefono && !/^\d{9}$/.test(p.telefono) ? 'Debe tener exactamente 9 dígitos.' : '',
  };
  const changed = JSON.stringify(p) !== JSON.stringify(initial());
  const save = async (e) => {
    e.preventDefault(); setTouched(true); setErr('');
    if (Object.values(errs).some(Boolean)) return;
    setBusy(true);
    const body = { nombre: p.nombre.trim(), email: p.email.trim(), telefono: p.telefono };
    if (!hasDoc && p.numero_documento) Object.assign(body, { tipo_documento: p.tipo_documento, numero_documento: p.numero_documento });
    try { const r = await api('/auth/profile', { method: 'PUT', body }); setUser(r.user); setP({ nombre: r.user.nombre || '', email: r.user.email || '', telefono: r.user.telefono || '', tipo_documento: r.user.tipo_documento || 'DNI', numero_documento: r.user.numero_documento && r.user.numero_documento !== '00000000' ? r.user.numero_documento : '' }); setTouched(false); notify('Perfil actualizado.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  const show = (k) => (touched ? errs[k] : '');
  const admin = useContext(AdminView);
  return (
    <Card icon="user" tone="violet" title={admin ? 'Perfil personal' : 'Información personal'} text={admin ? 'Nombre y datos de contacto' : 'Actualiza tus datos personales.'}>
      {admin && (
        <div className="cfg-who">
          <span className="cfg-avatar" aria-hidden="true">{(user.nombre || '?').trim().charAt(0).toUpperCase()}</span>
          <div><strong>{user.nombre}</strong><small>{user.email}</small></div>
          <span className="cfg-badge"><Icon name="shield" size={14} /> Administrador</span>
        </div>
      )}
      <form onSubmit={save} noValidate className={admin ? 'cfg-body' : undefined}>
        <div className="acc-grid">
          <AccField label="Nombre completo" req icon="user" error={show('nombre')}>
            <input value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} maxLength={120} autoComplete="name" aria-label="Nombre completo" />
          </AccField>
          <AccField label="Documento" req={!hasDoc} icon="id" hint={hasDoc ? 'No se puede modificar después del registro.' : `Puedes registrarlo una sola vez. ${doc.hint || ''}`} error={show('doc')}
            extra={(
              <select className="acc-select" value={p.tipo_documento} aria-label="Tipo de documento" disabled={hasDoc}
                onChange={(e) => setP({ ...p, tipo_documento: e.target.value, numero_documento: docClean(e.target.value, p.numero_documento) })}>
                {Object.keys(DOCS).map((t) => <option key={t} value={t}>{t === 'PASAPORTE' ? 'Pasaporte' : t}</option>)}
              </select>
            )}>
            <input value={p.numero_documento} onChange={(e) => setP({ ...p, numero_documento: docClean(p.tipo_documento, e.target.value) })}
              readOnly={hasDoc} placeholder={hasDoc ? '' : 'Registra tu documento'} inputMode={doc.digits ? 'numeric' : 'text'} aria-label="Número de documento" />
          </AccField>
          <AccField label="Teléfono" icon="phone" hint="9 dígitos, sin espacios" error={show('telefono')}>
            <input value={p.telefono} onChange={(e) => setP({ ...p, telefono: e.target.value.replace(/\D/g, '').slice(0, 9) })} maxLength={9} inputMode="tel" autoComplete="tel" placeholder="Ingresa tu teléfono" aria-label="Teléfono" />
          </AccField>
          <AccField label="Correo electrónico" req icon="mail" hint="Es tu usuario para iniciar sesión." error={show('email')}>
            <input type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} maxLength={320} autoComplete="email" aria-label="Correo electrónico" />
          </AccField>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <Actions busy={busy} canSave={changed} canCancel={changed} onCancel={() => { setP(initial()); setTouched(false); setErr(''); }}
          label={admin ? 'Guardar perfil' : 'Guardar cambios'} busyLabel="Guardando…" icon="check" />
      </form>
    </Card>
  );
}

function PassInput({ value, onChange, show, label, autoComplete }) {
  return <input type={show ? 'text' : 'password'} value={value} onChange={onChange} maxLength={64} autoComplete={autoComplete} aria-label={label} />;
}

function Seguridad() {
  const { notify } = useApp();
  const empty = { actual: '', nueva: '', repetir: '' };
  const [pw, setPw] = useState(empty);
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const errs = {
    actual: !pw.actual ? 'Escribe tu contraseña actual.' : '',
    nueva: pw.nueva.length < 8 ? 'Mínimo 8 caracteres.' : /^\s|\s$/.test(pw.nueva) ? 'Sin espacios al inicio ni al final.' : '',
    repetir: pw.repetir !== pw.nueva ? 'Las contraseñas no coinciden.' : '',
  };
  const save = async (e) => {
    e.preventDefault(); setTouched(true); setErr('');
    if (Object.values(errs).some(Boolean)) return;
    setBusy(true);
    try { await api('/auth/change-password', { method: 'POST', body: { actual: pw.actual, nueva: pw.nueva, confirmacion: pw.repetir } }); setPw(empty); setTouched(false); notify('Contraseña actualizada.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setPw({ ...pw, [k]: e.target.value });
  const eye = (
    <button type="button" className="acc-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar contraseñas' : 'Mostrar contraseñas'} aria-pressed={show}>
      <Icon name={show ? 'eye' : 'eye-off'} size={18} />
    </button>
  );
  const admin = useContext(AdminView);
  return (
    <Card icon="shield" tone="orange" title={admin ? 'Seguridad' : 'Cambiar contraseña'} text={admin ? 'Actualiza tu contraseña' : 'Usa una contraseña segura que no uses en otros sitios.'}>
      <form onSubmit={save} noValidate className={admin ? 'cfg-body' : undefined}>
        <div className="acc-grid">
          <div className="acc-span">
            <AccField label="Contraseña actual" req icon="lock" error={touched ? errs.actual : ''}>
              <PassInput value={pw.actual} onChange={set('actual')} show={show} label="Contraseña actual" autoComplete="current-password" />{eye}
            </AccField>
          </div>
          <AccField label="Nueva contraseña" req icon="lock" hint="Entre 8 y 64 caracteres" error={touched ? errs.nueva : ''}>
            <PassInput value={pw.nueva} onChange={set('nueva')} show={show} label="Nueva contraseña" autoComplete="new-password" />{admin && eye}
          </AccField>
          <AccField label="Repite la nueva contraseña" req icon="lock" error={touched ? errs.repetir : ''}>
            <PassInput value={pw.repetir} onChange={set('repetir')} show={show} label="Repite la nueva contraseña" autoComplete="new-password" />{admin && eye}
          </AccField>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <Actions busy={busy} canSave={!admin || !!(pw.actual && pw.nueva && pw.repetir)} canCancel={!!(pw.actual || pw.nueva || pw.repetir)}
          onCancel={() => { setPw(empty); setTouched(false); setErr(''); }}
          label={admin ? 'Cambiar contraseña' : 'Actualizar contraseña'} busyLabel="Guardando…" icon="lock" />
      </form>
    </Card>
  );
}

function Direcciones({ edit, setEdit }) {
  const { notify } = useApp();
  const [addrs, setAddrs] = useState(null);
  const [del, setDel] = useState(null);
  const load = () => api('/addresses').then((r) => setAddrs(r.direcciones)).catch(() => setAddrs([]));
  useEffect(() => { load(); }, []);
  const makeDefault = async (a) => { try { await api(`/addresses/${a.id}`, { method: 'PUT', body: { predeterminada: true } }); notify('Dirección predeterminada actualizada.'); load(); } catch (e) { notify(e.message, 'error'); } };
  const admin = useContext(AdminView);
  const modals = (
    <>
      {edit && <AddressForm initial={edit.id ? edit : undefined} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); notify('Dirección guardada.'); load(); }} />}
      {del && <ConfirmModal title="Eliminar dirección" text={`¿Eliminar “${del.alias || del.direccion_linea1}”?`}
        onCancel={() => setDel(null)} onConfirm={async () => { await api(`/addresses/${del.id}`, { method: 'DELETE' }); setDel(null); notify('Dirección eliminada.'); load(); }} />}
    </>
  );

  // Vista admin: "Libreta de direcciones" con tarjetas compactas y acciones con icono al pie.
  if (admin) {
    return (
      <Card icon="pin" tone="cyan" title="Libreta de direcciones" text="Gestiona tus direcciones de envío"
        actions={<button className="btn cfg-add" onClick={() => setEdit({})}><Icon name="plus" size={16} /> Agregar</button>}>
        <div className="cfg-body">
          {addrs === null ? <p className="muted">Cargando…</p> : addrs.length === 0 ? (
            <div className="acc-empty"><span><Icon name="pin" size={28} /></span><strong>Sin direcciones</strong><p>Agrega tu primera dirección de envío.</p></div>
          ) : (
            <ul className="cfg-addrs">
              {addrs.map((a, idx) => (
                <li key={a.id} className={a.predeterminada ? 'main' : ''}>
                  <div className="cfg-addr-body">
                    <div className="cfg-addr-title">
                      <span className="cfg-addr-pin"><Icon name="pin" size={16} /></span>
                      <strong>{a.alias || 'Dirección'}</strong>
                      {a.predeterminada && <span className="acc-pill">Principal</span>}
                    </div>
                    <p><Icon name="user" size={14} /> {a.destinatario}</p>
                    <p><Icon name="store" size={14} /> {a.direccion_linea1}</p>
                    <p className="cfg-addr-sub">{[a.distrito, a.provincia].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="cfg-addr-foot">
                    {!a.predeterminada && <button className="cfg-link" data-a11y={`Hacer principal la dirección guardada ${idx + 1}`} onClick={() => makeDefault(a)}>Hacer principal</button>}
                    <button className="cfg-icon" data-a11y={`Editar dirección guardada ${idx + 1}`} onClick={() => setEdit(a)} aria-label={`Editar ${a.alias || 'dirección'}`} title="Editar"><Icon name="edit" size={16} /></button>
                    <button className="cfg-icon del" data-a11y={`Eliminar dirección guardada ${idx + 1}`} onClick={() => setDel(a)} aria-label={`Eliminar ${a.alias || 'dirección'}`} title="Eliminar"><Icon name="trash" size={16} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {modals}
      </Card>
    );
  }

  return (
    <>
      {addrs === null ? <p className="muted">Cargando…</p> : addrs.length === 0 ? (
        <div className="acc-empty">
          <span><Icon name="pin" size={30} /></span>
          <strong>Aún no tienes direcciones guardadas</strong>
          <p>Agrega una para que tus compras lleguen más rápido.</p>
          <button className="btn acc-save" onClick={() => setEdit({})}><Icon name="plus" size={16} /> Agregar dirección</button>
        </div>
      ) : (
        <ul className="acc-addrs">
          {addrs.map((a, idx) => (
            <li key={a.id} className={a.predeterminada ? 'main' : ''}>
              <div className="acc-addr-top">
                <strong><Icon name="pin" size={16} /> {a.alias || 'Dirección'}</strong>
                {a.predeterminada && <span className="acc-pill">Predeterminada</span>}
              </div>
              <p>{a.direccion_linea1}</p>
              <p className="muted">{[a.distrito, a.provincia, a.departamento].filter(Boolean).join(', ')}</p>
              {a.referencia && <p className="muted">Ref.: {a.referencia}</p>}
              <p className="muted">{a.destinatario}{a.telefono_contacto ? ` · ${a.telefono_contacto}` : ''}</p>
              <div className="acc-addr-actions">
                <button className="btn btn-sm" data-a11y={`Editar dirección guardada ${idx + 1}`} onClick={() => setEdit(a)}><Icon name="edit" size={14} /> Editar</button>
                {!a.predeterminada && <button className="btn btn-sm" data-a11y={`Hacer predeterminada la dirección guardada ${idx + 1}`} onClick={() => makeDefault(a)}>Hacer predeterminada</button>}
                <button className="btn btn-sm acc-del" data-a11y={`Eliminar dirección guardada ${idx + 1}`} onClick={() => setDel(a)} aria-label={`Eliminar ${a.alias || 'dirección'}`}><Icon name="trash" size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {modals}
    </>
  );
}

// RF-26 / HU-011: temas de apariencia (solo con sesión). Vista previa de cada uno y aplicación inmediata.
const THEME_INFO = {
  clasico: { nombre: 'Clásico NovaTech', desc: 'Azul noche y dorado, el estilo de la tienda.', colors: ['#111a2e', '#b08a3e', '#f7f6f2'] },
  oceano: { nombre: 'Océano', desc: 'Turquesa y azul profundo, fresco y sereno.', colors: ['#0c3b4a', '#14a3a8', '#eef8f8'] },
  atardecer: { nombre: 'Atardecer', desc: 'Tonos cálidos de naranja y vino.', colors: ['#4a1d2c', '#e07a3f', '#fcf3ec'] },
};
function Apariencia() {
  const { theme, setTheme, notify } = useApp();
  return (
    <Card icon="sparkle" tone="violet" title="Apariencia" text="Elige un tema de color. Se aplica al instante y se guarda en tu cuenta.">
      <div className="theme-grid" role="radiogroup" aria-label="Tema de color">
        {THEMES.map((t) => {
          const info = THEME_INFO[t];
          const on = theme === t;
          return (
            <button key={t} type="button" role="radio" aria-checked={on} className={`theme-opt ${on ? 'on' : ''}`}
              onClick={() => { if (!on) { setTheme(t); notify(`Tema ${info.nombre} aplicado.`); } }}>
              <span className="theme-preview" style={{ '--p1': info.colors[0], '--p2': info.colors[1], '--p3': info.colors[2] }} aria-hidden="true">
                <span className="tp-bar" /><span className="tp-card"><i /><i /><b /></span><span className="tp-card"><i /><i /><b /></span>
              </span>
              <span className="theme-copy"><strong>{info.nombre}{on && <span className="acc-pill">Activo</span>}</strong><small>{info.desc}</small></span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const SECTIONS = {
  perfil: { title: 'Mi perfil', subtitle: 'Gestiona tu información personal y la configuración de tu cuenta.' },
  seguridad: { title: 'Seguridad', subtitle: 'Mantén tu cuenta protegida.' },
  direcciones: { title: 'Mis direcciones', subtitle: 'Direcciones de envío para tus compras.' },
  apariencia: { title: 'Apariencia', subtitle: 'Personaliza los colores de la tienda en tu cuenta.' },
};

/** Administrador: todo en una sola página (perfil arriba; seguridad y direcciones lado a lado). */
function AdminConfig() {
  const [edit, setEdit] = useState(null);
  return (
    <AdminView.Provider value>
      <div className="cfg">
        <header className="cfg-head">
          <h1>Configuración</h1>
          <p>Perfil, seguridad y direcciones de envío</p>
        </header>
        <Perfil />
        <div className="cfg-row">
          <Seguridad />
          <Direcciones edit={edit} setEdit={setEdit} />
        </div>
        <Apariencia />
      </div>
    </AdminView.Provider>
  );
}

function Config() {
  const { user } = useApp();
  const s = useAccountSection();
  const [edit, setEdit] = useState(null);
  const sec = SECTIONS[s] || SECTIONS.perfil;
  if (user?.rol === 'admin') return <AdminConfig />;
  return (
    <AccountShell title={sec.title} subtitle={sec.subtitle}
      actions={s === 'direcciones' && <button className="btn acc-save acc-add" onClick={() => setEdit({})}><Icon name="plus" size={16} /> Agregar</button>}>
      {s === 'seguridad' ? <Seguridad /> : s === 'direcciones' ? <Direcciones edit={edit} setEdit={setEdit} /> : s === 'apariencia' ? <Apariencia /> : <Perfil />}
    </AccountShell>
  );
}

export default function Page() { return <Guard><Suspense><Config /></Suspense></Guard>; }
