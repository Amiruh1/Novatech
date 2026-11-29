'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import AccountShell from '@/components/AccountShell';
import Guard from '@/components/Guard';
import Icon from '@/components/Icon';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';

function Lista() {
  const { favs } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!favs.length) return setItems([]);
    api('/products', { query: { limit: 100 } }).then((r) => setItems(r.productos.filter((p) => favs.includes(p.id)))).catch(() => setItems([]));
  }, [favs]);
  if (items === null) return <p className="muted">Cargando…</p>;
  if (!items.length) {
    return (
      <div className="acc-empty">
        <span><Icon name="heart" size={30} /></span>
        <strong>Aún no tienes favoritos</strong>
        <p>Toca el corazón de un producto para guardarlo aquí.</p>
        <Link href="/tienda/" className="btn acc-save">Explorar productos</Link>
      </div>
    );
  }
  return <div className="grid products acc-favs">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>;
}

// RF-24: los favoritos son una sección de la cuenta del cliente (requiere sesión).
function Favoritos() {
  return <AccountShell title="Mis favoritos" subtitle="Productos que guardaste para después."><Lista /></AccountShell>;
}

export default function Page() { return <Guard><Suspense><Favoritos /></Suspense></Guard>; }
