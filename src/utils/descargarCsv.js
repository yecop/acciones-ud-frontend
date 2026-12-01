function celdaCsv(valor) {
  const texto = String(valor ?? "");
  // Los textos del servidor pueden incluir referencias introducidas por usuarios.
  const numerico = /^-?\d+(\.\d+)?$/.test(texto);
  const seguro = !numerico && /^[\t\r\n]|^\s*[=+@-]/.test(texto) ? "'" + texto : texto;
  return '"' + seguro.replaceAll('"', '""') + '"';
}

export function descargarCsv(nombre, columnas, filas) {
  const csv = [columnas, ...filas].map((fila) => fila.map(celdaCsv).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
