'use client';
// Ventana del panel de empresa. WCAG 2.1.2 / 2.4.3: al abrir, el foco entra en la ventana; Tab circula
// dentro de ella; Escape la cierra y el foco vuelve al botón que la abrió.
import { useEffect, useId, useRef } from 'react';
import { focusables } from '@/context/A11yContext';
import { lockScroll } from '@/lib/scrollLock';
export default function Modal({ title, onClose, wide, children }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement;
    const unlock = lockScroll();
    const t = setTimeout(() => {
      const list = ref.current ? focusables(ref.current) : [];
      (list.find((el) => !el.classList.contains('modal-x')) || list[0] || ref.current)?.focus();
    }, 30);
    const k = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const list = focusables(ref.current);
      if (!list.length) return;
      if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
    };
    window.addEventListener('keydown', k);
    return () => { clearTimeout(t); unlock(); window.removeEventListener('keydown', k); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="row spread"><h2 id={titleId}>{title}</h2><button type="button" className="btn btn-sm modal-x" onClick={onClose} aria-label="Cerrar">✕</button></div>
        {children}
      </div>
    </div>
  );
}
