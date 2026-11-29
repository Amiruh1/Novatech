'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { Chips, Empty, PageHead } from '@/components/admin';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { dateTime } from '@/lib/format';

const TIPOS = { ventas: { label: 'Ventas', icon: 'briefcase', href: '/empresa/ventas/', cta: 'Ver ventas' }, stock: { label: 'Stock', icon: 'storage', href: '/empresa/productos/', cta: 'Ver inventario' }, sistema: { label: 'Sistema', icon: 'settings' } };

// "hace 5 min", "hace 3 h", "hace 2 días" (y fecha completa al pasar el ratón).
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}
// Encabezado de grupo por día.
function dayLabel(iso) {
  const d = new Date(iso); const today = new Date();
  const diff = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  return d.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
}

export default function Notificaciones() {
  const { notify } = useApp();
  const [list, setList] = useState(null);
  const [filtro, setFiltro] = useState('todas');
  const load = useCallback(() => api('/notifications').then((r) => setList(r.notificaciones)).catch((e) => notify(e.message, 'error')), [notify]);
  useEffect(() => { load(); }, [load]);

  const all = list || [];
  const unread = all.filter((n) => !n.leido).length;
  const count = (k) => (k === 'todas' ? all.length : k === 'no-leidas' ? unread : all.filter((n) => n.tipo === k).length);
  const shown = all.filter((n) => filtro === 'todas' || (filtro === 'no-leidas' ? !n.leido : n.tipo === filtro));
  const groups = shown.reduce((acc, n) => { const k = dayLabel(n.createdAt); (acc[k] ||= []).push(n); return acc; }, {});

  const markRead = async (n) => { try { await api(`/notifications/${n.id}/read`, { method: 'PUT' }); load(); window.dispatchEvent(new Event('nt-notifications')); } catch (e) { notify(e.message, 'error'); } };
  const markAll = async () => { try { await api('/notifications/read-all', { method: 'PUT' }); notify('Todas marcadas como leídas.'); load(); window.dispatchEvent(new Event('nt-notifications')); } catch (e) { notify(e.message, 'error'); } };

  return (
    <>
      <PageHead title="Notificaciones" subtitle={unread ? `Tienes ${unread} sin leer` : 'Estás al día'}>
        <button className="btn" onClick={markAll} disabled={!unread}><Icon name="check-all" size={17} /> Marcar todas como leídas</button>
      </PageHead>
      <div className="adm-toolbar">
        <Chips label="Filtrar notificaciones" value={filtro} onChange={setFiltro}
          options={[['todas', 'Todas', count('todas')], ['no-leidas', 'No leídas', unread], ['ventas', 'Ventas', count('ventas')], ['stock', 'Stock', count('stock')], ['sistema', 'Sistema', count('sistema')]]} />
      </div>
      {list === null ? <p className="muted">Cargando…</p> : shown.length === 0 ? (
        <section className="card adm-card"><Empty icon="bell" title={filtro === 'no-leidas' ? 'No tienes notificaciones sin leer' : 'Sin notificaciones'} text="Aquí verás avisos de ventas, stock bajo y del sistema." /></section>
      ) : Object.entries(groups).map(([day, items]) => (
        <section key={day} className="nt-group" aria-label={day}>
          <h2 className="nt-day">{day}</h2>
          <ul className="nt-list">
            {items.map((n) => {
              const t = TIPOS[n.tipo] || TIPOS.sistema;
              return (
                <li key={n.id} className={`nt-item ${n.tipo} ${n.leido ? 'read' : ''}`}>
                  <span className="nt-icon" aria-hidden="true"><Icon name={t.icon} size={20} /></span>
                  <div className="nt-copy">
                    <div className="nt-title">{!n.leido && <span className="nt-dot" aria-label="Sin leer" />}<strong>{n.titulo}</strong><span className="nt-tag">{t.label}</span></div>
                    {n.descripcion && <p>{n.descripcion}</p>}
                    <time dateTime={n.createdAt} title={dateTime(n.createdAt)}>{ago(n.createdAt)}</time>
                  </div>
                  <div className="nt-actions">
                    {t.href && <Link href={t.href} className="btn btn-sm">{t.cta}</Link>}
                    {!n.leido && <button className="btn btn-sm" onClick={() => markRead(n)}><Icon name="check" size={15} /> Leída</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
