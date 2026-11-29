'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Catalog from '@/components/Catalog';
import RecentlyViewed from '@/components/RecentlyViewed';
import PageHeader from '@/components/PageHeader';
import Icon, { categoryIcon } from '@/components/Icon';
import { catHref, loadStoreData } from '@/lib/storeData';

export default function TiendaPage() {
  const [cats, setCats] = useState([]);
  useEffect(() => { loadStoreData().then((d) => setCats(d.categorias)); }, []);
  return (
    <>
      <PageHeader eyebrow="Todo el catálogo" title="Tienda" accent="todo en un solo lugar." icons={['laptop', 'phone', 'headphones', 'desktop']}
        text="Encuentra laptops, celulares, accesorios y monitores. Filtra por marca, precio o disponibilidad.">
        {cats.length > 0 && (
          <div className="chips">
            {cats.map((c) => <Link key={c.id} href={catHref(c)} className="chip"><Icon name={categoryIcon(c.nombre)} size={16} /> {c.nombre}</Link>)}
            <Link href="/ofertas/" className="chip gold"><Icon name="percent" size={16} /> Ofertas</Link>
          </div>
        )}
      </PageHeader>
      <Suspense><Catalog heading="Todo el catálogo" /></Suspense>
      <RecentlyViewed />
    </>
  );
}
