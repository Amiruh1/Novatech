'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Guard from '@/components/Guard';
import AccountShell from '@/components/AccountShell';
import Icon from '@/components/Icon';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { dateTime, money, STATUS_LABEL } from '@/lib/format';
import { descargarComprobante } from '@/lib/receiptPdf';

// Recorrido normal de un pedido (seguimiento) y su icono.
const FLOW = [
  ['pendiente', 'clock', 'Pendiente'], ['pagado', 'card', 'Pagado'], ['preparando', 'package', 'Preparando'],
  ['en camino', 'truck', 'En camino'], ['entregado', 'check', 'Entregado'],
];
const PAGO = { tarjeta: 'Tarjeta', yape: 'Yape / Plin', transferencia: 'Transferencia', contraentrega: 'Contra entrega' };
const ENDED = ['cancelado', 'reembolsado'];
const STATUS_ICON = { pendiente: 'clock', pagado: 'card', preparando: 'package', 'en camino': 'truck', entregado: 'check', cancelado: 'x', reembolsado: 'refresh' };

function Tracking({ estado }) {
  if (ENDED.includes(estado)) {
    return (
      <div className="mp-ended">
        <Icon name={STATUS_ICON[estado]} size={18} />
        <span><b>Pedido {STATUS_LABEL[estado].toLowerCase()}</b>{estado === 'reembolsado' ? 'Te devolvimos el importe pagado.' : 'Este pedido no continuará. Si tienes dudas, contáctanos.'}</span>
      </div>
    );
  }
  const at = FLOW.findIndex(([k]) => k === estado);
  return (
    <ol className="mp-track" aria-label={`Estado: ${STATUS_LABEL[estado]}`}>
      {FLOW.map(([k, icon, label], i) => (
        <li key={k} className={i < at ? 'done' : i === at ? 'on' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="mp-dot"><Icon name={i < at ? 'check' : icon} size={16} /></span>
          <small>{label}</small>
        </li>
      ))}
    </ol>
  );
}

function Order({ v, open, onToggle }) {
  const unidades = v.items.reduce((n, i) => n + i.cantidad, 0);
  // RF-22: el comprobante se descarga una vez confirmado el pago.
  const paid = ['pagado', 'preparando', 'en camino', 'entregado', 'reembolsado'].includes(v.estado);
  const pdf = (e) => { e.stopPropagation(); if (paid) descargarComprobante(v); };
  const panel = `mp-panel-${v.id}`;
  return (
    <li className={`mp-order ${open ? 'open' : ''}`}>
      <div className="mp-order-head">
        <button type="button" className="mp-toggle" onClick={onToggle} aria-expanded={open} aria-controls={panel}>
          <strong className="mp-code">{v.codigo}</strong>
          <span className={`mp-pill st-${v.estado.replace(' ', '-')}`}><Icon name={STATUS_ICON[v.estado] || 'clock'} size={13} /> {STATUS_LABEL[v.estado]}</span>
          <span className="mp-date"><Icon name="clock" size={13} /> {dateTime(v.fecha)}</span>
          <span className="mp-spacer" />
          <span className="mp-units"><Icon name="package" size={14} /> {unidades} {unidades === 1 ? 'producto' : 'productos'}</span>
          <b className="mp-total">{money(v.total)}</b>
          <Icon name="chevron-down" size={18} className="mp-chev" />
        </button>
        <button type="button" className="mp-pdf" onClick={pdf} disabled={!paid} aria-label={paid ? `Descargar comprobante ${v.codigo}` : `Comprobante de ${v.codigo}: disponible al confirmar el pago`}
          title={paid ? 'Descargar comprobante PDF' : v.estado === 'cancelado' ? 'Pedido cancelado: sin comprobante' : 'Disponible cuando se confirme el pago'}><Icon name="file" size={16} /></button>
      </div>
      {open && (
        <div className="mp-body" id={panel}>
          <h3>Seguimiento</h3>
          <Tracking estado={v.estado} />

          <h3>Pago y envío</h3>
          <ul className="mp-chips">
            <li><Icon name="card" size={14} /> {PAGO[v.metodo_pago] || v.metodo_pago}</li>
            <li><Icon name="tag" size={14} /> Total {money(v.total)}</li>
            <li><Icon name="truck" size={14} /> Envío {v.costo_envio ? money(v.costo_envio) : 'gratis'}</li>
            <li><Icon name="percent" size={14} /> IGV {money(v.impuesto)}</li>
            {v.referencia_pago && <li><Icon name="check" size={14} /> Op. {v.referencia_pago}</li>}
            <li><Icon name="id" size={14} /> {v.tipo_comprobante === 'factura' ? 'Factura' : 'Boleta'}</li>
            {v.direccion && <li className="wide"><Icon name="pin" size={14} /> {[v.direccion.direccion_linea1, v.direccion.distrito].filter(Boolean).join(', ')}</li>}
          </ul>

          <h3>Productos</h3>
          <ul className="mp-items">
            {v.items.map((i, k) => (
              <li key={k}>
                <span className="mp-thumb">{i.imagen ? <img src={i.imagen} alt="" /> : <Icon name="package" size={22} />}</span>
                <span className="mp-item-info">
                  <b>{i.nombre_producto}</b>
                  {i.categoria && <small>{i.categoria}</small>}
                  <em>{money(i.precio_unitario)} × {i.cantidad}</em>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function MisCompras() {
  const { user } = useApp();
  const [ventas, setVentas] = useState(null);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/sales/mine').then((r) => { setVentas(r.ventas); setOpen(r.ventas[0]?.id ?? null); }).catch((e) => setErr(e.message));
  }, []);

  const valid = (ventas || []).filter((v) => !ENDED.includes(v.estado));
  const stats = [
    { label: 'Total pedidos', value: ventas?.length ?? 0, icon: 'package', tone: 'navy' },
    { label: 'Total gastado', value: money(valid.reduce((t, v) => t + v.total, 0)), icon: 'card', tone: 'gold' },
    { label: 'En curso', value: valid.filter((v) => v.estado !== 'entregado').length, icon: 'clock', tone: 'blue' },
    { label: 'Entregados', value: valid.filter((v) => v.estado === 'entregado').length, icon: 'check', tone: 'green' },
  ];
  const first = (user?.nombre || '').trim().split(/\s+/).slice(0, 2).join(' ');

  return (
    <AccountShell hideHead>
      <header className="mp-hero">
        <span className="mp-avatar" aria-hidden="true">{(user?.nombre || '?').trim().charAt(0).toUpperCase()}</span>
        <div><h1>Hola, {first || 'cliente'}</h1><p>Aquí tienes un resumen de tu actividad en NovaTech.</p></div>
      </header>

      <ul className="mp-stats">
        {stats.map((s) => (
          <li key={s.label} className={`tone-${s.tone}`}>
            <div><small>{s.label}</small><strong>{ventas === null ? '—' : s.value}</strong></div>
            <span><Icon name={s.icon} size={20} /></span>
          </li>
        ))}
      </ul>

      <div className="mp-head">
        <h2>Historial de pedidos</h2>
        {ventas && <p>{ventas.length} {ventas.length === 1 ? 'pedido' : 'pedidos'} en total</p>}
      </div>
      {err && <p className="err">{err}</p>}
      {ventas === null && !err && <p className="muted">Cargando…</p>}
      {ventas?.length === 0 && (
        <div className="acc-empty">
          <span><Icon name="package" size={30} /></span>
          <strong>Todavía no tienes pedidos</strong>
          <p>Cuando compres, aquí verás el estado de cada pedido.</p>
          <Link href="/tienda/" className="btn acc-save">Ir a la tienda</Link>
        </div>
      )}
      <ul className="mp-orders">
        {ventas?.map((v) => <Order key={v.id} v={v} open={open === v.id} onToggle={() => setOpen(open === v.id ? null : v.id)} />)}
      </ul>
    </AccountShell>
  );
}
export default function Page() { return <Guard><Suspense><MisCompras /></Suspense></Guard>; }
