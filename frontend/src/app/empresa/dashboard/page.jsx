'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { api } from '@/lib/api';
import { money, STATUS_LABEL } from '@/lib/format';

const PERIODS = [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']];
const PERIOD_TEXT = { hoy: 'de hoy', semana: 'de los últimos 7 días', mes: 'del mes' };
// Colores de la marca para estados y categorías.
const STATUS_COLOR = { pendiente: '#d4a64a', pagado: '#3d5a9e', preparando: '#7a8fc4', 'en camino': '#4f9cc6', entregado: '#2f9e6e', cancelado: '#c0504d', reembolsado: '#8c8fa3' };
const CAT_COLORS = ['#111a2e', '#b08a3e', '#3d5a9e', '#e9cf96', '#4f9cc6', '#7a8fc4', '#2f9e6e', '#c0504d'];

/** Anillo con conic-gradient; data: [{ label, value, color }]. */
function Ring({ data, label, hole = true }) {
  const total = data.reduce((t, d) => t + d.value, 0);
  let acc = 0;
  const stops = data.map((d) => { const a = acc; acc += (d.value / total) * 360; return `${d.color} ${a}deg ${acc}deg`; }).join(',');
  return (
    <div className="db-ring-wrap">
      <div className={`db-ring ${hole ? 'hole' : ''}`} style={{ background: total ? `conic-gradient(${stops})` : '#eef0f4' }}
        role="img" aria-label={`${label}: ${data.map((d) => `${d.label} ${d.value}`).join(', ') || 'sin datos'}`}>
        {hole && <span><strong>{total}</strong><small>total</small></span>}
      </div>
      <ul className="db-legend">
        {data.map((d) => (
          <li key={d.label}><span className="db-sw" style={{ background: d.color }} />{d.label}<b>{d.value}</b>
            <small>{total ? Math.round((d.value / total) * 100) : 0}%</small></li>
        ))}
      </ul>
    </div>
  );
}

function Kpi({ tone = 'light', icon, label, value, note, wide }) {
  return (
    <div className={`db-kpi ${tone} ${wide ? 'wide' : ''}`}>
      <div>
        <span className="db-kpi-label">{label}</span>
        <strong className="db-kpi-value">{value}</strong>
        {note && <span className="db-kpi-note">{note}</span>}
      </div>
      <span className="db-kpi-icon" aria-hidden="true"><Icon name={icon} size={22} /></span>
    </div>
  );
}

export default function Dashboard() {
  const [periodo, setPeriodo] = useState('mes');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true); setErr('');
    api('/admin/dashboard', { query: { periodo } }).then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, [periodo]);
  useEffect(() => { load(); }, [load]);

  if (err && !d) return <div className="empty"><p className="err">{err}</p><button className="btn" onClick={load}>Reintentar</button></div>;
  if (!d) return <p className="muted">Cargando…</p>;

  const r = d.resumen;
  const pctPend = r.pedidos ? Math.round((r.pendientes / r.pedidos) * 100) : 0;
  const estados = Object.entries(d.estados_periodo).map(([e, n]) => ({ label: STATUS_LABEL[e] || e, value: n, color: STATUS_COLOR[e] || '#8c8fa3' }));
  const cats = d.por_categoria.map((c, i) => ({ label: c.nombre, value: c.productos, color: CAT_COLORS[i % CAT_COLORS.length] }));
  // Eje con 4 tramos iguales y enteros (p. ej. 0, 7, 14, 21, 28).
  const step = Math.max(1, Math.ceil(Math.max(1, ...d.riesgo_inventario.map((p) => p.stock)) / 4));
  const maxStock = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((i) => i * step);
  const tone = (p) => (p.stock === 0 ? 'out' : p.stock <= Math.max(5, p.stock_minimo) ? 'low' : 'ok');

  return (
    <div className="db">
      <div className="db-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Indicadores operativos · NovaTech</p>
        </div>
        <div className="db-actions">
          <div className="db-seg" role="group" aria-label="Período">
            {PERIODS.map(([k, l]) => <button key={k} className={periodo === k ? 'on' : ''} aria-pressed={periodo === k} onClick={() => setPeriodo(k)}>{l}</button>)}
          </div>
          <button className="btn db-refresh" onClick={load} disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} /> Actualizar</button>
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}

      <section className="db-kpis" aria-label="Indicadores">
        <Kpi wide tone="navy" icon="card" label="Ingresos" value={money(r.ingresos)} note={`Pagados ${PERIOD_TEXT[d.periodo]}`} />
        <Kpi icon="package" label="Pedidos" value={r.pedidos} note={`Recibidos ${PERIOD_TEXT[d.periodo]}`} />
        <Kpi tone="gold" icon="clock" label="Pendientes" value={r.pendientes} note={`${pctPend}% del total`} />
        <Kpi tone="green" icon="check" label="Entregados" value={r.entregados} note={`${r.pedidos ? Math.round((r.entregados / r.pedidos) * 100) : 0}% del total`} />
        <Kpi icon="tag" label="Total productos" value={r.productos} note="Catálogo activo" />
        <Kpi icon="storage" label="Stock total" value={r.stock_total.toLocaleString('es-PE')} note="Unidades" />
        <Kpi tone="soft" icon="chart" label="Valor inventario" value={money(r.valor_inventario)} note="Capital invertido" />
      </section>

      <div className="db-row two-one">
        <section className="card db-card" aria-labelledby="db-riesgo">
          <header><h2 id="db-riesgo">Riesgo de inventario</h2><p className="muted">Productos con menos stock · acción temprana recomendada</p></header>
          <div className="db-bars" role="img" aria-label={`Stock por producto: ${d.riesgo_inventario.map((p) => `${p.nombre} ${p.stock}`).join(', ')}`}>
            <div className="db-axis" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
            <div className="db-plot">
              <div className="db-grid" aria-hidden="true">{ticks.map((_, i) => <span key={i} />)}</div>
              {d.riesgo_inventario.map((p) => (
                <div key={p.id} className="db-bar-col" title={`${p.nombre}: ${p.stock} unidades (mínimo ${p.stock_minimo})`}>
                  <span className="db-bar-val">{p.stock}</span>
                  <span className={`db-bar ${tone(p)}`} style={{ height: `${Math.max((p.stock / maxStock) * 100, p.stock === 0 ? 1.5 : 3)}%` }} />
                  <span className="db-bar-label">{p.nombre}</span>
                </div>
              ))}
            </div>
          </div>
          <ul className="db-key">
            <li><span className="db-sw out" />Agotado</li><li><span className="db-sw low" />Stock bajo</li><li><span className="db-sw ok" />Normal</li>
          </ul>
        </section>

        <section className="card db-card" aria-labelledby="db-estados">
          <header><h2 id="db-estados">Estado de pedidos</h2><p className="muted">Distribución {PERIOD_TEXT[d.periodo]}</p></header>
          {estados.length ? <Ring data={estados} label="Pedidos por estado" /> : <p className="db-empty"><Icon name="package" size={28} />Sin pedidos en este período.</p>}
        </section>
      </div>

      <div className="db-row one-two">
        <section className="card db-card" aria-labelledby="db-cats">
          <header><h2 id="db-cats">Por categorías</h2><p className="muted">Distribución del catálogo</p></header>
          {cats.length ? <Ring data={cats} label="Productos por categoría" hole={false} /> : <p className="db-empty">Sin productos.</p>}
        </section>

        <section className="card db-card db-table-card" aria-labelledby="db-alerta">
          <header className="db-table-head"><h2 id="db-alerta">Alerta de stock bajo</h2><span className="muted">{d.alerta_stock.total} producto(s) con ≤ {d.alerta_stock.umbral} unidades</span></header>
          {d.alerta_stock.items.length ? (
            <div className="table-wrap"><table className="db-table">
              <thead><tr><th>Producto</th><th>Categoría</th><th>Stock</th></tr></thead>
              <tbody>{d.alerta_stock.items.map((p) => (
                <tr key={p.id}><td>{p.nombre}</td><td>{p.categoria || '—'}</td><td><span className={`db-pill ${p.stock === 0 ? 'out' : 'low'}`}>{p.stock} unid.</span></td></tr>
              ))}</tbody>
            </table></div>
          ) : <p className="db-empty"><Icon name="check" size={28} />Todo el inventario está en orden.</p>}
          <Link href="/empresa/productos/" className="link-btn db-more">Ir a inventario <Icon name="arrow-right" size={15} /></Link>
        </section>
      </div>

      <section className="card db-card db-table-card db-last" aria-labelledby="db-ultimos">
        <header className="db-table-head"><h2 id="db-ultimos">Últimos pedidos <span className="muted">Seguimiento rápido del flujo comercial</span></h2>
          <Link href="/empresa/ventas/" className="link-btn">Ver todos <Icon name="arrow-right" size={15} /></Link></header>
        {d.ultimos_pedidos.length ? (
          <div className="table-wrap"><table className="db-table">
            <thead><tr><th>Código</th><th>Cliente</th><th>Estado</th><th className="right">Total</th></tr></thead>
            <tbody>{d.ultimos_pedidos.map((s) => (
              <tr key={s.id}><td className="db-code">{s.codigo}</td><td>{s.cliente}</td>
                <td><span className="db-status" style={{ '--c': STATUS_COLOR[s.estado] || '#8c8fa3' }}>{STATUS_LABEL[s.estado] || s.estado}</span></td>
                <td className="right"><b>{money(s.total)}</b></td></tr>
            ))}</tbody>
          </table></div>
        ) : <p className="db-empty"><Icon name="package" size={28} />Aún no hay pedidos.</p>}
      </section>
    </div>
  );
}
