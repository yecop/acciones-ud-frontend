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

/** Certifica (si corresponde) y asigna el rol: el backend exige la certificación antes del rol. */
export async function actualizarUsuario(id, datos, opciones) {
  const ruta = enc(id);
  if (datos.rol === "COMISIONISTA") {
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

export async function actualizarParametros(datos, opciones) {
  await http.put(
    `/admin/parametros/${CLAVE_PLATAFORMA}`,
    { valor: porcentaje(datos.porcentajePlataforma) },
    opciones
  );
  await http.put(
    `/admin/parametros/${CLAVE_COMISIONISTA}`,
    { valor: porcentaje(datos.porcentajeComisionista) },
    opciones
  );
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

/** El backend guarda solo el motivo: la referencia del caso viaja dentro de él. */
export async function crearRestriccion({ mercado, motivo, referenciaCaso }, opciones) {
  const texto = `${motivo} (Caso ${referenciaCaso})`.slice(0, 200);
  await http.post(
    `/admin/mercados/${enc(mercado)}/restricciones`,
    { motivo: texto, iniciaEn: new Date().toISOString(), terminaEn: null },
    opciones
  );
  const lista = await listarRestricciones(opciones);
  const creada = lista.find(
    (item) =>
      item.activa &&
      item.mercado === mercado &&
      item.motivo === motivo &&
      item.referenciaCaso === referenciaCaso
  );
  return (
    creada ?? { id: `${mercado}-${Date.now()}`, mercado, motivo, referenciaCaso, activa: true }
  );
}

export async function levantarRestriccion(id, { motivo }, opciones) {
  const restriccion = (await listarRestricciones(opciones)).find((item) => item.id === id);
  if (!restriccion) throw new Error("La restricción ya no existe.");
  await http.delete(
    `/admin/mercados/${enc(restriccion.mercado)}/restricciones/${enc(id)}`,
    opciones
  );
  return { ...restriccion, activa: false, motivoLevantamiento: motivo };
}

export const listarEventos = (query, opciones) =>
  http.get("/auditoria/eventos", { ...opciones, query });
export const obtenerTrazabilidad = (id, opciones) =>
  http.get(`/auditoria/ordenes/${encodeURIComponent(id)}/historial`, opciones);
export const listarReportes = (query, opciones) => http.get("/reportes", { ...opciones, query });
export const obtenerDashboardEmpresarial = (query, opciones) =>
  http.get("/reportes/dashboard", { ...opciones, query });
