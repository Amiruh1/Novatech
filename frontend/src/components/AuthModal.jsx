'use client';
import { useEffect, useRef, useState } from 'react';
import { lockScroll } from '@/lib/scrollLock';
import { useApp } from '@/context/AppContext';
import { useA11y } from '@/context/A11yContext';
import { useNovaChat } from '@/context/NovaChatContext';
import { useRouter } from 'next/navigation';import { api } from '@/lib/api';
import { asset } from '@/lib/storeData';
import Astronaut from './Astronaut';
import GoogleButton, { googleEnabled } from './GoogleButton';
import Icon from './Icon';
// Reglas del número según el documento (las mismas que valida el backend).
import { DOCS, docValid } from '@/lib/docs';

const CAPTIONS = {
  login: '¡Hola! Soy Nova. Te acompaño a tu cuenta.',
  register: '¡Bienvenido a bordo! Crea tu cuenta en segundos.',
  forgot: 'Tranquilo, recuperamos tu acceso juntos.',
  verify: '¡Revisa tu correo! Te envié un código 📬',
  empresa: 'Acceso para el equipo de NovaTech 🛰️',
  shy: 'No miro tu contraseña 🙈',
  peek: '¡Ups! Ahora sí la veo 👀',
  error: 'Algo no cuadra… revisa tus datos.',
};

function TextField({ id, label, icon, error, onFocusField, onBlurField, ...input }) {
  return (
    <div className="af-field">
      <label htmlFor={id}>{label}</label>
      <div className={`af-input ${error ? 'invalid' : ''}`}>
        {icon && <Icon name={icon} size={18} />}
        <input id={id} {...input} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined}
          onFocus={() => onFocusField?.(id)} onBlur={() => onBlurField?.(id)} />
      </div>
      {error && <span className="af-hint is-error" id={`${id}-err`}>{error}</span>}
    </div>
  );
}

export default function AuthModal() {
  const { authOpen, setAuthOpen, login, register, verifyRegister, resendRegister, loginWithGoogle, notify } = useApp();
  const a11y = useA11y();
  const chat = useNovaChat();
  const router = useRouter();  const [cooldown, setCooldown] = useState(0); // segundos para poder reenviar el código
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);
  const [f, setF] = useState({ tipo_documento: 'DNI' });
  const [docTouched, setDocTouched] = useState(false);
  const doc = DOCS[f.tipo_documento] || DOCS.DNI;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1); // registro y recuperación: 1 datos / pedir código, 2 escribir el código
  const [showPass, setShowPass] = useState(false);
  const [focus, setFocus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [modo, setModo] = useState('cliente'); // RF-08: 'cliente' o 'empresa' (modo elevado del backoffice)
  const dialogRef = useRef(null);
  const lastFocus = useRef(null);

  const close = () => setAuthOpen(null);

  // Al abrir: recordar el foco, enfocar el primer campo, bloquear el scroll; Escape y Tab dentro del modal.
  useEffect(() => {
    if (!authOpen) return;
    lastFocus.current = document.activeElement;
    const unlock = lockScroll(); // también en el iPhone: la página de atrás no se mueve
    const t = setTimeout(() => dialogRef.current?.querySelector('input')?.focus(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); setAuthOpen(null); }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const els = [...dialogRef.current.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
      if (!els.length) return;
      if (e.shiftKey && document.activeElement === els[0]) { e.preventDefault(); els[els.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === els[els.length - 1]) { e.preventDefault(); els[0].focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t); document.removeEventListener('keydown', onKey); unlock(); lastFocus.current?.focus?.({ preventScroll: true });
      // Al cerrar no se conserva la contraseña ni el código.
      setF((s) => ({ ...s, password: '', password2: '', code: '' })); setShowPass(false); setModo('cliente'); setFailed(false); setErr(''); setFocus(null);
    };
  }, [authOpen, setAuthOpen]);

  if (!authOpen) return null;
  const set = (k) => (e) => { setFailed(false); setF((s) => ({ ...s, [k]: e.target.value })); };
  const go = (mode) => { setErr(''); setStep(1); setShowPass(false); setFailed(false); setF((s) => ({ ...s, password: '', password2: '', code: '' })); setAuthOpen(mode); };
  const needsConfirm = (authOpen === 'register' && step === 1) || (authOpen === 'forgot' && step === 2);

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setFailed(false);
    if (authOpen === 'register' && step === 1 && !docValid(f.tipo_documento, f.numero_documento)) {
      // El aviso se muestra bajo el campo; se lleva el cursor ahí.
      setDocTouched(true); document.getElementById('af-doc')?.focus(); return;
    }
    if (needsConfirm && f.password !== f.password2) { setErr('Las contraseñas no coinciden.'); setFailed(true); document.getElementById('af-pass2')?.focus(); return; }
    setBusy(true);
    try {
      if (authOpen === 'login') await login(f.email || '', f.password || '', modo);
      else if (authOpen === 'register' && step === 1) {
        // Con el narrador activo (persona con discapacidad visual): la cuenta se activa al instante, sin código.
        const accesible = !!a11y?.narratorLive;
        // 1) se valida todo y se envía el código al correo (la cuenta aún no existe)
        const r = await register({ ...f, confirmacion: f.password2, password2: undefined, ...(accesible && { accesible: true }) });
        if (r.token) {
          const next = chat?.takeAfterLogin?.();
          const where = { '/carrito/': 'a tu carrito', '/checkout/': 'a finalizar la compra', '/mis-compras/': 'a tus pedidos', '/favoritos/': 'a tus favoritos', '/configuracion/': 'a tu cuenta' }[next];
          setF({ tipo_documento: 'DNI' }); setStep(1);
          // Se narra primero y luego se navega (cambiar de página corta la voz).
          await a11y?.say(`Listo, ${f.nombre.split(' ')[0]}. Tu cuenta fue creada y activada, y ya iniciaste sesión.${where ? ` Te llevo ${where}.` : ''}`, 'manual');
          if (next) router.push(next);
          return;
        }
        setF((s) => ({ ...s, code: '' })); setStep(2); setCooldown(60);
        notify(`Te enviamos un código a ${f.email}.`);
        // Se narra el envío del código (si el narrador está activo).
        if (a11y?.narratorLive) a11y.say(`Te enviamos un código de 6 caracteres a tu correo. Escríbelo en el campo Código de verificación y pulsa Enter.`, 'manual');
        setTimeout(() => document.getElementById('af-regcode')?.focus(), 50);
      }
      else if (authOpen === 'register') {
        // 2) código correcto → cuenta creada; como indica la HU-001, el modal vuelve al login.
        await verifyRegister(f.email, f.code || '');
        notify('¡Cuenta creada! Te enviamos un correo de bienvenida. Ya puedes iniciar sesión.');
        go('login');
      }
      else if (step === 1) { await api('/auth/forgot-password', { method: 'POST', body: { email: f.email } }); setStep(2); notify('Si el correo está registrado, te enviamos un código.'); }
      else { await api('/auth/reset-password', { method: 'POST', body: { email: f.email, code: f.code, password: f.password, confirmacion: f.password2 } }); notify('Contraseña actualizada. Ya puedes ingresar.'); go('login'); }
    } catch (ex) { setErr(ex.message); setFailed(true); } finally { setBusy(false); }
  };

  const resend = async () => {
    setErr(''); setBusy(true);
    try { await resendRegister(f.email); setCooldown(60); notify('Te enviamos un nuevo código.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  const google = async (credential) => {
    setErr(''); setBusy(true);
    try { await loginWithGoogle(credential); } catch (ex) { setErr(ex.message); setFailed(true); } finally { setBusy(false); }
  };

  // Estado del astronauta: se tapa al escribir la contraseña y abre los ojos si la muestras.
  // (sigue tapado si ya escribiste la contraseña y pulsas el ojo o el botón de enviar)
  const onPass = focus === 'af-pass' || (Boolean(f.password) && !focus);
  const isForgot = authOpen === 'forgot';
  const regCode = authOpen === 'register' && step === 2; // registro: paso de verificar el código
  const mood = failed ? 'error' : onPass ? (showPass ? 'peek' : 'shy') : 'idle';
  const typed = focus === 'af-email' ? (f.email || '') : focus === 'af-nombre' ? (f.nombre || '') : '';
  const look = focus === 'af-email' || focus === 'af-nombre' ? Math.min(typed.length, 28) / 14 - 1 : 0;
  const empresa = authOpen === 'login' && modo === 'empresa';
  const caption = mood === 'idle' ? CAPTIONS[regCode ? 'verify' : empresa ? 'empresa' : authOpen] : CAPTIONS[mood];

  const title = empresa ? 'Acceso empresa' : authOpen === 'login' ? 'Iniciar sesión' : regCode ? 'Verifica tu correo' : authOpen === 'register' ? 'Crear cuenta' : 'Recuperar contraseña';
  const showPassword = authOpen === 'login' || (authOpen === 'register' && step === 1) || (isForgot && step === 2);
  // RF-03: código de 6 caracteres en mayúsculas sin O, 0, I ni 1 (lo demás se descarta al escribir).
  const otp6 = (k) => (e) => { setFailed(false); setF((s) => ({ ...s, [k]: e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6) })); };

  return (
    // Solo se cierra con la X o con Escape: un clic fuera no borra lo que el usuario estaba escribiendo.
    <div className="auth-overlay">
      <div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" ref={dialogRef}>
        <button className="auth-close" onClick={close} aria-label="Cerrar"><Icon name="x" size={18} /></button>
        <aside className="auth-space" aria-hidden="true">
          <div className="auth-brand">
            <img src={asset('/brand/logo-mark.png')} alt="" width="40" height="38" />
            <span>NOVA<b>TECH</b></span>
          </div>
          <span className="auth-planet" />
          <div className="auth-astro"><Astronaut mood={mood} look={look} /></div>
          <p className="auth-caption">{caption}</p>
        </aside>

        <div className="auth-panel">

          {isForgot ? (
            <button className="auth-back link-btn" onClick={() => go('login')}><Icon name="chevron-left" size={16} /> Volver a iniciar sesión</button>
          ) : (
            <div className="auth-tabs" role="tablist" aria-label="Acceso">
              <button role="tab" aria-selected={authOpen === 'login'} className={authOpen === 'login' ? 'on' : ''} onClick={() => go('login')}>Iniciar sesión</button>
              <button role="tab" aria-selected={authOpen === 'register'} className={authOpen === 'register' ? 'on' : ''} onClick={() => go('register')}>Crear cuenta</button>
            </div>
          )}

          <div className="auth-title-row">
            <h2 id="auth-title" className="auth-title">{title}</h2>
            {/* Selector compacto de rol: un toque cambia entre Cliente y Empresa. */}
            {authOpen === 'login' && (
              <div className="af-mode" role="radiogroup" aria-label="Tipo de acceso">
                {[['cliente', 'user', 'Cliente'], ['empresa', 'briefcase', 'Empresa']].map(([k, ic, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={modo === k} className={modo === k ? 'on' : ''}
                    aria-label={k === 'empresa' ? 'Acceso empresa' : 'Cliente'} onClick={() => { setModo(k); setErr(''); setFailed(false); }}>
                    <Icon name={ic} size={13} /> {l}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="auth-sub muted">
            {authOpen === 'login' && (empresa ? 'Solo para administradores: ingresa al panel de gestión de NovaTech.' : 'Ingresa para ver tus compras, favoritos y pagar más rápido.')}
            {authOpen === 'register' && !regCode && 'Guarda tus favoritos y sigue tus pedidos. Te enviaremos un código para verificar tu correo.'}
            {regCode && <>Escribe el código de 6 caracteres que enviamos a <b>{f.email}</b>. Vence en 10 minutos.</>}
            {isForgot && (step === 1 ? 'Te enviaremos un código de 6 caracteres a tu correo (válido por 15 minutos).' : 'Escribe el código que te enviamos y tu nueva contraseña.')}
          </p>

          <form onSubmit={submit} noValidate={false}>
            {regCode && (
              <>
                <TextField id="af-regcode" className="af-otp" label="Código de verificación" icon="lock" required minLength={6} maxLength={6} autoCapitalize="characters" spellCheck={false}
                  value={f.code || ''} onChange={otp6('code')} autoComplete="one-time-code" placeholder="ABC234" onFocusField={setFocus} onBlurField={() => setFocus(null)} />
                <div className="af-otp-actions">
                  <button type="button" className="link-btn" onClick={resend} disabled={busy || cooldown > 0}>
                    {cooldown > 0 ? `Reenviar código en ${cooldown} s` : 'Reenviar código'}
                  </button>
                  <button type="button" className="link-btn" onClick={() => { setStep(1); setErr(''); }}>Cambiar mis datos</button>
                </div>
                <p className="af-hint">¿No lo ves? Revisa la carpeta de spam o promociones.</p>
              </>
            )}
            {authOpen === 'register' && !regCode && (
              <TextField id="af-nombre" label="Nombre completo" icon="user" required value={f.nombre || ''} onChange={set('nombre')} autoComplete="name" onFocusField={setFocus} onBlurField={() => setFocus(null)} />
            )}
            {!regCode && <TextField id="af-email" label="Correo" icon="mail" type="email" required value={f.email || ''} onChange={set('email')} autoComplete="email" placeholder="tucorreo@ejemplo.com" onFocusField={setFocus} onBlurField={() => setFocus(null)} />}
            {authOpen === 'register' && !regCode && (
              <div className="af-row">
                <div className="af-field af-doc-type">
                  <label htmlFor="af-tipo">Documento</label>
                  <div className="af-input"><select id="af-tipo" value={f.tipo_documento} onChange={(e) => { setDocTouched(false); setF((s) => ({ ...s, tipo_documento: e.target.value, numero_documento: '' })); }}><option>DNI</option><option>RUC</option><option>CE</option><option>PASAPORTE</option></select></div>
                </div>
                {/* DNI y RUC: solo números; CE y pasaporte: letras y números. Lo demás se descarta al escribir. */}
                <TextField id="af-doc" label="Número" required value={f.numero_documento || ''} maxLength={doc.len}
                  onChange={(e) => { setFailed(false); const v = e.target.value.replace(doc.digits ? /\D/g : /[^a-zA-Z0-9]/g, '').slice(0, doc.len); setF((s) => ({ ...s, numero_documento: v })); }}
                  inputMode={doc.digits ? 'numeric' : 'text'} placeholder={doc.digits ? `${doc.len} dígitos` : ''}
                  error={docTouched && !docValid(f.tipo_documento, f.numero_documento || '') ? doc.msg : ''}
                  onFocusField={setFocus} onBlurField={() => { setFocus(null); setDocTouched(true); }} />
              </div>
            )}
            {isForgot && step === 2 && (
              <TextField id="af-code" className="af-otp" label="Código de 6 caracteres (revisa tu correo)" icon="lock" required minLength={6} maxLength={6} autoCapitalize="characters" spellCheck={false} placeholder="ABC234" value={f.code || ''} onChange={otp6('code')} autoComplete="one-time-code" onFocusField={setFocus} onBlurField={() => setFocus(null)} />
            )}
            {showPassword && (
              <div className="af-field">
                <label htmlFor="af-pass">{isForgot ? 'Nueva contraseña' : 'Contraseña'}</label>
                <div className="af-input">
                  <Icon name="lock" size={18} />
                  <input id="af-pass" type={showPass ? 'text' : 'password'} required minLength={authOpen === 'login' ? 1 : 8} maxLength={64}
                    value={f.password || ''} onChange={set('password')} autoComplete={authOpen === 'login' ? 'current-password' : 'new-password'}
                    onFocus={() => setFocus('af-pass')} onBlur={() => setFocus(null)} />
                  <button type="button" className="af-eye" onClick={() => setShowPass((v) => !v)} aria-pressed={showPass}
                    aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    <Icon name={showPass ? 'eye' : 'eye-off'} size={18} />
                  </button>
                </div>
                {authOpen !== 'login' && <span className="af-hint">Entre 8 y 64 caracteres.</span>}
              </div>
            )}
            {needsConfirm && (
              <TextField id="af-pass2" label="Confirmar contraseña" icon="lock" type={showPass ? 'text' : 'password'} required minLength={8} maxLength={64}
                value={f.password2 || ''} onChange={set('password2')} autoComplete="new-password"
                error={f.password2 && f.password !== f.password2 ? 'Las contraseñas no coinciden.' : ''}
                onFocusField={() => setFocus('af-pass')} onBlurField={() => setFocus(null)} />
            )}

            {authOpen === 'login' && !empresa && <button type="button" className="link-btn af-forgot" onClick={() => go('forgot')}>¿Olvidaste tu contraseña?</button>}
            {err && <p className="err" role="alert">{err}</p>}

            <button className="btn btn-primary af-submit" disabled={busy}>
              {busy ? <><span className="spinner" aria-hidden="true" /> Procesando…</> : isForgot ? (step === 1 ? 'Enviar código' : 'Cambiar contraseña') : regCode ? 'Verificar y crear cuenta' : authOpen === 'register' ? 'Enviar código' : empresa ? 'Ingresar al panel' : title}
              {!busy && <Icon name="arrow-right" size={17} />}
            </button>
          </form>

          {!isForgot && !regCode && !empresa && googleEnabled && (
            <>
              <div className="af-divider"><span>o continúa con</span></div>
              <GoogleButton onCredential={google} onError={setErr} />
            </>
          )}

          {!isForgot && !empresa && (
            <p className="af-switch muted">
              {authOpen === 'login'
                ? <>¿No tienes cuenta? <button className="link-btn" onClick={() => go('register')}>Créala gratis</button></>
                : <>¿Ya tienes cuenta? <button className="link-btn" onClick={() => go('login')}>Inicia sesión</button></>}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
