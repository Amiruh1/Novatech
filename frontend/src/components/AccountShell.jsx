'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import Icon from './Icon';

const ITEMS = [
  { key: 'perfil', href: '/configuracion/', icon: 'user', label: 'Mi perfil' },
  { key: 'seguridad', href: '/configuracion/?s=seguridad', icon: 'lock', label: 'Seguridad' },
  { key: 'pedidos', href: '/mis-compras/', icon: 'package', label: 'Mis pedidos' },
  { key: 'direcciones', href: '/configuracion/?s=direcciones', icon: 'pin', label: 'Mis direcciones' },
  { key: 'favoritos', href: '/favoritos/', icon: 'heart', label: 'Mis favoritos' },
  { key: 'comparar', href: '/comparar/', icon: 'layers', label: 'Comparador' },
  { key: 'apariencia', href: '/configuracion/?s=apariencia', icon: 'sparkle', label: 'Apariencia' },
];

/** Sección activa según la ruta (y ?s= en /configuracion). */
export function useAccountSection() {
  const path = usePathname() || '';
  const s = useSearchParams().get('s');
  if (path.startsWith('/mis-compras')) return 'pedidos';
  if (path.startsWith('/favoritos')) return 'favoritos';
  return ['seguridad', 'direcciones', 'apariencia'].includes(s) ? s : 'perfil';
}

/** Marco de "Mi cuenta": menú lateral + tarjeta con título, subtítulo y contenido. */
// hideHead: la página pone su propia cabecera (p. ej. el saludo de "Mis pedidos").
export default function AccountShell({ title, subtitle, actions, children, hideHead }) {
  const { user } = useApp();
  const active = useAccountSection();
  // (El administrador tiene su propia página de configuración dentro del panel: ver app/configuracion.)
  const head = (
    <header className="acc-head">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {actions}
    </header>
  );

  return (
    <div className="acc">
      <aside className="card acc-side" aria-label="Mi cuenta">
        <div className="acc-who">
          <span className="acc-avatar" aria-hidden="true">{(user?.nombre || '?').trim().charAt(0).toUpperCase()}</span>
          <div><strong>Mi cuenta</strong><small title={user?.email}>{user?.email}</small></div>
        </div>
        <nav>
          {ITEMS.map((i) => (
            <Link key={i.key} href={i.href} className={active === i.key ? 'on' : ''} aria-current={active === i.key ? 'page' : undefined}>
              <Icon name={i.icon} size={18} /> {i.label}
            </Link>
          ))}
        </nav>
      </aside>
      <section className={`card acc-main ${hideHead ? 'bare' : ''}`}>{!hideHead && head}{children}</section>
    </div>
  );
}
