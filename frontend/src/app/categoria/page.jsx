'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Catalog from '@/components/Catalog';
import PageHeader from '@/components/PageHeader';
import { categoryIcon } from '@/components/Icon';
import { findCategory, loadStoreData } from '@/lib/storeData';

// Frase e iconos del banner de cada categoría; una categoría nueva usa la frase por defecto
// y el icono que le corresponde por su nombre.
const BANNERS = [
  [/laptop|notebook|port[aá]til/i, 'para cada ritmo.', ['laptop', 'cpu', 'storage', 'battery']],
  [/celular|smartphone|m[oó]vil/i, 'siempre contigo.', ['phone', 'camera', 'battery', 'sparkle']],
  [/accesorio|perif/i, 'que completan tu setup.', ['headphones', 'tag', 'sparkle', 'cart']],
  [/monitor|pantalla/i, 'que amplían tu vista.', ['desktop', 'image', 'sparkle', 'grid']],
];
function bannerFor(nombre) {
  const hit = BANNERS.find(([re]) => re.test(nombre));
  return hit ? { accent: hit[1], icons: hit[2] } : { accent: 'con carácter.', icons: [categoryIcon(nombre), 'sparkle', 'tag', 'cart'] };
}

// Una sola página para todas las categorías (exportación estática): /categoria/?c=laptops
function CategoriaContent() {
  const params = useSearchParams();
  const key = params.get('c') || '';
  const [store, setStore] = useState(null);
  useEffect(() => { loadStoreData().then(setStore); }, []);

  if (!store) return <p className="muted">Cargando…</p>;
  const cat = findCategory(store.categorias, key);
  if (!cat) {
    return (
      <div className="empty">
        <h1>Categoría no encontrada</h1>
        <p>Puede que ya no esté disponible.</p>
        <Link href="/tienda/" className="btn btn-primary">Ir a la tienda</Link>
      </div>
    );
  }
  return (
    <>
      {/* Las subcategorías se eligen en el panel de filtros (o con ?sub= desde el menú de categorías). */}
      <PageHeader crumb={cat.nombre} eyebrow="Categoría" title={cat.nombre} {...bannerFor(cat.nombre)} text={cat.descripcion} />
      <Catalog key={cat.id} fixed={{ categoria: cat.id }} heading={cat.nombre} backHref="/tienda/" defaultTitle={`Todo en ${cat.nombre}`} eyebrow={cat.nombre} />
    </>
  );
}

export default function CategoriaPage() {
  return <Suspense><CategoriaContent /></Suspense>;
}
