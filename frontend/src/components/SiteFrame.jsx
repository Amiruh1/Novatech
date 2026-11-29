'use client';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import Navbar from './Navbar';
import AdminShell from './AdminShell';
import CompareBar from './CompareBar';
import { A11yBar } from './A11yAssistant';

/**
 * Elige el marco de la página: el panel de empresa (barra lateral) para /empresa/* y la
 * configuración de un admin; la cabecera de la tienda para todo lo demás.
 */
export default function SiteFrame({ children }) {
  const { user } = useApp();
  const path = usePathname() || '/';
  const admin = path.startsWith('/empresa') || (path.startsWith('/configuracion') && user?.rol === 'admin');
  if (admin) return <AdminShell>{children}</AdminShell>;
  return (
    <>
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <Navbar />
      <A11yBar />
      <main id="contenido" tabIndex={-1} className="container page">{children}</main>
      <CompareBar />
    </>
  );
}
