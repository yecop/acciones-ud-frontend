/** Correo, experiencia, riesgo y autorización (solo los datos que vengan). */
export function resumenCliente(c) {
  const partes = [c.correo];
  if (c.nivelExperiencia) partes.push(`Experiencia ${String(c.nivelExperiencia).toLowerCase()}`);
  if (c.nivelRiesgo) partes.push(`Riesgo ${String(c.nivelRiesgo).toLowerCase()}`);
  if (typeof c.operaEnNombre === "boolean")
    partes.push(c.operaEnNombre ? "Autorizó operar a su nombre" : "No autorizó operar a su nombre");
  return partes.filter(Boolean).join(" · ");
}
