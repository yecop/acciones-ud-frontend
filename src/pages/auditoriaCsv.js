export function descargarEventosCsv(eventos) {
  const columnas = ["Fecha", "Tipo", "Actor", "Referencia", "Trace ID"];
  const filas = eventos.map(({ fecha, tipo, actorId, referenciaId, traceId }) => [
    fecha,
    tipo,
    actorId,
    referenciaId,
    traceId,
  ]);
  const escapar = (valor) => {
    const texto = String(valor ?? "");
    // Evita fórmulas si una referencia introducida por un usuario se abre en una hoja de cálculo.
    const seguro = /^[\t\r\n]|^\s*[=+@-]/.test(texto) ? "'" + texto : texto;
    return '"' + seguro.replaceAll('"', '""') + '"';
  };
  const csv = [columnas, ...filas].map((fila) => fila.map(escapar).join(",")).join("\r\n");
  const enlace = document.createElement("a");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  enlace.href = url;
  enlace.download = "auditoria-eventos.csv";
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
