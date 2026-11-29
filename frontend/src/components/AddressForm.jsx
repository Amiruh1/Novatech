'use client';
import { useState } from 'react';
import { AdminModal } from './admin';
import Icon from './Icon';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';

/** Campo del formulario de dirección: etiqueta enlazada, icono y error debajo. */
function AF({ id, label, req, icon, error, hint, span, children }) {
  return (
    <div className={`adf-field ${span ? 'span' : ''} ${error ? 'bad' : ''}`}>
      <label htmlFor={id}>{label}{req ? <i aria-hidden="true"> *</i> : <em> (opcional)</em>}</label>
      <div className="adf-box"><Icon name={icon} size={17} />{children}</div>
      {error ? <small className="adf-err" id={`${id}-err`} role="alert">{error}</small> : hint && <small className="adf-hint">{hint}</small>}
    </div>
  );
}

// Alias, distrito, provincia y departamento: solo letras (con tildes), espacios, guion y apóstrofo; máx. 120.
export const onlyWords = (v) => v.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'-]/g, '').replace(/\s{2,}/g, ' ').slice(0, 120);
export const phone9 = (v) => v.replace(/\D/g, '').slice(0, 9);
const cp5 = (v) => v.replace(/\D/g, '').slice(0, 5);

const REQUIRED = {
  alias: [2, 'Ponle un nombre, por ejemplo Casa.'],
  destinatario: [3, 'Indica quién recibe el pedido.'],
  direccion_linea1: [5, 'Escribe la dirección con número.'],
  distrito: [2, 'Obligatorio'],
  provincia: [2, 'Obligatorio'],
};

// defaults: valores iniciales para una dirección nueva (p. ej. el nombre y teléfono escritos en el checkout).
export default function AddressForm({ initial, defaults, onClose, onSaved }) {
  const { user } = useApp();
  const [f, setF] = useState(() => initial || {
    alias: '', destinatario: defaults?.destinatario || user?.nombre || '',
    telefono_contacto: phone9(defaults?.telefono_contacto || user?.telefono || ''), pais: 'PE', predeterminada: !!defaults?.predeterminada,
  });
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const errors = Object.fromEntries(Object.entries(REQUIRED).map(([k, [min, msg]]) => [k, String(f[k] || '').trim().length < min ? msg : '']));
  const tel = String(f.telefono_contacto || '');
  // Direcciones antiguas pueden traer números en estos campos: se avisa antes de guardar.
  for (const k of ['alias', 'distrito', 'provincia', 'departamento']) {
    const val = String(f[k] || '');
    if (!errors[k] && val && onlyWords(val) !== val) errors[k] = 'Solo se permiten letras.';
  }
  // HU-008 CA-1: código postal obligatorio (Perú: 5 dígitos, p. ej. 15074).
  const cp = String(f.codigo_postal || '');
  errors.codigo_postal = !cp ? 'Obligatorio' : !/^\d{5}$/.test(cp) ? 'Debe tener 5 dígitos.' : '';
  errors.telefono_contacto = tel && !/^\d{9}$/.test(tel) ? `Debe tener 9 dígitos (faltan ${9 - tel.length}).` : '';
  const show = (k) => (touched ? errors[k] : '');

  const input = (k, props = {}) => ({
    id: `addr-${k}`, value: f[k] || '', 'aria-invalid': !!show(k) || undefined, 'aria-describedby': show(k) ? `addr-${k}-err` : undefined,
    onChange: (e) => setF((s) => ({ ...s, [k]: props.clean ? props.clean(e.target.value) : e.target.value })),
    ...Object.fromEntries(Object.entries(props).filter(([p]) => p !== 'clean')),
  });

  const submit = async (e) => {
    e.preventDefault(); setTouched(true); setErr('');
    if (Object.values(errors).some(Boolean)) {
      const first = Object.keys(errors).find((k) => errors[k]);
      document.getElementById(`addr-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
      const r = initial ? await api(`/addresses/${initial.id}`, { method: 'PUT', body }) : await api('/addresses', { method: 'POST', body });
      onSaved(r.direccion);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  };

  return (
    <AdminModal icon="pin" title={initial ? 'Editar dirección' : 'Nueva dirección'} subtitle="Datos de entrega para tus pedidos" onClose={onClose} className="addr-modal">
      <form onSubmit={submit} noValidate>
        <div className="adf-grid">
          <AF id="addr-alias" label="Alias" req icon="tag" error={show('alias')}>
            <input {...input('alias', { placeholder: 'Ej. Casa, Trabajo', maxLength: 120, clean: onlyWords })} />
          </AF>
          <AF id="addr-destinatario" label="Destinatario" req icon="user" error={show('destinatario')}>
            <input {...input('destinatario', { placeholder: 'Nombre de quien recibe', maxLength: 120, autoComplete: 'name' })} />
          </AF>
          <AF id="addr-direccion_linea1" label="Dirección detallada" req icon="pin" error={show('direccion_linea1')} span>
            <input {...input('direccion_linea1', { placeholder: 'Av. / Jr. / Calle + número, dpto.', maxLength: 220, autoComplete: 'street-address' })} />
          </AF>
          <AF id="addr-distrito" label="Distrito" req icon="store" error={show('distrito')}>
            <input {...input('distrito', { placeholder: 'Ej. Miraflores', maxLength: 120, autoComplete: 'address-level3', clean: onlyWords })} />
          </AF>
          <AF id="addr-provincia" label="Provincia" req icon="grid" error={show('provincia')}>
            <input {...input('provincia', { placeholder: 'Ej. Lima', maxLength: 120, autoComplete: 'address-level2', clean: onlyWords })} />
          </AF>
          <AF id="addr-departamento" label="Departamento" icon="layers" error={show('departamento')}>
            <input {...input('departamento', { placeholder: 'Ej. Lima', maxLength: 120, autoComplete: 'address-level1', clean: onlyWords })} />
          </AF>
          <AF id="addr-codigo_postal" label="Código postal" req icon="mail" error={show('codigo_postal')} hint="5 dígitos, p. ej. 15074">
            <input {...input('codigo_postal', { placeholder: 'Ej. 15074', inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 5, clean: cp5 })} />
          </AF>
          <AF id="addr-telefono_contacto" label="Teléfono de contacto" icon="phone" error={show('telefono_contacto')}>
            <input {...input('telefono_contacto', { placeholder: 'Ej. 987654321', inputMode: 'numeric', autoComplete: 'tel', maxLength: 9, clean: phone9 })} />
          </AF>
          <AF id="addr-referencia" label="Referencias" icon="sparkle" span>
            <input {...input('referencia', { placeholder: 'Cerca de…, color de puerta…', maxLength: 220 })} />
          </AF>
        </div>

        <label className="adf-default">
          <input type="checkbox" checked={!!f.predeterminada} onChange={(e) => setF((s) => ({ ...s, predeterminada: e.target.checked }))} />
          <span><b>Usar como dirección principal</b><small>Se elegirá primero al finalizar una compra.</small></span>
        </label>

        {err && <p className="err" role="alert">{err}</p>}
        <footer className="adf-foot">
          <button type="button" className="btn adf-cancel" onClick={onClose}><Icon name="x" size={16} /> Cancelar</button>
          <button className="btn adf-save" disabled={busy}>
            {busy ? <><span className="spinner" aria-hidden="true" /> Guardando…</> : <><Icon name="check" size={17} /> Guardar dirección</>}
          </button>
        </footer>
      </form>
    </AdminModal>
  );
}
