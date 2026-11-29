'use client';
import Guard from '@/components/Guard';

// El menú lateral del panel lo dibuja AdminShell (components/SiteFrame.jsx).
export default function EmpresaLayout({ children }) {
  return <Guard admin>{children}</Guard>;
}
