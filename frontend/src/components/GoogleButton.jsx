'use client';
import { useEffect, useRef } from 'react';

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
let scriptPromise;
const loadScript = () => (scriptPromise ||= new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = resolve; s.onerror = () => { scriptPromise = null; reject(); };
  document.head.appendChild(s);
}));

export const googleEnabled = Boolean(CLIENT_ID);

/** Botón oficial "Continuar con Google". Solo se muestra si NEXT_PUBLIC_GOOGLE_CLIENT_ID está configurado. */
export default function GoogleButton({ onCredential, onError }) {
  const ref = useRef(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID) return;
    let alive = true;
    loadScript().then(() => {
      if (!alive || !ref.current) return;
      window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => cb.current(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'es', width: ref.current.clientWidth || 320 });
    }).catch(() => onError?.('No se pudo cargar el inicio de sesión con Google.'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!CLIENT_ID) return null;
  return <div ref={ref} className="google-btn" />;
}
