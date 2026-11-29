'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import Icon from '@/components/Icon';
import { ConfirmModal } from '@/components/admin';
import { money, FREE_FROM, SHIP_COST } from '@/lib/format';
import { soles } from '@/context/A11yContext';

// Número de WhatsApp para el botón "Chatear con asesor" (solo dígitos, con código de país: 51987654321).
// Si no está configurado, no se muestra la tarjeta de ayuda.
const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP || '').replace(/\D/g, '');

const PERKS = [
  { icon: 'shield', title: 'Compra segura', text: 'Tus datos protegidos' },
  { icon: 'check', title: 'Productos originales', text: 'Garantía NovaTech' },
  { icon: 'support', title: 'Soporte experto', text: 'Te asesoramos siempre' },
  { icon: 'truck', title: 'Envíos a todo el Perú', text: `Gratis desde ${money(FREE_FROM).replace(/\.00$/, '')}` },
];

function CartItem({ i, setQty, remove }) {
  const max = Math.min(i.stock || 99, 99);
  const lista = i.precio_lista > i.precio ? i.precio_lista : null;
  const href = `/producto/?id=${i.id}`;
  // Modo accesible: el narrador lee el artículo; con la flecha abajo se llega a «Eliminar».
  const say = `${i.nombre}. ${i.cantidad} ${i.cantidad === 1 ? 'unidad' : 'unidades'}, ${soles(i.precio * i.cantidad)}`;
  return (
    <li className="cart-item" data-id={i.id} data-name={i.nombre}>
      <Link href={href} className="cart-thumb" tabIndex={-1} aria-hidden="true">
        {i.imagen ? <img src={i.imagen} alt="" /> : <Icon name="package" size={34} />}
      </Link>
      <div className="cart-info">
        <Link href={href} className="cart-name" data-a11y={say}>{i.nombre}</Link>
        {i.marca && <span className="cart-brand">{i.marca}</span>}
        <div className="cart-qty" role="group" aria-label={`Cantidad de ${i.nombre}`}>
          <button type="button" onClick={() => setQty(i.id, i.cantidad - 1)} disabled={i.cantidad <= 1} aria-label="Quitar una unidad"><Icon name="minus" size={15} /></button>
          <input type="number" min="1" max={max} value={i.cantidad} onChange={(e) => setQty(i.id, Number(e.target.value) || 1)} aria-label="Cantidad" />
          <button type="button" onClick={() => setQty(i.id, i.cantidad + 1)} disabled={i.cantidad >= max} aria-label="Agregar una unidad"><Icon name="plus" size={15} /></button>
        </div>
        {i.cantidad >= max && i.stock < 99 && <small className="cart-max">Máximo disponible: {max}</small>}
      </div>
      <div className="cart-side">
        <button type="button" className="cart-del" data-a11y={`Eliminar ${i.nombre} del carrito. Presione Enter para eliminar`} onClick={() => remove(i.id)} aria-label={`Quitar ${i.nombre} del carrito`} title="Quitar"><Icon name="trash" size={18} /></button>
        <div className="cart-price">
          {lista && <s>{money(lista * i.cantidad)}</s>}
          <strong>{money(i.precio * i.cantidad)}</strong>
          {lista && <span className="cart-save">Ahorras {money((lista - i.precio) * i.cantidad)}</span>}
          {i.cantidad > 1 && <small>{money(i.precio)} c/u</small>}
        </div>
      </div>
    </li>
  );
}

export default function Carrito() {
  const { cart, setQty, removeFromCart, clearCart, cartCount, cartSubtotal, user, setAuthOpen } = useApp();
  const [confirmClear, setConfirmClear] = useState(false);

  const crumbs = (
    <nav className="crumbs pd-crumbs" aria-label="Ruta">
      <Link href="/">Inicio</Link><Icon name="chevron-right" size={13} />
      <Link href="/tienda/">Tienda</Link><Icon name="chevron-right" size={13} />
      <span aria-current="page">Carrito</span>
    </nav>
  );

  if (!cart.length) {
    return (
      <>
        {crumbs}
        <div className="card cart-empty">
          <span className="cart-empty-icon"><Icon name="cart" size={40} /></span>
          <h1>Tu carrito está vacío</h1>
          <p className="muted">Explora la tienda y agrega los productos que te gusten.</p>
          <Link href="/tienda/" className="btn cart-pay">Ir a la tienda <Icon name="arrow-right" size={16} /></Link>
        </div>
      </>
    );
  }

  // RF-32: el envío depende de la zona; aquí se muestra desde la tarifa mínima y se calcula en el checkout.
  const free = cartSubtotal >= FREE_FROM;
  const igv = cartSubtotal - cartSubtotal / 1.18;
  const ahorro = cart.reduce((t, i) => t + (i.precio_lista > i.precio ? (i.precio_lista - i.precio) * i.cantidad : 0), 0);
  const falta = FREE_FROM - cartSubtotal;
  const waText = encodeURIComponent(`Hola, necesito ayuda con mi pedido:\n${cart.map((i) => `• ${i.cantidad} x ${i.nombre}`).join('\n')}`);

  return (
    <div className="cart-page">
      {crumbs}
      <header className="cart-head">
        <h1>Tu carrito de compras</h1>
        <p className="muted">Tu próximo equipo empieza aquí. Revisa los productos de tu pedido.</p>
      </header>

      <ul className="cart-perks" aria-label="Por qué comprar en NovaTech">
        {PERKS.map((b) => (
          <li key={b.title}><span><Icon name={b.icon} size={20} /></span><div><strong>{b.title}</strong><small>{b.text}</small></div></li>
        ))}
      </ul>

      <div className="cart-layout">
        <section className="card cart-list" aria-labelledby="cart-items-title">
          <h2 id="cart-items-title"><Icon name="cart" size={20} /> Productos en tu carrito <span className="cart-count">({cartCount})</span></h2>
          <ul>{cart.map((i) => <CartItem key={i.id} i={i} setQty={setQty} remove={removeFromCart} />)}</ul>
          <div className="cart-list-foot">
            <Link href="/tienda/" className="cart-back"><Icon name="chevron-left" size={15} /> Seguir comprando</Link>
            <button type="button" className="btn cart-clear" onClick={() => setConfirmClear(true)}><Icon name="trash" size={16} /> Vaciar carrito</button>
          </div>
        </section>

        <aside className="cart-aside">
          <section className="card cart-summary" aria-labelledby="cart-sum-title">
            <h2 id="cart-sum-title">Resumen del pedido</h2>
            <div className="cart-row"><span>Subtotal ({cartCount} {cartCount === 1 ? 'producto' : 'productos'})</span><span>{money(cartSubtotal)}</span></div>
            {/* El subtotal ya trae los descuentos: el ahorro es informativo, no se resta otra vez. */}
            {ahorro > 0 && <div className="cart-row save"><span>Ya ahorras en ofertas</span><span>{money(ahorro)}</span></div>}
            <div className="cart-row"><span>IGV (18 %) incluido</span><span>{money(igv)}</span></div>
            <div className="cart-row"><span>Envío</span><span>{free ? <b className="cart-free">Gratis</b> : <small>Desde {money(SHIP_COST)} según tu zona</small>}</span></div>
            <p className="cart-note">
              <Icon name="truck" size={16} />
              {falta > 0
                ? <span>Te faltan <b>{money(falta)}</b> para el envío gratis a domicilio.</span>
                : <span>¡Tu pedido tiene envío gratis!</span>}
            </p>
            <div className="cart-total"><span>{free ? 'Total' : 'Total sin envío'}</span><strong>{money(cartSubtotal)}</strong></div>
            <small className="cart-fine">IGV incluido. El costo de envío se calcula con la dirección que elijas al pagar.</small>
            {user
              ? <Link href="/checkout/" className="btn cart-pay"><Icon name="card" size={18} /> Proceder al pago</Link>
              : <button type="button" className="btn cart-pay" onClick={() => setAuthOpen('login')}><Icon name="user" size={18} /> Ingresa para comprar</button>}
            <Link href="/tienda/" className="btn cart-continue">Continuar comprando</Link>
            <ul className="cart-trust">
              <li><Icon name="shield" size={17} /> Compra segura</li>
              <li><Icon name="support" size={17} /> Soporte personalizado</li>
            </ul>
          </section>

          {WHATSAPP && (
            <section className="card cart-help">
              <h2>¿Necesitas ayuda?</h2>
              <p className="muted">Contáctanos por WhatsApp y te asesoramos.</p>
              <a className="btn cart-wa" href={`https://wa.me/${WHATSAPP}?text=${waText}`} target="_blank" rel="noopener noreferrer">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3Z" /></svg>
                Chatear con un asesor
              </a>
            </section>
          )}
        </aside>
      </div>

      {confirmClear && (
        <ConfirmModal title="Vaciar carrito" text="¿Seguro que quieres quitar todos los productos de tu carrito?" confirmLabel="Vaciar carrito"
          onCancel={() => setConfirmClear(false)} onConfirm={() => { clearCart(); setConfirmClear(false); }} />
      )}
    </div>
  );
}
