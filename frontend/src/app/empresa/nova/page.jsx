'use client';
// Preguntas que Nova no supo responder: muestran qué buscan los clientes y qué falta en el catálogo o en
// las guías. Se guardan sin datos personales (correos y números largos ocultos) y sin decir quién preguntó.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { PageHead, Empty, Pill, SearchBox, Chips, IconBtn, ConfirmModal } from '@/components/admin';
import Icon from '@/components/Icon';

const TONO = { no_entendido: 'bad', sin_resultados: 'gold', categoria_vacia: 'info', no_encontrado: 'gold', sin_dato: 'muted' };
const pad = (n) => String(n).padStart(2, '0');
const cuando = (iso) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export default function PreguntasNova() {
  const { notify } = useApp();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(() => api('/admin/nova/preguntas').then((r) => setRows(r.preguntas)).catch((e) => notify(e.message, 'error')), [notify]);
  useEffect(() => { load(); }, [load]);

  const all = rows || [];
  const count = (f) => all.filter((r) => (f === 'pendientes' ? !r.resuelta : f === 'resueltas' ? r.resuelta : true)).length;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter((r) => (filtro === 'pendientes' ? !r.resuelta : filtro === 'resueltas' ? r.resuelta : true) && (!t || r.texto.toLowerCase().includes(t)));
  }, [all, q, filtro]);

  const toggle = async (r) => {
    try {
      await api(`/admin/nova/preguntas/${r.id}`, { method: 'PATCH', body: { resuelta: !r.resuelta } });
      setRows((list) => list.map((x) => (x.id === r.id ? { ...x, resuelta: !r.resuelta } : x)));
      notify(r.resuelta ? 'Marcada como pendiente.' : 'Marcada como resuelta.');
    } catch (e) { notify(e.message, 'error'); }
  };
  const remove = async (r) => {
    try { await api(`/admin/nova/preguntas/${r.id}`, { method: 'DELETE' }); setRows((list) => list.filter((x) => x.id !== r.id)); notify('Pregunta eliminada.'); }
    catch (e) { notify(e.message, 'error'); } finally { setToDelete(null); }
  };

  return (
    <>
      <PageHead title="Preguntas a Nova" subtitle={`Lo que los clientes preguntaron y Nova no supo responder · ${count('pendientes')} pendiente${count('pendientes') === 1 ? '' : 's'}`}>
        <button className="btn" onClick={load}><Icon name="refresh" size={16} /> Actualizar</button>
      </PageHead>

      <p className="nq-help"><Icon name="info" size={16} /> Úsalas para decidir qué productos o categorías agregar. Si una pregunta ya se puede responder (por ejemplo, porque agregaste ese producto), márcala como resuelta: vuelve a pendiente si alguien la repite.</p>

      <div className="adm-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Buscar en las preguntas" />
        <Chips label="Filtrar preguntas" value={filtro} onChange={setFiltro}
          options={[['pendientes', 'Pendientes', count('pendientes')], ['resueltas', 'Resueltas', count('resueltas')], ['todas', 'Todas', all.length]]} />
      </div>

      <div className="card adm-card">
        {rows === null ? <p className="muted" style={{ padding: 20 }}>Cargando…</p> : !list.length ? (
          <Empty icon="sparkle" title={filtro === 'pendientes' ? 'Sin preguntas pendientes' : 'Sin preguntas'} text="Cuando Nova no sepa responder algo, la pregunta aparecerá aquí, agrupada con las que sean iguales." />
        ) : (
          <div className="table-wrap"><table className="db-table">
            <thead><tr><th>Pregunta</th><th className="right">Veces</th><th>Última vez</th><th>Motivo</th><th className="right">Acciones</th></tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id} className={r.resuelta ? 'nq-done' : ''}>
                <td className="nq-text">«{r.texto}»{r.resuelta && <small>Resuelta</small>}</td>
                <td className="right"><b>{r.veces}</b></td>
                <td className="nq-when">{cuando(r.ultima_vez)}</td>
                <td><Pill tone={TONO[r.motivo] || 'muted'}>{r.motivo_texto}</Pill></td>
                <td className="right"><div className="adm-actions">
                  <IconBtn icon={r.resuelta ? 'refresh' : 'check'} label={r.resuelta ? `Marcar como pendiente: ${r.texto}` : `Marcar como resuelta: ${r.texto}`} onClick={() => toggle(r)} />
                  <IconBtn icon="trash" tone="danger" label={`Eliminar: ${r.texto}`} onClick={() => setToDelete(r)} />
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      {toDelete && <ConfirmModal title="Eliminar pregunta" text={`¿Eliminar «${toDelete.texto}»? Si alguien la vuelve a hacer, aparecerá de nuevo.`} onCancel={() => setToDelete(null)} onConfirm={() => remove(toDelete)} />}
    </>
  );
}
