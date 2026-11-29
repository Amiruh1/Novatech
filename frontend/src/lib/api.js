const BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
export const TOKEN_KEY = 'nt_token';

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} };

export class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

export async function api(path, { method = 'GET', body, query } = {}) {
  const qs = query ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null)).toString() : '';
  const token = getToken();
  let res;
  try {
    res = await fetch(`${BASE}${path}${qs}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) window.dispatchEvent(new Event('nt-unauthorized'));
    throw new ApiError(res.status, data.message || 'Ocurrió un error.', data);
  }
  return data;
}

// Subida directa a S3 (o MinIO en local) con POST prefirmado.
export async function uploadImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new ApiError(400, 'Solo JPG, PNG o WebP.');
  if (file.size > 5 * 1024 * 1024) throw new ApiError(400, 'La imagen no puede superar 5 MB.');
  const p = await api('/uploads/presign', { method: 'POST', body: { contentType: file.type } });
  const fd = new FormData();
  Object.entries(p.fields).forEach(([k, v]) => fd.append(k, v));
  fd.append('file', file); // el archivo debe ir al final
  const r = await fetch(p.url, { method: 'POST', body: fd });
  if (!r.ok) throw new ApiError(r.status, 'No se pudo subir la imagen al bucket.');
  return p.publicUrl;
}
