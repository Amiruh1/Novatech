'use client';
import { Suspense } from 'react';
import Catalog from '@/components/Catalog';
import PageHeader from '@/components/PageHeader';

export default function OfertasPage() {
  return (
    <>
      <PageHeader title="Ofertas" image="/brand/banner-ofertas.jpg?v=3"
        imageAlt="NovaTech: ofertas de tecnología, hasta 15% de descuento en laptops y audio. Marcas HP, Xiaomi, Logitech y Redragon."
        text="Productos con descuento por tiempo limitado." />
      <Suspense><Catalog fixed={{ ofertas: true }} heading="Ofertas" backHref="/tienda/" defaultTitle="Todas las ofertas" eyebrow="Ofertas" /></Suspense>
    </>
  );
}
