'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';

// RF-08 / HU-002: sin sesión se abre el modal de login (CA-4); un cliente que entra a una ruta del
// backoffice es redirigido a la tienda (CA-3).
export default function Guard({ admin, children }) {
  const { user, ready, setAuthOpen, notify } = useApp();
  const router = useRouter();
  const denied = ready && user && admin && user.rol !== 'admin';
  useEffect(() => { if (ready && !user) setAuthOpen('login'); }, [ready, user, setAuthOpen]);
  useEffect(() => {
    if (!denied) return;
    notify('No tienes permisos para ver el panel de empresa.', 'error');
    router.replace('/');
  }, [denied, notify, router]);

  if (!ready) return <p className="muted">Cargando…</p>;
  if (!user) return <div className="empty"><p>Inicia sesión para continuar.</p><button className="btn btn-primary" onClick={() => setAuthOpen('login')}>Ingresar</button></div>;
  if (denied) return <p className="muted">Redirigiendo a la tienda…</p>;
  return children;
}
