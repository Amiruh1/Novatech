'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { asset } from '@/lib/storeData';
import { api } from '@/lib/api';
import { useA11y } from '@/context/A11yContext';
import { A11yBar } from './A11yAssistant';
import Icon from './Icon';

const SECTIONS = [
  { title: 'Operación empresa', items: [
    { href: '/empresa/dashboard/', icon: 'chart', label: 'Dashboard' },
    { href: '/empresa/ventas/', icon: 'briefcase', label: 'Ventas' },
    { href: '/empresa/productos/', icon: 'package', label: 'Catálogo admin' },
    { href: '/empresa/catalogo/', icon: 'tag', label: 'Categorías' },
    { href: '/empresa/usuarios/', icon: 'users', label: 'Usuarios' },
    { href: '/empresa/notificaciones/', icon: 'bell', label: 'Notificaciones', badge: true },
    { href: '/empresa/auditoria/', icon: 'shield', label: 'Auditoría' },
    { href: '/empresa/nova/', icon: 'sparkle', label: 'Preguntas a Nova' },
    { href: '/configuracion/', icon: 'settings', label: 'Configuración' },
  ] },
];

// Título de la barra superior según la página.
const TITLES = {
  '/empresa/dashboard': 'Dashboard', '/empresa/ventas': 'Ventas', '/empresa/productos': 'Productos e inventario',
  '/empresa/catalogo': 'Categorías, marcas y banners', '/empresa/usuarios': 'Usuarios',
  '/empresa/notificaciones': 'Notificaciones', '/empresa/auditoria': 'Auditoría', '/configuracion': 'Configuración',
};

/** Diseño del panel de empresa: barra lateral oscura + barra superior. */
export default function AdminShell({ children }) {
  const { user, logout } = useApp();
  const a11y = useA11y();
  const router = useRouter();
  const path = (usePathname() || '/').replace(/\/$/, '') || '/';
  const [open, setOpen] = useState(false); // menú en celular
  const title = TITLES[path] || 'Panel de empresa';

  useEffect(() => { setOpen(false); }, [path]);
  // RF-38: contador de notificaciones no leídas. Se actualiza al navegar, cada minuto y cuando
  // la página de notificaciones marca alguna como leída (evento nt-notifications).
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => api('/notifications/unread-count').then((r) => alive && setUnread(r.no_leidas)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    window.addEventListener('nt-notifications', load);
    return () => { alive = false; clearInterval(t); window.removeEventListener('nt-notifications', load); };
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);

  const salir = () => { logout(); router.push('/'); };

  return (
    <div className={`admin-shell ${open ? 'menu-open' : ''}`}>
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <aside className="as-side" id="admin-menu" aria-label="Menú del panel">
        <Link href="/empresa/dashboard/" className="as-brand" aria-label="NovaTech, panel de empresa">
          <img src={asset('/brand/logo-mark.png')} alt="" width="36" height="34" />
          <span><strong>NOVA<b>TECH</b></strong><small>Commerce Suite</small></span>
        </Link>

        <nav className="as-nav">
          {SECTIONS.map((s) => (
            <div key={s.title} className="as-section">
              <span className="as-section-title">{s.title}</span>
              {s.items.map((it) => {
                const on = path === it.href.replace(/\/$/, '');
                return (
                  <Link key={it.href} href={it.href} className={`as-link ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined}>
                    <Icon name={it.icon} size={19} />
                    <span>{it.label}</span>
                    {it.badge && unread > 0 && <span className="as-badge" aria-label={`Notificaciones sin leer: ${unread}`}>{unread > 99 ? '99+' : unread}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="as-foot">
          <button className="as-logout" onClick={salir}><Icon name="logout" size={18} /> Salir</button>
        </div>
      </aside>
      {open && <div className="as-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div className="as-main">
        <header className="as-top">
          <button className="as-menu-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="admin-menu" aria-label={open ? 'Cerrar menú' : 'Abrir menú'}>
            <Icon name={open ? 'x' : 'menu'} size={20} />
          </button>
          <nav className="as-title" aria-label="Ruta"><span>Operación empresa</span><Icon name="chevron-right" size={13} /><strong aria-current="page">{title}</strong></nav>
          <div className="as-top-actions">
            <button type="button" className="as-bell" onClick={() => a11y?.setAssistantOpen(true)} aria-label="Accesibilidad: abrir el asistente (Alt + A)" title="Accesibilidad (Alt + A)"><Icon name="a11y" size={20} /></button>
            <Link href="/empresa/notificaciones/" className="as-bell" aria-label={unread ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'} title="Notificaciones">
              <Icon name="bell" size={19} />{unread > 0 && <span className="as-badge">{unread > 99 ? '99+' : unread}</span>}
            </Link>
            <Link href="/tienda/" className="btn btn-sm as-store"><Icon name="store" size={16} /> Ver tienda</Link>
            {user && (
              <span className="as-user">
                <span className="as-avatar" aria-hidden="true">{user.nombre.trim()[0]?.toUpperCase()}</span>
                <span className="as-user-copy"><strong>{user.nombre.split(' ')[0]}</strong><small>Administrador</small></span>
              </span>
            )}
          </div>
        </header>
        <A11yBar />
        <main id="contenido" tabIndex={-1} className="as-content">{children}</main>
      </div>
    </div>
  );
}
