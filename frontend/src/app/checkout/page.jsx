'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Guard from '@/components/Guard';
import Icon from '@/components/Icon';
import AddressForm from '@/components/AddressForm';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { money, shippingFor, shippingZone, FREE_FROM } from '@/lib/format';

const STEPS = ['Datos', 'Pago', 'Confirmación'];
// RF-34: tarjeta de crédito/débito, Yape / Plin y transferencia bancaria.
const PAGOS = [
  { id: 'tarjeta', icon: 'card', label: 'Tarjeta de crédito / débito' },
  { id: 'yape', icon: 'wallet', label: 'Yape / Plin' },
  { id: 'transferencia', icon: 'bank', label: 'Transferencia bancaria' },
];
const BANCOS = ['BCP', 'Interbank', 'BBVA', 'Scotiabank', 'BanBif', 'Banco de la Nación', 'Banco Pichincha'];
// Tarjeta: se valida en el navegador (Luhn, vencimiento, CVV). Al servidor solo van titular, marca y
// últimos 4 dígitos: el número completo y el CVV no se envían ni se guardan.
const cardBrand = (n) => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'American Express' : /^3(0[0-5]|[68])/.test(n) ? 'Diners Club' : '');
const luhn = (n) => { let s = 0; for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return n.length >= 13 && s % 10 === 0; };
const fmtCard = (v) => { const n = digits(v, 19); return /^3[47]/.test(n) ? [n.slice(0, 4), n.slice(4, 10), n.slice(10, 15)].filter(Boolean).join(' ') : n.replace(/(\d{4})(?=\d)/g, '$1 '); };
const fmtExp = (v) => { const n = digits(v, 4); return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n; };
const expValid = (v) => {
  const m = /^(\d{2})\/(\d{2})$/.exec(v); if (!m) return false;
  const mm = +m[1], yy = 2000 + +m[2]; if (mm < 1 || mm > 12) return false;
  const now = new Date(); return yy > now.getFullYear() || (yy === now.getFullYear() && mm >= now.getMonth() + 1);
};
// Código / número de operación: solo dígitos, exactamente 6.
const opCode = (v) => digits(v, 6);
// Titular: solo letras (con tildes) y espacios.
const onlyLetters = (v) => String(v || '').replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '').replace(/\s{2,}/g, ' ').slice(0, 80);
const digits = (s, max) => String(s || '').replace(/\D/g, '').slice(0, max);
const NAME_RE = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'-]+$/;

function Stepper({ step, onBack }) {
  return (
    <ol className="co-steps" aria-label="Pasos de la compra">
      {STEPS.map((s, k) => {
        const n = k + 1, state = n < step ? 'done' : n === step ? 'on' : '';
        const canGo = n < step && step < 3;
        return (
          <li key={s} className={state} aria-current={n === step ? 'step' : undefined}>
            <button type="button" disabled={!canGo} onClick={() => canGo && onBack(n)}>
              <span className="co-dot">{n < step ? <Icon name="check" size={16} /> : n}</span>
              <span className="co-step-label">{s}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Campo compacto: etiqueta + control + error. */
function F({ label, req, error, className = '', children }) {
  return (
    <label className={`co-field ${error ? 'bad' : ''} ${className}`}>
      <span>{label}{req && <i aria-hidden="true"> *</i>}</span>
      {children}
      {error && <small role="alert">{error}</small>}
    </label>
  );
}

function Summary({ items, subtotal, ship, step, zone }) {
  const igv = subtotal - subtotal / 1.18; // RF-30: los precios incluyen IGV (18 %)
  return (
    <aside className="card co-sum" aria-labelledby="co-sum-title">
      <h2 id="co-sum-title">Resumen del pedido</h2>
      <ul className="co-items">
        {items.map((i) => (
          <li key={i.id}>
            <span className="co-thumb">{i.imagen ? <img src={i.imagen} alt="" /> : <Icon name="package" size={22} />}<b>{i.cantidad}</b></span>
            <span className="co-item-name">{i.nombre}{i.cantidad > 1 && <small>{money(i.precio)} c/u</small>}</span>
            <strong>{money(i.precio * i.cantidad)}</strong>
          </li>
        ))}
      </ul>
      <div className="co-row"><span>Subtotal (sin IGV)</span><span>{money(subtotal - igv)}</span></div>
      <div className="co-row"><span>IGV (18 %)</span><span>{money(igv)}</span></div>
      <div className="co-row"><span>Envío{zone && ship > 0 ? <small className="co-zone"> · {zone}</small> : ''}</span><span>{ship == null ? <small className="muted">Elige una dirección</small> : ship ? money(ship) : <b className="cart-free">Gratis</b>}</span></div>
      {ship > 0 && step < 3 && <p className="co-tip">Agrega {money(FREE_FROM - subtotal)} más para envío gratis.</p>}
      <div className="co-total"><span>Total</span><strong>{money(subtotal + (ship || 0))}</strong></div>
      <ul className="co-trust">
        <li><Icon name="shield" size={16} /> Compra segura</li>
        <li><Icon name="truck" size={16} /> Envío a domicilio a todo el Perú</li>
      </ul>
    </aside>
  );
}

function Checkout() {
  const { cart, cartSubtotal, clearCart, user, notify } = useApp();
  const [step, setStep] = useState(1);
  const [addrs, setAddrs] = useState(null);
  const [addrModal, setAddrModal] = useState(null); // null | {} (nueva) | dirección a editar
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null); // { venta, items, subtotal, ship }
  const [f, setF] = useState(() => ({
    addr: '',
    nombre: user?.nombre || '', dni: user?.tipo_documento === 'DNI' || !user?.tipo_documento ? digits(user?.numero_documento, 8) : '', telefono: digits(user?.telefono, 9),
    notas: '',
    metodo_pago: 'tarjeta', referencia_pago: '', tipo_comprobante: 'boleta', ruc: '', razon_social: '',
    titular: '', tarjeta: '', vence: '', cvv: '', telefono_pago: digits(user?.telefono, 9), banco: '',
  }));
  const set = (k, fn = (x) => x) => (e) => { const val = fn(e.target.value); setF((s) => ({ ...s, [k]: val })); setErrors((x) => ({ ...x, [k]: undefined })); };

  useEffect(() => {
    api('/addresses').then((r) => { setAddrs(r.direcciones); setF((s) => ({ ...s, addr: s.addr || (r.direcciones.find((a) => a.predeterminada) || r.direcciones[0])?.id || '' })); }).catch(() => setAddrs([]));
  }, []);

  const addrSel = useMemo(() => addrs?.find((a) => a.id === f.addr), [addrs, f.addr]);
  // RF-32: el envío depende de la zona de la dirección elegida (el backend confirma el monto).
  const ship = done ? done.ship : shippingFor(cartSubtotal, addrSel);
  const zone = addrSel ? shippingZone(addrSel).nombre : null;
  const items = done ? done.items : cart;
  const subtotal = done ? done.subtotal : cartSubtotal;

  if (!cart.length && !done) {
    return (
      <div className="card cart-empty">
        <span className="cart-empty-icon"><Icon name="cart" size={40} /></span>
        <h1>No hay productos para pagar</h1>
        <p className="muted">Agrega productos a tu carrito para finalizar la compra.</p>
        <Link href="/tienda/" className="btn cart-pay">Ir a la tienda <Icon name="arrow-right" size={16} /></Link>
      </div>
    );
  }

  // Campos con error: se limpian solos y el primero queda seleccionado para volver a escribirlo.
  // (En modo accesible, el narrador dice el error: lo escucha A11yContext con «nt:field-error».)
  const FIELD_SEL = { nombre: '#co-nombre', dni: '#co-dni', telefono: '#co-telefono', titular: '#pay-titular', tarjeta: '#pay-numero', vence: '#pay-vence', cvv: '#pay-cvv',
    telefono_pago: '#pay-yape-tel', banco: '#pay-banco', referencia_pago: '.pay-ref', ruc: '#pay-ruc', razon_social: '#pay-razon' };
  const failFields = (e) => {
    setErrors(e);
    const keys = Object.keys(e).filter((k) => FIELD_SEL[k]);
    if (!keys.length) return;
    setF((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, ''])) }));
    setTimeout(() => {
      const el = document.querySelector(FIELD_SEL[keys[0]]);
      el?.focus();
      window.dispatchEvent(new CustomEvent('nt:field-error', { detail: { mensaje: e[keys[0]], campo: el?.closest('label')?.querySelector('span')?.textContent.replace('*', '').trim() || '' } }));
    }, 60);
  };

  const validateDatos = () => {
    const e = {};
    if (f.nombre.trim().length < 3 || !NAME_RE.test(f.nombre.trim())) e.nombre = 'Escribe tu nombre completo (solo letras).';
    if (!/^\d{8}$/.test(f.dni)) e.dni = 'El DNI debe tener 8 dígitos.';
    if (!/^\d{9}$/.test(f.telefono)) e.telefono = 'Debe tener 9 dígitos.';
    if (!addrs?.some((a) => a.id === f.addr)) e.addr = addrs?.length ? 'Elige la dirección de envío.' : 'Agrega una dirección de envío para continuar.';
    failFields(e);
    return !Object.keys(e).length;
  };

  const toPago = async (ev) => {
    ev.preventDefault(); setErr('');
    if (!validateDatos()) return;
    setStep(2); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmar = async (ev) => {
    ev.preventDefault(); setErr('');
    const e = {};
    const num = digits(f.tarjeta, 19);
    if (f.metodo_pago === 'tarjeta') {
      if (f.titular.trim().length < 3 || !NAME_RE.test(f.titular.trim())) e.titular = 'Escribe el nombre como figura en la tarjeta.';
      if (!luhn(num)) e.tarjeta = 'Número de tarjeta inválido.';
      if (!expValid(f.vence)) e.vence = 'Fecha inválida o vencida (MM/AA).';
      if (!/^\d{3}$/.test(f.cvv)) e.cvv = 'Debe tener 3 dígitos.';
    } else {
      if (!/^\d{6}$/.test(f.referencia_pago)) e.referencia_pago = 'Debe tener 6 dígitos.';
      if (f.metodo_pago === 'yape' && !/^9\d{8}$/.test(f.telefono_pago)) e.telefono_pago = '9 dígitos, empieza con 9.';
      if (f.metodo_pago === 'transferencia' && f.banco.trim().length < 2) e.banco = 'Indica el banco.';
    }
    if (f.tipo_comprobante === 'factura') {
      if (!/^\d{11}$/.test(f.ruc)) e.ruc = 'El RUC debe tener 11 dígitos.';
      if (f.razon_social.trim().length < 3) e.razon_social = 'Obligatorio';
    }
    failFields(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { venta } = await api('/sales', { method: 'POST', body: {
        items: cart.map((i) => ({ id: i.id, cantidad: i.cantidad })),
        tipo_despacho: 'envio', direccion_envio_id: f.addr,
        cliente: { nombre: f.nombre.trim(), documento: f.dni, telefono: f.telefono },
        metodo_pago: f.metodo_pago, referencia_pago: f.metodo_pago === 'tarjeta' ? '' : f.referencia_pago,
        ...(f.metodo_pago === 'tarjeta' && { tarjeta: { titular: f.titular.trim(), ultimos4: num.slice(-4), marca: cardBrand(num) || 'Tarjeta' } }),
        ...(f.metodo_pago === 'yape' && { telefono_pago: f.telefono_pago }),
        ...(f.metodo_pago === 'transferencia' && { banco: f.banco.trim() }),
        tipo_comprobante: f.tipo_comprobante, documento_fiscal: f.ruc, razon_social: f.razon_social.trim(),
        observaciones: f.notas.trim(),
      } });
      setDone({ venta, items: cart, subtotal: venta.subtotal, ship: venta.costo_envio });
      // Los datos de la tarjeta se borran de la memoria apenas se crea el pedido.
      setF((s) => ({ ...s, tarjeta: '', cvv: '', vence: '' }));
      clearCart(); setStep(3); notify(`Pedido ${venta.codigo} creado.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  const entregaTexto = addrSel ? `${addrSel.direccion_linea1}${addrSel.distrito ? `, ${addrSel.distrito}` : ''}` : 'Envío a domicilio';

  // Pedido realizado: pantalla de confirmación a página completa (sin pasos ni resumen lateral).
  if (step === 3 && done) {
    const v = done.venta;
    const pago = PAGOS.find((p) => p.id === v.metodo_pago);
    return (
      <section className="ok-page" aria-labelledby="ok-title">
        <span className="ok-badge" aria-hidden="true"><Icon name="check" size={30} /></span>
        <h1 id="ok-title">¡Pedido confirmado!</h1>
        <p>Tu pedido <b>{v.codigo}</b> fue registrado correctamente. Recibirás en <b>{user?.email}</b> las actualizaciones sobre el estado de tu despacho.</p>
        <dl className="ok-info">
          <div><Icon name="clock" size={20} /><span><dt>Fecha</dt><dd>{new Date(v.fecha).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</dd></span></div>
          <div><Icon name={pago?.icon || 'card'} size={20} /><span><dt>Método de pago</dt><dd>{pago?.label || v.metodo_pago}</dd></span></div>
          <div><Icon name="tag" size={20} /><span><dt>Total del pedido</dt><dd className="ok-total">{money(v.total)}</dd></span></div>
        </dl>
        <div className="ok-actions">
          <Link href="/mis-compras/" className="btn ok-primary"><Icon name="package" size={17} /> Ver mis compras</Link>
          <Link href="/tienda/" className="btn ok-secondary"><Icon name="cart" size={17} /> Seguir comprando</Link>
        </div>
      </section>
    );
  }

  return (
    <div className="co-page">
      <Stepper step={step} onBack={setStep} />
      <div className="co-layout">
        <div className="card co-main">
          {step === 1 && (
            <form onSubmit={toPago} noValidate>
              <h1 className="co-title">Datos de envío</h1>

              <fieldset className="co-sec">
                <legend>Datos del cliente</legend>
                <div className="co-grid g2">
                  <F label="Correo electrónico"><input className="co-input" value={user?.email || ''} readOnly title="Es el correo de tu cuenta: ahí te enviamos la confirmación." /></F>
                  <F label="Nombre completo" req error={errors.nombre}><input id="co-nombre" className="co-input" value={f.nombre} onChange={set('nombre')} placeholder="Ej. Juan Pérez García" autoComplete="name" maxLength={120} /></F>
                  <F label="DNI" req error={errors.dni}><input id="co-dni" className="co-input" value={f.dni} onChange={set('dni', (x) => digits(x, 8))} placeholder="12345678" inputMode="numeric" maxLength={8} /></F>
                  <F label="Teléfono" req error={errors.telefono}><input id="co-telefono" className="co-input" value={f.telefono} onChange={set('telefono', (x) => digits(x, 9))} placeholder="987654321" inputMode="numeric" autoComplete="tel" maxLength={9} /></F>
                </div>
              </fieldset>

              <section className={`co-ship ${errors.addr ? 'bad' : ''}`} aria-labelledby="co-ship-title">
                  <header className="co-ship-head">
                    <span className="co-ship-tile"><Icon name="pin" size={20} /></span>
                    <div><h2 id="co-ship-title">Dirección de envío</h2><p>¿A dónde enviamos tu pedido?</p></div>
                    {addrs?.length > 0 && <button type="button" className="co-ship-new" onClick={() => setAddrModal({})}><Icon name="plus" size={16} /> Nueva</button>}
                  </header>
                  {addrs === null ? <p className="muted co-ship-loading">Cargando direcciones…</p> : addrs.length === 0 ? (
                    <div className="co-ship-empty">
                      <Icon name="map" size={46} />
                      <p>No tienes direcciones guardadas.</p>
                      <button type="button" className="co-ship-add" onClick={() => setAddrModal({})}><Icon name="plus" size={16} /> Agregar dirección</button>
                    </div>
                  ) : (
                    <div className="co-ship-list" role="radiogroup" aria-label="Tus direcciones">
                      {addrs.map((a, idx) => (
                        <label key={a.id} className={`co-ship-card ${f.addr === a.id ? 'on' : ''}`}>
                          {/* Privacidad: el narrador la anuncia como «Dirección guardada N», sin datos personales. */}
                          <input type="radio" name="addr" className="sr-only" data-a11y={`Dirección guardada ${idx + 1}${a.predeterminada ? ', principal' : ''}`} checked={f.addr === a.id} onChange={() => { setF((s) => ({ ...s, addr: a.id })); setErrors((x) => ({ ...x, addr: undefined })); }} />
                          <span className="co-ship-check" aria-hidden="true"><Icon name="check" size={13} /></span>
                          <strong>{a.alias || 'Dirección'}{a.predeterminada && <em>Principal</em>}</strong>
                          <span><Icon name="user" size={14} /> {a.destinatario}{a.telefono_contacto ? ` · ${a.telefono_contacto}` : ''}</span>
                          <span><Icon name="pin" size={14} /> {a.direccion_linea1}</span>
                          <small>{[a.distrito, a.provincia, a.departamento].filter(Boolean).join(', ')}</small>
                          <button type="button" className="co-ship-edit" data-a11y={`Editar dirección guardada ${idx + 1}`} onClick={(e) => { e.preventDefault(); setAddrModal(a); }} aria-label={`Editar ${a.alias || 'dirección'}`} title="Editar"><Icon name="edit" size={15} /></button>
                        </label>
                      ))}
                    </div>
                  )}
                  {errors.addr && <p className="err co-ship-err" role="alert">{errors.addr}</p>}
                </section>


              {err && <p className="err" role="alert">{err}</p>}
              <div className="co-actions">
                <Link href="/carrito/" className="btn co-back"><Icon name="chevron-left" size={16} /> Volver al carrito</Link>
                <button className="btn co-next" disabled={busy}>{busy ? 'Guardando…' : <>Continuar al pago <Icon name="chevron-right" size={16} /></>}</button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={confirmar} noValidate>
              <div className="co-review">
                <Icon name="truck" size={18} />
                <span><b>{f.nombre}</b> · {f.telefono}<small>{entregaTexto}</small></span>
                <button type="button" className="link-btn" onClick={() => setStep(1)}>Cambiar</button>
              </div>

              <section className="pay-card" aria-labelledby="pay-title">
                <header className="pay-head">
                  <span className="pay-tile"><Icon name="card" size={20} /></span>
                  <div><h2 id="pay-title">Método de pago</h2><p>Elige cómo quieres pagar</p></div>
                </header>

                <div className="pay-methods" role="radiogroup" aria-label="Método de pago">
                  {PAGOS.map((p) => (
                    <button key={p.id} type="button" role="radio" data-pay={p.id} aria-checked={f.metodo_pago === p.id} className={`pay-method ${f.metodo_pago === p.id ? 'on' : ''}`}
                      onClick={() => { setF((s) => ({ ...s, metodo_pago: p.id, referencia_pago: '' })); setErrors({}); }}>
                      <Icon name={p.icon} size={22} /><span>{p.label}</span>
                    </button>
                  ))}
                </div>

                {f.metodo_pago === 'tarjeta' && (
                  <div className="pay-fields">
                    <F label="Titular de la tarjeta" req error={errors.titular} className="span">
                      <input id="pay-titular" className="co-input" value={f.titular} onChange={set('titular', onlyLetters)} placeholder="Como figura en la tarjeta" autoComplete="cc-name" maxLength={80} />
                    </F>
                    <F label="Número de tarjeta" req error={errors.tarjeta} className="span">
                      <span className="pay-card-input">
                        <input id="pay-numero" className="co-input mono" value={f.tarjeta} onChange={set('tarjeta', fmtCard)} placeholder="0000 0000 0000 0000" inputMode="numeric" autoComplete="cc-number" maxLength={23} />
                        {cardBrand(digits(f.tarjeta, 19)) && <em className="pay-brand">{cardBrand(digits(f.tarjeta, 19))}</em>}
                      </span>
                    </F>
                    <F label="Vencimiento" req error={errors.vence}>
                      <input id="pay-vence" className="co-input" value={f.vence} onChange={set('vence', fmtExp)} placeholder="MM/AA" inputMode="numeric" autoComplete="cc-exp" maxLength={5} />
                    </F>
                    <F label="CVV" req error={errors.cvv}>
                      <input id="pay-cvv" className="co-input mono" type="password" value={f.cvv} onChange={set('cvv', (x) => digits(x, 3))} placeholder="•••" inputMode="numeric" autoComplete="cc-csc" maxLength={3} />
                    </F>
                    <p className="pay-secure span"><Icon name="lock" size={14} /> No guardamos el número de tu tarjeta ni el CVV.</p>
                  </div>
                )}

                {f.metodo_pago === 'yape' && (
                  <>
                    <p className="pay-info"><Icon name="info" size={16} /> Realiza el pago por Yape o Plin y luego ingresa los datos de la operación.</p>
                    <div className="pay-fields">
                      <F label="Teléfono Yape / Plin" req error={errors.telefono_pago}>
                        <input id="pay-yape-tel" className="co-input" value={f.telefono_pago} onChange={set('telefono_pago', (x) => digits(x, 9))} placeholder="9XXXXXXXX" inputMode="numeric" autoComplete="tel" maxLength={9} />
                      </F>
                      <F label="Código de operación" req error={errors.referencia_pago}>
                        <input className="co-input pay-ref" value={f.referencia_pago} onChange={set('referencia_pago', opCode)} placeholder="Ej. 092738" inputMode="numeric" maxLength={6} />
                      </F>
                    </div>
                  </>
                )}

                {f.metodo_pago === 'transferencia' && (
                  <>
                    <p className="pay-info"><Icon name="info" size={16} /> Realiza la transferencia y agrega el número de operación.</p>
                    <div className="pay-fields">
                      <F label="Banco" req error={errors.banco}>
                        <input id="pay-banco" className="co-input" list="pay-bancos" value={f.banco} onChange={set('banco')} placeholder="Ej. BCP, Interbank, BBVA" maxLength={60} />
                        <datalist id="pay-bancos">{BANCOS.map((b) => <option key={b} value={b} />)}</datalist>
                      </F>
                      <F label="Número de operación" req error={errors.referencia_pago}>
                        <input className="co-input pay-ref" value={f.referencia_pago} onChange={set('referencia_pago', opCode)} placeholder="Ej. 009128" inputMode="numeric" maxLength={6} />
                      </F>
                    </div>
                  </>
                )}

                <div className="pay-divider" />

                <span className="pay-label">Tipo de comprobante</span>
                <div className="pay-docs" role="radiogroup" aria-label="Tipo de comprobante">
                  {[['boleta', 'file', 'Boleta'], ['factura', 'bank', 'Factura']].map(([id, ic, label]) => (
                    <button key={id} type="button" role="radio" data-doc={id} aria-checked={f.tipo_comprobante === id} className={f.tipo_comprobante === id ? 'on' : ''}
                      onClick={() => setF((s) => ({ ...s, tipo_comprobante: id }))}><Icon name={ic} size={15} /> {label}</button>
                  ))}
                </div>
                {f.tipo_comprobante === 'factura' && (
                  <div className="pay-fields">
                    <F label="RUC" req error={errors.ruc}><input id="pay-ruc" className="co-input" value={f.ruc} onChange={set('ruc', (x) => digits(x, 11))} placeholder="20123456789" inputMode="numeric" /></F>
                    <F label="Razón social" req error={errors.razon_social}><input id="pay-razon" className="co-input" value={f.razon_social} onChange={set('razon_social')} maxLength={150} /></F>
                  </div>
                )}

                <F label="Comentario de entrega (opcional)" className="pay-notes">
                  <textarea className="co-input" rows={3} value={f.notas} onChange={set('notas')} maxLength={500} placeholder="Referencias, instrucciones especiales, etc." />
                </F>
              </section>
              {err && <p className="err" role="alert">{err}</p>}
              <div className="co-actions">
                <button type="button" className="btn co-back" onClick={() => setStep(1)}><Icon name="chevron-left" size={16} /> Volver</button>
                <button className="btn co-next" disabled={busy}>{busy ? 'Procesando…' : <>Confirmar pedido · {money(cartSubtotal + ship)}</>}</button>
              </div>
            </form>
          )}

        </div>

        <Summary items={items} subtotal={subtotal} ship={ship} step={step} zone={zone} />
      </div>
      {addrModal && (
        <AddressForm initial={addrModal.id ? addrModal : undefined}
          defaults={{ destinatario: f.nombre.trim(), telefono_contacto: f.telefono, predeterminada: !addrs?.length }}
          onClose={() => setAddrModal(null)}
          onSaved={(a) => {
            setAddrModal(null);
            // La dirección nueva (o editada) queda elegida para este pedido.
            setAddrs((list) => [a, ...(list || []).filter((x) => x.id !== a.id)].map((x) => (a.predeterminada && x.id !== a.id ? { ...x, predeterminada: false } : x)));
            setF((s) => ({ ...s, addr: a.id }));
            setErrors((x) => ({ ...x, addr: undefined }));
            notify('Dirección guardada.');
          }} />
      )}
    </div>
  );
}

export default function Page() { return <Guard><Checkout /></Guard>; }
