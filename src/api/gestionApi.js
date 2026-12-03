import { http } from "./http.js";

/*
 * Administración contra el backend real. Las pantallas conservan su modelo (un horario con
 * feriados, un reparto de comisión, un usuario con rol y certificación, una restricción con
 * caso); aquí se traduce a las rutas del backend:
 *   - horarios: GET /mercados + PUT /admin/mercados/{codigo}/horario y POST .../feriados
 *   - reparto: PUT /admin/parametros/{clave} (comision.reparto.plataforma y .comisionista)
 *   - usuarios: GET /admin/usuarios, PUT /admin/usuarios/{id}/rol y
 *     PUT /admin/comisionistas/{id}/certificacion
 *   - restricciones: GET /restricciones, POST y DELETE bajo /admin/mercados/{codigo}/restricciones
 */
const enc = encodeURIComponent;
const CLAVE_PLATAFORMA = "comision.reparto.plataforma";
const CLAVE_COMISIONISTA = "comision.reparto.comisionista";
const aHora = (hora) => String(hora).slice(0, 5);
const rolUi = (rol) => (rol === "ADMIN" ? "ADMINISTRADOR" : rol);
const rolBackend = (rol) => (rol === "ADMINISTRADOR" ? "ADMIN" : rol);
const porcentaje = (numero) => Number(numero).toFixed(2);
const hoy = () => new Date().toISOString().slice(0, 10);
const enUnAnio = () => {
  const fecha = new Date();
  fecha.setUTCFullYear(fecha.getUTCFullYear() + 1);
  return fecha.toISOString().slice(0, 10);
};

export const listarHorarios = async (opciones) =>
  (await http.get("/mercados", opciones)).map((mercado) => ({
    ...mercado,
    horaApertura: aHora(mercado.horaApertura),
    horaCierre: aHora(mercado.horaCierre),
    feriados: [],
  }));

/** Guarda el horario y agrega los feriados indicados (el backend no los lista ni los reemplaza). */
export async function actualizarHorario(codigo, datos, opciones) {
  const mercado = (await listarHorarios(opciones)).find((item) => item.codigo === codigo);
  const base = `/admin/mercados/${enc(codigo)}`;
  const { horaApertura, horaCierre, feriados = [] } = datos;
  await http.put(
    `${base}/horario`,
    { zonaHoraria: mercado?.zonaHoraria, horaApertura, horaCierre },
    opciones
  );
  for (const fecha of feriados) {
    await http.post(`${base}/feriados`, { fecha, descripcion: "Feriado" }, opciones);
  }
  return { ...mercado, codigo, horaApertura, horaCierre, feriados };
}

export async function listarUsuarios(opciones) {
  const usuarios = await http.get("/admin/usuarios", opciones);
  return usuarios.map((usuario) => ({ ...usuario, rol: rolUi(usuario.rol) }));
}

/**
 * Certifica (solo si `datos.certificar`) y asigna el rol: el backend exige la certificación antes
 * del rol. La certificación no se vuelve a enviar en cada guardado para no reiniciar su vigencia.
 */
export async function actualizarUsuario(id, datos, opciones) {
  const ruta = enc(id);
  if (datos.certificar) {
    await http.put(
      `/admin/comisionistas/${ruta}/certificacion`,
      {
        numeroLicencia: datos.numeroLicencia,
        entidadCertificadora: datos.entidadCertificadora,
        certificadoDesde: hoy(),
        certificadoHasta: enUnAnio(),
        activo: Boolean(datos.certificado),
      },
      opciones
    );
  }
  await http.put(`/admin/usuarios/${ruta}/rol`, { rol: rolBackend(datos.rol) }, opciones);
  return (await listarUsuarios(opciones)).find((usuario) => usuario.id === id);
}

export async function obtenerParametros(opciones) {
  const parametros = await http.get("/admin/parametros", opciones);
  const valor = (clave) => Number(parametros.find((item) => item.clave === clave)?.valor);
  return {
    porcentajePlataforma: valor(CLAVE_PLATAFORMA),
    porcentajeComisionista: valor(CLAVE_COMISIONISTA),
  };
}

const guardarParametro = (clave, valor, opciones) =>
  http.put(`/admin/parametros/${clave}`, { valor: porcentaje(valor) }, opciones);

/**
 * El backend guarda cada parámetro por separado. Si falla el segundo, se devuelve el primero a
 * su valor anterior para no dejar un reparto que no sume 100 %.
 */
export async function actualizarParametros(datos, opciones) {
  const anterior = await obtenerParametros(opciones);
  await guardarParametro(CLAVE_PLATAFORMA, datos.porcentajePlataforma, opciones);
  try {
    await guardarParametro(CLAVE_COMISIONISTA, datos.porcentajeComisionista, opciones);
  } catch (error) {
    if (Number.isFinite(anterior.porcentajePlataforma)) {
      await guardarParametro(CLAVE_PLATAFORMA, anterior.porcentajePlataforma).catch(() => {});
    }
    throw error;
  }
  return {
    porcentajePlataforma: datos.porcentajePlataforma,
    porcentajeComisionista: datos.porcentajeComisionista,
  };
}

const CASO = /^([\s\S]*) \(Caso ([^()]+)\)$/;

/** Separa la referencia del caso, que el backend guarda al final del motivo. */
export async function listarRestricciones(opciones) {
  const restricciones = await http.get("/restricciones", opciones);
  return restricciones.map((restriccion) => {
    const partes = CASO.exec(restriccion.motivo ?? "");
    return partes ? { ...restriccion, motivo: partes[1], referenciaCaso: partes[2] } : restriccion;
  });
}

const MAX_MOTIVO = 200;

/**
 * El backend guarda solo el motivo: la referencia del caso viaja dentro de él. El id sale de la
 * respuesta del alta (`entidadId`).
 */
export async function crearRestriccion({ mercado, motivo, referenciaCaso }, opciones) {
  const texto = `${motivo} (Caso ${referenciaCaso})`;
  if (texto.length > MAX_MOTIVO) {
    throw new Error(
      `El motivo y la referencia del caso juntos no pueden pasar de ${MAX_MOTIVO - 8} caracteres.`
    );
  }
  const { entidadId } = await http.post(
    `/admin/mercados/${enc(mercado)}/restricciones`,
    { motivo: texto, iniciaEn: new Date().toISOString(), terminaEn: null },
    opciones
  );
  return { id: entidadId, mercado, motivo, referenciaCaso, activa: true };
}

/** El backend solo desactiva la restricción: no guarda un motivo de levantamiento. */
export async function levantarRestriccion(restriccion, opciones) {
  await http.delete(
    `/admin/mercados/${enc(restriccion.mercado)}/restricciones/${enc(restriccion.id)}`,
    opciones
  );
  return { ...restriccion, activa: false };
}

export const listarEventos = (query, opciones) =>
  http.get("/auditoria/eventos", { ...opciones, query });
export const obtenerTrazabilidad = (id, opciones) =>
  http.get(`/auditoria/ordenes/${encodeURIComponent(id)}/historial`, opciones);
export const listarReportes = (query, opciones) => http.get("/reportes", { ...opciones, query });
export const obtenerDashboardEmpresarial = (query, opciones) =>
  http.get("/reportes/dashboard", { ...opciones, query });
