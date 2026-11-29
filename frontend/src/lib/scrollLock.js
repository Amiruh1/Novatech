// Bloquea el desplazamiento de la página mientras hay un modal abierto.
// «overflow: hidden» en <body> no basta en Safari del iPhone (al deslizar dentro del modal se mueve la
// página de atrás): se fija el <body> en su posición y, al cerrar, se vuelve exactamente al mismo lugar.
// Admite varios modales a la vez (cuenta cuántos lo pidieron).
let count = 0;
let saved = null;

export function lockScroll() {
  if (typeof window === 'undefined') return () => {};
  if (count++ === 0) {
    const y = window.scrollY;
    const b = document.body.style;
    saved = { y, position: b.position, top: b.top, left: b.left, right: b.right, width: b.width, overflow: b.overflow };
    Object.assign(b, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--count > 0 || !saved) return;
    const { y, ...style } = saved;
    Object.assign(document.body.style, style);
    saved = null;
    window.scrollTo(0, y);
  };
}
