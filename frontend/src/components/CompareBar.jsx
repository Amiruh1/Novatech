'use client';
// RF-25: barra flotante del comparador. Aparece cuando hay productos elegidos para comparar.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp, COMPARE_MAX } from '@/context/AppContext';
import Icon from './Icon';

export default function CompareBar() {
  const { compare, toggleCompare, clearCompare } = useApp();
  const path = usePathname() || '/';
  if (!compare.length || path.startsWith('/comparar')) return null;
  const ready = compare.length >= 2;
  return (
    <aside className="cmp-bar" aria-label="Comparador de productos">
      <span className="cmp-bar-title"><Icon name="layers" size={18} /> Comparar <b>{compare.length}/{COMPARE_MAX}</b></span>
      <ul className="cmp-bar-items">
        {compare.map((p) => (
          <li key={p.id}>
            <span className="cmp-bar-img">{p.imagen ? <img src={p.imagen} alt="" /> : <Icon name="package" size={18} />}</span>
            <span className="cmp-bar-name" title={p.nombre}>{p.nombre}</span>
            <button type="button" onClick={() => toggleCompare(p)} aria-label={`Quitar ${p.nombre} del comparador`}><Icon name="x" size={14} /></button>
          </li>
        ))}
      </ul>
      <div className="cmp-bar-actions">
        <button type="button" className="link-btn" onClick={clearCompare}>Limpiar</button>
        {ready
          ? <Link href="/comparar/" className="btn btn-primary btn-sm">Comparar <Icon name="arrow-right" size={15} /></Link>
          : <span className="cmp-bar-hint">Elige 1 más</span>}
      </div>
    </aside>
  );
}
