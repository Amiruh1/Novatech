'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { money } from '@/lib/format';
import { asset, catHref, loadStoreData } from '@/lib/storeData';
import CategorySidebar from './CategorySidebar';
import PredictiveSearch from './PredictiveSearch';
import { useA11y } from '@/context/A11yContext';
import Icon from './Icon';

/** Enlaces principales; marca el de la página actual (incluida la categoría abierta). */
function NavLinks({ cats, path }) {
  const params = useSearchParams();
  const key = path.startsWith('/categoria') ? params.get('c') : null;
  const on = (cond) => (cond ? 'on' : undefined);
  return (
    <>
      <Link href="/" className={on(path === '/')} data-a11y-start>Inicio</Link>
      <Link href="/tienda/" className={on(path.startsWith('/tienda'))}>Tienda</Link>
      <Link href="/ofertas/" data-a11y-end className={`gold ${on(path.startsWith('/ofertas')) || ''}`}>Ofertas</Link>
      {cats.slice(0, 4).map((c) => <Link key={c.id} href={catHref(c)} className={on(key === c.slug || key === c.id)}>{c.nombre}</Link>)}
    </>
  );
}

export default function Navbar() {
  const { user, logout, setAuthOpen, cartCount, cartSubtotal, favs } = useApp();
  const path = usePathname() || '/';
  const a11y = useA11y();
  const [cats, setCats] = useState([]);
  const [menu, setMenu] = useState(null); // 'categorias' | 'cuenta'
  const hoverTimer = useRef(null);

  useEffect(() => { loadStoreData().then((d) => setCats(d.categorias)); }, []);
  useEffect(() => { setMenu(null); }, [path]);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  useEffect(() => {
    if (!menu) return;
    const click = (e) => { if (!e.target.closest('.menu-wrap')) setMenu(null); };
    const key = (e) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('click', click); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); };
  }, [menu]);

  const toggle = (m) => (e) => { e.stopPropagation(); setMenu((cur) => (cur === m ? null : m)); };
  // El menú de categorías se despliega al pasar el ratón (con una pequeña espera al salir) o con clic/teclado.
  const hoverOpen = () => { clearTimeout(hoverTimer.current); setMenu('categorias'); };
  const hoverClose = () => { clearTimeout(hoverTimer.current); hoverTimer.current = setTimeout(() => setMenu((m) => (m === 'categorias' ? null : m)), 180); };

  return (
    <header className="shop-header">
      <div className="container sh-top">
        <Link href="/" className="sh-logo" aria-label="NovaTech, ir al inicio">
          <img src={asset('/brand/logo-novatech.png')} alt="NovaTech" width="206" height="48" />
        </Link>

        <PredictiveSearch />

        <div className="sh-account">
          {a11y?.showA11yUi !== false && <button type="button" className="sh-a11y" onClick={() => a11y?.setAssistantOpen(true)} aria-label="Accesibilidad: abrir el asistente (Alt + A)" title="Accesibilidad (Alt + A)">
            <Icon name="a11y" size={22} /><span>Accesibilidad</span>
          </button>}
          <div className="menu-wrap">
            <button className="sh-acc-btn" aria-haspopup="menu" aria-expanded={menu === 'cuenta'} onClick={user ? toggle('cuenta') : () => setAuthOpen('login')}>
              <span className="sh-acc-icon"><Icon name="user" size={20} /></span>
              <span className="sh-acc-copy">
                <small>{user ? 'Bienvenido' : 'Mi cuenta'}</small>
                <strong>{user ? user.nombre.split(' ')[0] : 'Iniciar sesión'} <Icon name="chevron-down" size={13} /></strong>
              </span>
            </button>
            {menu === 'cuenta' && user && (
              <div className="dropdown right" role="menu">
                <Link role="menuitem" href="/mis-compras/"><Icon name="package" size={16} /> Mis compras</Link>
                <Link role="menuitem" href="/favoritos/"><Icon name="heart" size={16} /> Favoritos ({favs.length})</Link>
                <Link role="menuitem" href="/comparar/"><Icon name="layers" size={16} /> Comparador</Link>
                {user.rol === 'admin' && <Link role="menuitem" href="/empresa/dashboard/"><Icon name="grid" size={16} /> Panel empresa</Link>}
                <Link role="menuitem" href="/configuracion/"><Icon name="user" size={16} /> Mi cuenta</Link>
                <button role="menuitem" className="danger" onClick={() => { setMenu(null); logout(); }}><Icon name="logout" size={16} /> Cerrar sesión</button>
              </div>
            )}
          </div>
          <Link href="/favoritos/" className="sh-fav" aria-label={`Favoritos, ${favs.length}`}>
            <Icon name="heart" size={21} />{favs.length > 0 && <span className="sh-dot">{favs.length}</span>}
          </Link>
        </div>
      </div>

      <div className="sh-bar">
        <div className="container sh-bar-row">
          <div className="menu-wrap sh-cat-wrap" onMouseEnter={hoverOpen} onMouseLeave={hoverClose}>
            <button className="sh-cat-btn" aria-expanded={menu === 'categorias'} aria-controls="menu-categories" onClick={toggle('categorias')}>
              <Icon name="menu" size={19} /> Categorías <Icon name="chevron-down" size={16} className="sh-cat-chevron" />
            </button>
            {menu === 'categorias' && (
              <div className="sh-cat-drop">
                <Suspense><CategorySidebar id="menu-categories" onNavigate={() => setMenu(null)} /></Suspense>
              </div>
            )}
          </div>

          <nav className="sh-links" aria-label="Principal">
            <Suspense fallback={<NavLinksFallback cats={cats} />}><NavLinks cats={cats} path={path} /></Suspense>
          </nav>

          <Link href="/carrito/" className="sh-cart" aria-label={`Carrito, ${cartCount} productos, ${money(cartSubtotal)}`}>
            <span className="sh-cart-icon"><Icon name="cart" size={20} /><span className="sh-dot">{cartCount > 99 ? '99+' : cartCount}</span></span>
            {money(cartSubtotal)}
          </Link>
        </div>
      </div>
    </header>
  );
}

function NavLinksFallback({ cats }) {
  return (
    <>
      <Link href="/">Inicio</Link><Link href="/tienda/">Tienda</Link><Link href="/ofertas/" className="gold">Ofertas</Link>
      {cats.slice(0, 4).map((c) => <Link key={c.id} href={catHref(c)}>{c.nombre}</Link>)}
    </>
  );
}
