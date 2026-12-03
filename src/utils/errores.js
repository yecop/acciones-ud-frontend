const SIN_ENDPOINT = [404, 405, 501];

/**
 * Mensaje para una consulta que falló al cargar una pantalla. Si el servidor no tiene la ruta
 * (404, 405 o 501), la pantalla avisa que la consulta aún no está disponible en vez de mostrar un
 * error genérico.
 */
export function mensajeConsulta(error, porDefecto) {
  if (SIN_ENDPOINT.includes(error?.status)) {
    return "Esta consulta aún no está disponible en el servidor.";
  }
  return error?.mensajeUsuario ?? porDefecto;
}
