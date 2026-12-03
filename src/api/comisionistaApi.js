import { http } from "./http.js";

/**
 * Comisionista: clientes asignados y estrategias (SCRUM-65).
 * El saldo, las posiciones y las órdenes de un cliente se piden a los endpoints de cuenta,
 * portafolio y órdenes con `inversionistaId` (el backend verifica la relación vigente).
 */

/** GET /clientes — clientes asignados al comisionista (paginado). */
export const listarClientes = (filtros = {}, opciones) =>
  http.get("/clientes", { ...opciones, query: filtros });

/** GET /clientes/{id} — 404 si no existe o no está asignado a este comisionista. */
export const obtenerCliente = (id, opciones) =>
  http.get(`/clientes/${encodeURIComponent(id)}`, opciones);

/** GET /cuenta/saldo?inversionistaId= — 403 si no es cliente del comisionista. */
export const saldoDeCliente = (id, opciones) =>
  http.get("/cuenta/saldo", { ...opciones, query: { inversionistaId: id } });

/** GET /portafolio/posiciones?inversionistaId= */
export const posicionesDeCliente = (id, opciones) =>
  http.get("/portafolio/posiciones", { ...opciones, query: { inversionistaId: id } });

/** GET /ordenes?inversionistaId= (paginado) */
export const ordenesDeCliente = (id, filtros = {}, opciones) =>
  http.get("/ordenes", { ...opciones, query: { ...filtros, inversionistaId: id } });

/** GET /estrategias — filtro opcional `estado` (ACTIVA | ARCHIVADA). */
export const listarEstrategias = (filtros = {}, opciones) =>
  http.get("/estrategias", { ...opciones, query: filtros });

/** POST /estrategias — `{ clienteId, nombre, descripcion? }`. */
export const crearEstrategia = (datos) => http.post("/estrategias", datos);

/** PATCH /estrategias/{id} — nombre, descripcion o estado. */
export const actualizarEstrategia = (id, cambios) =>
  http.patch(`/estrategias/${encodeURIComponent(id)}`, cambios);
