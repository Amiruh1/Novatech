export default function Field({ label, children, hint }) {
  return <div className="field"><label>{label}</label>{children}{hint && <span className="muted" style={{ fontSize: 12 }}>{hint}</span>}</div>;
}
