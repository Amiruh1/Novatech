// Reglas de documento de identidad (las mismas que valida el backend). Las usan el registro y "Mi perfil".
export const DOCS = {
  DNI: { len: 8, digits: true, msg: 'El DNI debe tener 8 dígitos.', hint: '8 dígitos numéricos' },
  RUC: { len: 11, digits: true, msg: 'El RUC debe tener 11 dígitos.', hint: '11 dígitos numéricos' },
  CE: { min: 8, len: 12, digits: false, msg: 'El CE debe tener entre 8 y 12 caracteres.', hint: 'Entre 8 y 12 caracteres' },
  PASAPORTE: { min: 6, len: 12, digits: false, msg: 'El pasaporte debe tener entre 6 y 12 caracteres.', hint: 'Entre 6 y 12 caracteres' },
};
export const docValid = (tipo, n = '') => { const d = DOCS[tipo] || DOCS.DNI; return d.digits ? n.length === d.len : n.length >= d.min && n.length <= d.len; };
/** Limpia lo tecleado según el tipo: solo dígitos para DNI/RUC, y el largo máximo. */
export const docClean = (tipo, v = '') => { const d = DOCS[tipo] || DOCS.DNI; return (d.digits ? v.replace(/\D/g, '') : v.replace(/\s/g, '')).slice(0, d.len); };
