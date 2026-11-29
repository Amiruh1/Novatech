'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Field from '@/components/Field';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';

// Destino del enlace que llega en el correo de recuperación (?email=...&code=...).
// RF-04: código + nueva contraseña + confirmación; al terminar vuelve al login (sin iniciar sesión).
const otp = (v) => String(v || '').toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);

export default function ResetPassword() {
  const { notify, setAuthOpen } = useApp();
  const [f, setF] = useState({ email: '', code: '', password: '', confirmacion: '' });
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => { const q = new URLSearchParams(window.location.search); setF((s) => ({ ...s, email: q.get('email') || '', code: otp(q.get('code')) })); }, []);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password !== f.confirmacion) { setErr('Las contraseñas no coinciden.'); return; }
    try { await api('/auth/reset-password', { method: 'POST', body: f }); setDone(true); notify('Contraseña actualizada.'); } catch (ex) { setErr(ex.message); }
  };
  if (done) return <div className="empty"><h1>¡Listo!</h1><p>Tu contraseña fue actualizada. Ya puedes iniciar sesión.</p><button className="btn btn-primary" onClick={() => setAuthOpen('login')}>Ingresar</button></div>;
  return (
    <form className="card" style={{ maxWidth: 420, margin: '0 auto' }} onSubmit={submit}>
      <h1>Nueva contraseña</h1>
      <Field label="Correo"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Código de 6 caracteres"><input className="input" required minLength={6} maxLength={6} autoCapitalize="characters" spellCheck={false} placeholder="ABC234"
        style={{ fontFamily: 'Consolas, monospace', letterSpacing: '.3em', fontWeight: 700 }} value={f.code} onChange={(e) => setF({ ...f, code: otp(e.target.value) })} /></Field>
      <Field label="Nueva contraseña" hint="8 a 64 caracteres."><input className="input" type="password" required minLength={8} maxLength={64} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
      <Field label="Confirmar contraseña"><input className="input" type="password" required minLength={8} maxLength={64} value={f.confirmacion} onChange={(e) => setF({ ...f, confirmacion: e.target.value })} autoComplete="new-password" /></Field>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn btn-primary" style={{ width: '100%' }}>Cambiar contraseña</button>
      <p className="muted"><Link href="/">Volver a la tienda</Link></p>
    </form>
  );
}
