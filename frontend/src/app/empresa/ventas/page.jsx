'use client';
import { Fragment, useEffect, useMemo, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { money, STATUS_LABEL, NEXT_STATES } from '@/lib/format';
import { descargarComprobante } from '@/lib/receiptPdf';
import { PageHead, ConfirmModal, Empty } from '@/components/admin';
import Icon from '@/components/Icon';

// Color e icono de cada estado (paleta de la tienda: azul noche, dorado y azul).
const TONE = { pendiente: 'gold', pagado: 'info', preparando: 'info', 'en camino': 'navy', entregado: 'ok', cancelado: 'bad', reembolsado: 'muted' };
const STATE_ICON = { pendiente: 'clock', pagado: 'check', preparando: 'package', 'en camino': 'truck', entregado: 'check-all', cancelado: 'x', reembolsado: 'refresh' };
const ANULADOS = ['cancelado', 'reembolsado'];
const PERIODS = [['hoy', 'Hoy'], ['7d', '7 días'], ['mes', 'Mes'], ['todo', 'Todo']];

const pad = (n) => String(n).padStart(2, '0');
const shortDate = (iso) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function inPeriod(iso, period, desde, hasta) {
  const d = new Date(iso);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'hoy') return d >= start;
  if (period === '7d') return d >= new Date(start.getTime() - 6 * 864e5);
  if (period === 'mes') return d >= new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === 'rango') {
    if (desde && d < new Date(`${desde}T00:00:00`)) return false;
    if (hasta && d > new Date(`${hasta}T23:59:59`)) return false;
  }
  return true;
}

function Kpi({ tone = 'light', icon, label, value }) {
  return (
    <div className={`db-kpi vt-kpi ${tone}`}>
      <span className="db-kpi-label">{label}</span>
      <strong className="db-kpi-value">{value}</strong>
      <span className="db-kpi-icon" aria-hidden="true"><Icon name={icon} size={21} /></span>
    </div>
  );
}

function csvCell(v) { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function exportCsv(rows) {
  const head = ['Pedido', 'Cliente', 'Email', 'Fecha', 'Estado', 'Método de pago', 'Productos', 'Total'];
  const lines = rows.map((v) => [v.codigo, v.nombre_usuario, v.email_usuario, shortDate(v.fecha), STATUS_LABEL[v.estado], v.metodo_pago,
    v.items.map((i) => `${i.cantidad} x ${i.nombre_producto}`).join(' | '), Number(v.total).toFixed(2)].map(csvCell).join(';'));
  // BOM para que Excel abra bien las tildes.
  const blob = new Blob(['﻿' + [head.join(';'), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `ventas-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Ventas() {
  const { notify } = useApp();
  const [ventas, setVentas] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cliente, setCliente] = useState('');
  const [producto, setProducto] = useState('');
  const [estado, setEstado] = useState('');
  const [period, setPeriod] = useState('todo');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [open, setOpen] = useState(null);
  const [sel, setSel] = useState(() => new Set());
  const [pending, setPending] = useState(null); // { venta, next } que requiere confirmación

  const load = useCallback(() => {
    setLoading(true);
    return api('/admin/sales').then((r) => setVentas(r.ventas)).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const clientes = useMemo(() => [...new Set((ventas || []).map((v) => v.nombre_usuario).filter(Boolean))].sort(), [ventas]);
  const productos = useMemo(() => [...new Set((ventas || []).flatMap((v) => v.items.map((i) => i.nombre_producto)))].sort(), [ventas]);

  const rows = useMemo(() => (ventas || []).filter((v) => {
    if (estado && v.estado !== estado) return false;
    if (!inPeriod(v.fecha, period, desde, hasta)) return false;
    if (cliente) { const q = norm(cliente); if (![v.nombre_usuario, v.email_usuario, v.codigo].some((x) => norm(x).includes(q))) return false; }
    if (producto) { const q = norm(producto); if (!v.items.some((i) => norm(i.nombre_producto).includes(q) || norm(i.sku).includes(q) || norm(i.producto_id).includes(q))) return false; }
    return true;
  }), [ventas, estado, period, desde, hasta, cliente, producto]);

  const stats = useMemo(() => {
    const validas = rows.filter((v) => !ANULADOS.includes(v.estado));
    const total = validas.reduce((n, v) => n + Number(v.total || 0), 0);
    return {
      pedidos: rows.length, total, ticket: validas.length ? total / validas.length : 0,
      pendientes: rows.filter((v) => v.estado === 'pendiente').length, entregados: rows.filter((v) => v.estado === 'entregado').length,
    };
  }, [rows]);

  const filtered = cliente || producto || estado || period !== 'todo';
  const clear = () => { setCliente(''); setProducto(''); setEstado(''); setPeriod('todo'); setDesde(''); setHasta(''); };

  const apply = async (v, next) => {
    try {
      await api(`/sales/${v.id}/status`, { method: 'PUT', body: { estado: next } });
      notify(`${v.codigo}: ${STATUS_LABEL[next]}. Se avisó al cliente por correo.`);
      await load();
    } catch (e) { notify(e.message, 'error'); }
  };
  const change = (v, next) => (ANULADOS.includes(next) ? setPending({ venta: v, next }) : apply(v, next));

  const allOn = rows.length > 0 && rows.every((v) => sel.has(v.id));
  const toggleAll = () => setSel(allOn ? new Set() : new Set(rows.map((v) => v.id)));
  const toggleOne = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const exportRows = () => {
    const chosen = rows.filter((v) => sel.has(v.id));
    const list = chosen.length ? chosen : rows;
    if (!list.length) return notify('No hay pedidos para exportar.', 'error');
    exportCsv(list);
    notify(`${list.length} pedido(s) exportado(s).`);
  };

  return (
    <div className="vt-page">
      <PageHead title="Gestión de ventas" subtitle="Monitorea pedidos y actualiza su estado en tiempo real.">
        <button className="btn vt-head-btn" onClick={exportRows}><Icon name="file" size={16} /> Exportar CSV{sel.size > 0 && ` (${sel.size})`}</button>
        <button className="btn vt-head-btn" onClick={load} disabled={loading}><Icon name="refresh" size={16} /> {loading ? 'Actualizando…' : 'Actualizar'}</button>
      </PageHead>

      <section className="vt-kpis" aria-label="Indicadores de los pedidos visibles">
        <Kpi icon="package" label="Pedidos visibles" value={stats.pedidos} />
        <Kpi tone="navy" icon="card" label="Facturación visible" value={money(stats.total)} />
        <Kpi tone="soft" icon="chart" label="Ticket promedio" value={money(stats.ticket)} />
        <Kpi tone="gold" icon="clock" label="Pendientes" value={stats.pendientes} />
        <Kpi tone="green" icon="check-all" label="Entregados" value={stats.entregados} />
      </section>

      <section className="card vt-card">
        <header className="vt-card-head">
          <div><h2>Pedidos registrados</h2><p className="muted">Expande cada fila para revisar el detalle del carrito.</p></div>
          <button type="button" className="vt-clear" onClick={clear} disabled={!filtered}><Icon name="sliders" size={16} /> Limpiar</button>
        </header>

        <div className="vt-filters">
          <label className="vt-field"><span>Buscar cliente</span>
            <div className="vt-input"><Icon name="user" size={16} />
              <input list="vt-clientes" value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nombre, correo o código" />
            </div>
            <datalist id="vt-clientes">{clientes.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="vt-field"><span>Buscar producto</span>
            <div className="vt-input"><Icon name="package" size={16} />
              <input list="vt-productos" value={producto} onChange={(e) => setProducto(e.target.value)} placeholder="Producto o código" />
            </div>
            <datalist id="vt-productos">{productos.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
          <label className="vt-field"><span>Estado de pedido</span>
            <div className="vt-input"><Icon name="layers" size={16} />
              <select value={estado} onChange={(e) => setEstado(e.target.value)}>
                <option value="">Todos los estados</option>
                {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          </label>
        </div>

        <div className="vt-periods" role="group" aria-label="Periodo">
          {PERIODS.map(([k, l]) => <button key={k} type="button" className={period === k ? 'on' : ''} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}
          <div className={`vt-range ${period === 'rango' ? 'on' : ''}`}>
            <Icon name="clock" size={14} />
            <input type="date" value={desde} max={hasta || undefined} aria-label="Desde" onChange={(e) => { setDesde(e.target.value); setPeriod('rango'); }} />
            <span>—</span>
            <input type="date" value={hasta} min={desde || undefined} aria-label="Hasta" onChange={(e) => { setHasta(e.target.value); setPeriod('rango'); }} />
          </div>
        </div>

        {ventas === null ? <p className="muted vt-loading">Cargando pedidos…</p> : rows.length === 0 ? (
          <Empty icon="package" title={ventas.length ? 'Sin resultados' : 'Aún no hay ventas'} text={ventas.length ? 'Ningún pedido coincide con los filtros.' : 'Los pedidos aparecerán aquí.'}>
            {filtered && <button className="btn btn-sm" onClick={clear}>Limpiar filtros</button>}
          </Empty>
        ) : (
          <div className="vt-table-wrap">
            <table className="vt-table">
              <thead><tr>
                <th className="vt-check"><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Seleccionar todos" /></th>
                <th className="vt-exp" aria-label="Detalle" />
                <th>Pedido</th><th>Cliente</th><th>Fecha</th><th>Estado</th><th>Total</th><th aria-label="Ver" />
              </tr></thead>
              <tbody>{rows.map((v) => {
                const isOpen = open === v.id;
                const tone = TONE[v.estado] || 'muted';
                return (
                  <Fragment key={v.id}>
                    <tr className={`${isOpen ? 'open' : ''} ${sel.has(v.id) ? 'sel' : ''}`}>
                      <td className="vt-check"><input type="checkbox" checked={sel.has(v.id)} onChange={() => toggleOne(v.id)} aria-label={`Seleccionar ${v.codigo}`} /></td>
                      <td className="vt-exp">
                        <button type="button" className="vt-chev" onClick={() => setOpen(isOpen ? null : v.id)} aria-expanded={isOpen} aria-label={`Detalle de ${v.codigo}`}>
                          <Icon name="chevron-right" size={18} />
                        </button>
                      </td>
                      <td><strong className="vt-no">{v.codigo}</strong></td>
                      <td><span className="vt-client"><span className="vt-client-ico"><Icon name="user" size={15} /></span>
                        <span><b>{v.nombre_usuario}</b><small>{v.email_usuario}</small></span></span></td>
                      <td className="vt-date">{shortDate(v.fecha)}</td>
                      <td>
                        <label className={`vt-status ${tone}`}>
                          <Icon name={STATE_ICON[v.estado] || 'clock'} size={15} />
                          <select value={v.estado} disabled={!NEXT_STATES[v.estado]?.length} onChange={(e) => change(v, e.target.value)} aria-label={`Estado de ${v.codigo}`}>
                            <option value={v.estado}>{STATUS_LABEL[v.estado]}</option>
                            {(NEXT_STATES[v.estado] || []).map((n) => <option key={n} value={n}>→ {STATUS_LABEL[n]}</option>)}
                          </select>
                          {NEXT_STATES[v.estado]?.length > 0 && <Icon name="chevron-down" size={15} />}
                        </label>
                      </td>
                      <td><strong className={`vt-total ${ANULADOS.includes(v.estado) ? 'void' : ''}`}>{money(v.total)}</strong></td>
                      <td className="vt-eye"><button type="button" className="adm-icon-btn" onClick={() => setOpen(isOpen ? null : v.id)} aria-label={`Ver ${v.codigo}`} title="Ver detalle"><Icon name="eye" size={16} /></button></td>
                    </tr>
                    {isOpen && (
                      <tr className="vt-detail"><td colSpan={8}>
                        <div className="vt-detail-grid">
                          <div className="vt-items">
                            <h3>Productos ({v.items.reduce((n, i) => n + i.cantidad, 0)})</h3>
                            <ul>{v.items.map((i, k) => (
                              <li key={k}>
                                <span className="vt-qty">{i.cantidad}×</span>
                                <span className="vt-item-name">{i.nombre_producto}{i.categoria && <small>{i.categoria}</small>}</span>
                                <span className="vt-item-unit">{money(i.precio_unitario ?? i.subtotal / i.cantidad)}</span>
                                <strong>{money(i.subtotal)}</strong>
                              </li>))}
                            </ul>
                            <div className="vt-sums">
                              {v.subtotal != null && <span>Subtotal <b>{money(v.subtotal)}</b></span>}
                              {v.costo_envio != null && <span>Envío <b>{Number(v.costo_envio) ? money(v.costo_envio) : 'Gratis'}</b></span>}
                              <span className="big">Total <b>{money(v.total)}</b></span>
                            </div>
                          </div>
                          <div className="vt-info">
                            <div><span><Icon name="card" size={15} /> Pago</span><p className="cap">{v.metodo_pago}
                              {v.pago_detalle?.ultimos4 && <small>{v.pago_detalle.marca} **** {v.pago_detalle.ultimos4} · {v.pago_detalle.titular}</small>}
                              {v.pago_detalle?.telefono && <small>Tel. {v.pago_detalle.telefono}</small>}
                              {v.pago_detalle?.banco && <small>Banco: {v.pago_detalle.banco}</small>}
                              {v.referencia_pago && <small>Op. {v.referencia_pago}</small>}</p></div>
                            <div><span><Icon name="truck" size={15} /> Envío</span><p>{v.direccion ? `${v.direccion.direccion_linea1}, ${v.direccion.distrito}` : 'Envío a domicilio'}{v.direccion?.referencia && <small>{v.direccion.referencia}</small>}</p></div>
                            <div><span><Icon name="file" size={15} /> Comprobante</span><p className="cap">{v.tipo_comprobante}{v.razon_social && <small>{v.razon_social} · {v.documento_fiscal}</small>}</p></div>
                            {v.observaciones && <div><span><Icon name="edit" size={15} /> Observaciones</span><p>{v.observaciones}</p></div>}
                            <button className="btn vt-pdf" onClick={() => descargarComprobante(v).catch((e) => notify(e.message, 'error'))}><Icon name="file" size={16} /> Descargar comprobante PDF</button>
                          </div>
                        </div>
                      </td></tr>
                    )}
                  </Fragment>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>

      {pending && (
        <ConfirmModal
          title={`¿Marcar ${pending.venta.codigo} como ${STATUS_LABEL[pending.next].toLowerCase()}?`}
          text="Se devolverá el stock de los productos y se avisará al cliente por correo."
          confirmLabel={`Sí, ${STATUS_LABEL[pending.next].toLowerCase()}`}
          onCancel={() => setPending(null)}
          onConfirm={async () => { await apply(pending.venta, pending.next); setPending(null); }}
        />
      )}
    </div>
  );
}
