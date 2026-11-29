'use client';
// RF-47 / HU-017 / HU-019: trazabilidad de las acciones críticas del administrador.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { PageHead, Empty, Pill, SearchBox } from '@/components/admin';
import Icon from '@/components/Icon';

const ACCIONES = {
  LOGIN_EMPRESA: ['Ingreso al panel', 'muted', 'shield'],
  CAMBIO_ESTADO_PEDIDO: ['Estado de pedido', 'info', 'truck'],
  PAGO_CONFIRMADO: ['Pago confirmado', 'ok', 'card'],
  AJUSTE_STOCK: ['Ajuste de stock', 'gold', 'package'],
  PRODUCTO_CREADO: ['Producto creado', 'ok', 'plus'],
  PRODUCTO_EDITADO: ['Producto editado', 'info', 'edit'],
  PRODUCTO_ELIMINADO: ['Producto eliminado', 'bad', 'trash'],
  CATALOGO_CREADO: ['Catálogo: alta', 'ok', 'tag'],
  CATALOGO_EDITADO: ['Catálogo: edición', 'info', 'tag'],
  CATALOGO_ELIMINADO: ['Catálogo: baja', 'bad', 'tag'],
  USUARIO_CREADO: ['Usuario creado', 'ok', 'users'],
  USUARIO_EDITADO: ['Usuario editado', 'info', 'users'],
  USUARIO_BLOQUEADO: ['Usuario bloqueado', 'bad', 'lock'],
  USUARIO_ACTIVADO: ['Usuario activado', 'ok', 'check'],
  USUARIO_ELIMINADO: ['Usuario eliminado', 'bad', 'trash'],
};
const meta = (a) => ACCIONES[a] || [a, 'muted', 'file'];
const pad = (n) => String(n).padStart(2, '0');
const fecha = (iso) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const hora = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const show = (o) => (o ? Object.entries(o).map(([k, v]) => `${k}: ${v ?? '—'}`).join(' · ') : '');

export default function Auditoria() {
  const { notify } = useApp();
  const [rows, setRows] = useState(null);
  const [accion, setAccion] = useState('');
  const [q, setQ] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const load = useCallback(() => api('/admin/audit', { query: { accion, desde, hasta } })
    .then((r) => setRows(r.registros)).catch((e) => notify(e.message, 'error')), [accion, desde, hasta, notify]);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows || []).filter((r) => !t || [r.descripcion, r.usuario_nombre, r.usuario_email, r.entidad_id].some((x) => String(x || '').toLowerCase().includes(t)));
  }, [rows, q]);

  const exportCsv = () => {
    const cell = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = list.map((r) => [r.id, fecha(r.createdAt), hora(r.createdAt), r.usuario_nombre, r.usuario_email, meta(r.accion)[0], r.descripcion, show(r.antes), show(r.despues)].map(cell).join(';'));
    const blob = new Blob(['﻿' + ['ID;Fecha;Hora;Administrador;Correo;Acción;Detalle;Antes;Después', ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `auditoria-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <PageHead title="Auditoría" subtitle="Registro de acciones críticas del equipo: quién, cuándo y qué cambió.">
        <button className="btn" onClick={exportCsv} disabled={!list.length}><Icon name="file" size={16} /> Exportar CSV</button>
        <button className="btn" onClick={load}><Icon name="refresh" size={16} /> Actualizar</button>
      </PageHead>

      <div className="adm-toolbar au-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Buscar por administrador, detalle o ID" />
        <label className="au-field"><span>Acción</span>
          <select className="input" value={accion} onChange={(e) => setAccion(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(ACCIONES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="au-field"><span>Desde</span><input className="input" type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="au-field"><span>Hasta</span><input className="input" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>

      <div className="card adm-card">
        {rows === null ? <p className="muted" style={{ padding: 20 }}>Cargando…</p> : !list.length ? (
          <Empty icon="shield" title="Sin registros" text="Las acciones del equipo (cambios de estado, ajustes de stock, usuarios y catálogo) aparecerán aquí." />
        ) : (
          <div className="table-wrap"><table className="db-table au-table">
            <thead><tr><th>Fecha y hora</th><th>Administrador</th><th>Acción</th><th>Detalle</th><th>ID</th></tr></thead>
            <tbody>{list.map((r) => {
              const [label, tone, icon] = meta(r.accion);
              return (
                <tr key={r.id}>
                  <td className="au-when"><b>{fecha(r.createdAt)}</b><small>{hora(r.createdAt)}</small></td>
                  <td><span className="au-who"><b>{r.usuario_nombre || '—'}</b><small>{r.usuario_email}</small></span></td>
                  <td><Pill tone={tone}><Icon name={icon} size={12} /> {label}</Pill></td>
                  <td className="au-desc">{r.descripcion}{(r.antes || r.despues) && <small>{r.antes && <>Antes: {show(r.antes)}</>}{r.antes && r.despues && ' → '}{r.despues && <>Después: {show(r.despues)}</>}</small>}</td>
                  <td><code className="adm-code" title={r.id}>{String(r.id).slice(-8)}</code></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
