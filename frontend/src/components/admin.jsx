'use client';
// Piezas comunes de las páginas del panel de empresa (mismo estilo que el Dashboard).
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="adm-head">
      <div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
      {children && <div className="adm-head-actions">{children}</div>}
    </div>
  );
}

/** Ventana del panel: cabecera azul noche con icono, cuerpo y pie con botones. */
export function AdminModal({ icon = 'grid', title, subtitle, onClose, children, wide, className = '' }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Solo al abrir: enfoca el primer campo, bloquea el scroll y cierra con Escape.
  useEffect(() => {
    const last = document.activeElement;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => ref.current?.querySelector('[autofocus], input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea')?.focus(), 30);
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    document.addEventListener('keydown', key);
    return () => { clearTimeout(t); document.removeEventListener('keydown', key); document.body.style.overflow = ''; last?.focus?.(); };
  }, []);
  return (
    <div className="um-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`um-modal ${wide ? 'wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-labelledby="am-title">
        <header className="um-head">
          <span className="um-avatar" aria-hidden="true"><Icon name={icon} size={22} /></span>
          <div><h2 id="am-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="um-close" onClick={onClose} aria-label="Cerrar"><Icon name="x" size={18} /></button>
        </header>
        <div className="um-body">{children}</div>
      </div>
    </div>
  );
}

export function ModalFooter({ onCancel, busy, label = 'Guardar', icon = 'check' }) {
  return (
    <footer className="um-foot">
      <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
      <button className="btn btn-primary" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Guardando…</> : <><Icon name={icon} size={17} /> {label}</>}</button>
    </footer>
  );
}

/** Confirmación con el estilo del panel (reemplaza a window.confirm). */
export function ConfirmModal({ title, text, confirmLabel = 'Eliminar', onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  return (
    <AdminModal icon="trash" title={title} onClose={onCancel}>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
        <p className="adm-confirm-text">{text}</p>
        <footer className="um-foot">
          <button type="button" className="btn" onClick={onCancel} autoFocus>Cancelar</button>
          <button className="btn adm-danger-btn" disabled={busy}><Icon name="trash" size={16} /> {busy ? 'Eliminando…' : confirmLabel}</button>
        </footer>
      </form>
    </AdminModal>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="adm-search">
      <Icon name="search" size={17} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

/** Filtros en forma de pastillas: options [[valor, etiqueta, cantidad]]. */
export function Chips({ value, onChange, options, label }) {
  return (
    <div className="adm-chips" role="group" aria-label={label}>
      {options.map(([v, l, n]) => (
        <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>
          {l}{n !== undefined && <span>{n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }) {
  return (
    <label className="adm-switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="adm-switch-ui" aria-hidden="true" />
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function IconBtn({ icon, label, onClick, tone }) {
  return <button type="button" className={`adm-icon-btn ${tone || ''}`} onClick={onClick} aria-label={label} title={label}><Icon name={icon} size={17} /></button>;
}

export function Empty({ icon = 'package', title, text, children }) {
  return <div className="adm-empty"><span><Icon name={icon} size={28} /></span><strong>{title}</strong>{text && <p className="muted">{text}</p>}{children}</div>;
}

export const Pill = ({ tone = 'muted', children }) => <span className={`adm-pill ${tone}`}>{children}</span>;
