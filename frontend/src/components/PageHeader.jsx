import Link from 'next/link';
import Icon from './Icon';
import { asset } from '@/lib/storeData';

// Posiciones de los círculos con iconos sobre las órbitas (como en el banner de marca).
const SPOTS = [[408, 62], [196, 168], [148, 236], [470, 236]];

/** Ilustración: órbitas doradas, estrella central y círculos con iconos de la sección. */
function OrbitArt({ icons }) {
  return (
    <svg className="pb-art" viewBox="0 0 520 300" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="pb-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#e9cf96" stopOpacity=".55" /><stop offset="1" stopColor="#e9cf96" stopOpacity="0" /></radialGradient>
        <linearGradient id="pb-star" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e3c27c" /><stop offset="1" stopColor="#9c7630" /></linearGradient>
      </defs>
      <circle cx="310" cy="150" r="150" fill="url(#pb-glow)" />
      <g fill="none" stroke="#b08a3e" strokeWidth="1.2">
        <ellipse cx="310" cy="150" rx="215" ry="80" transform="rotate(-18 310 150)" opacity=".55" />
        <ellipse cx="310" cy="150" rx="185" ry="62" transform="rotate(-24 310 150)" opacity=".4" />
        <ellipse cx="310" cy="150" rx="235" ry="105" transform="rotate(14 310 150)" opacity=".3" strokeDasharray="2 6" />
      </g>
      <path d="M310 70c5 42 33 70 75 75-42 5-70 33-75 75-5-42-33-70-75-75 42-5 70-33 75-75Z" fill="url(#pb-star)" />
      <circle cx="310" cy="145" r="9" fill="#fff" />
      <circle cx="455" cy="104" r="4" fill="#b08a3e" />
      {icons.slice(0, SPOTS.length).map((name, i) => {
        const [x, y] = SPOTS[i];
        return (
          <g key={name + i} className="pb-spot" style={{ animationDelay: `${i * 0.6}s` }}>
            <circle cx={x} cy={y} r="36" fill="#fff" stroke="#cfae6a" strokeWidth="2" />
            <circle cx={x} cy={y} r="42" fill="none" stroke="#e6d6b2" strokeWidth="1" />
            <g transform={`translate(${x - 16} ${y - 16})`} color="#111a2e"><Icon name={name} size={32} /></g>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Banner de las páginas de la tienda (Tienda, Ofertas y cada categoría).
 * title + accent forman el titular de dos líneas: "Laptops" / "para cada ritmo."
 */
export default function PageHeader({ crumb, eyebrow, title, accent, text, icons = [], tone = 'cream', image, imageAlt, children }) {
  // Con imagen propia (p. ej. la de Ofertas) se muestra tal cual; el título queda para lectores de pantalla.
  if (image) {
    return (
      <section className="pb-image">
        <nav className="crumbs pb-crumbs" aria-label="Ruta">
          <Link href="/">Inicio</Link><Icon name="chevron-right" size={13} /><span aria-current="page">{crumb || title}</span>
        </nav>
        <h1 className="sr-only">{title}</h1>
        <img src={asset(image)} alt={imageAlt || ''} width="1920" height="580" />
        {text && <p className="pb-image-text">{text}</p>}
        {children}
      </section>
    );
  }
  return (
    <section className={`pb ${tone}`}>
      <div className="pb-copy">
        <img className="pb-logo" src={asset('/brand/logo-novatech.png')} alt="" width="150" height="35" />
        <nav className="crumbs pb-crumbs" aria-label="Ruta">
          <Link href="/">Inicio</Link><Icon name="chevron-right" size={13} /><span aria-current="page">{crumb || title}</span>
        </nav>
        {eyebrow && <span className="pb-eyebrow">{eyebrow}</span>}
        <h1>{title}{accent && <em>{accent}</em>}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
      <OrbitArt icons={icons} />
    </section>
  );
}
