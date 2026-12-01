import { http } from "./http.js";

export const listarMovimientos = (query, opciones) =>
  http.get("/cuenta/movimientos", { ...opciones, query });
export const depositar = (monto, opciones) => http.post("/cuenta/depositos", { monto }, opciones);
export const retirar = (monto, opciones) => http.post("/cuenta/retiros", { monto }, opciones);

/**
 * POST /cuenta/recargas — recarga con tarjeta (Stripe Checkout). Responde `{ movimiento, urlPago }`:
 * el movimiento queda PENDIENTE y el saldo se acredita cuando Stripe confirma el pago.
 * `urlPago` es null si la sesión de pago ya no está abierta. 503 PASARELA_NO_CONFIGURADA si
 * el backend no tiene la pasarela habilitada.
 */
export const recargar = (monto, opciones) => http.post("/cuenta/recargas", { monto }, opciones);
