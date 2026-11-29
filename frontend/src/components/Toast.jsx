'use client';
import { useApp } from '@/context/AppContext';
export default function Toast() {
  const { toast } = useApp();
  return toast ? <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status" aria-live="polite">{toast.message}</div> : null;
}
