import { Children, cloneElement, isValidElement, useId } from 'react';
// Campo con etiqueta enlazada al control (WCAG 1.3.1 / 3.3.2): el lector de pantalla lee la etiqueta
// al llegar al campo y el texto de ayuda queda asociado con aria-describedby.
export default function Field({ label, children, hint }) {
  const uid = useId();
  const kids = Children.toArray(children);
  const i = kids.findIndex((c) => isValidElement(c) && typeof c.type === 'string' && ['input', 'select', 'textarea'].includes(c.type));
  const id = i >= 0 ? (kids[i].props.id || `f${uid}`) : undefined;
  const hintId = hint ? `h${uid}` : undefined;
  if (i >= 0) kids[i] = cloneElement(kids[i], { id, ...(hintId && { 'aria-describedby': [kids[i].props['aria-describedby'], hintId].filter(Boolean).join(' ') }) });
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {kids}
      {hint && <span id={hintId} className="muted" style={{ fontSize: 12 }}>{hint}</span>}
    </div>
  );
}
