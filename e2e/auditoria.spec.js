import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { iniciarSesion } from "./ayudas.js";

test("filtra y descarga eventos y consulta los cambios de una orden", async ({ page }) => {
  await iniciarSesion(page, "legal@correo.com");
  await expect(page.getByRole("heading", { name: "Auditoría y cumplimiento" })).toBeVisible();
  const eventos = page.getByRole("region", { name: "Eventos de auditoría" });
  await eventos
    .getByRole("combobox", { name: "Tipo de evento" })
    .selectOption("ORDEN_ESTADO_CAMBIADO");
  await eventos.getByRole("button", { name: "Aplicar filtros" }).click();
  const exportar = eventos.getByRole("button", { name: "Descargar reporte CSV" });
  const descarga = page.waitForEvent("download");
  await exportar.click();
  const reporte = await descarga;
  expect(reporte.suggestedFilename()).toBe("auditoria-eventos.csv");
  expect(await readFile(await reporte.path(), "utf8")).toContain('"ORDEN_ESTADO_CAMBIADO"');
  await eventos.getByRole("button", { name: "Ver trazabilidad" }).click();
  const linea = page.getByRole("list", { name: "Cambios de estado de la orden" });
  await expect(linea.getByRole("listitem")).not.toHaveCount(0);
  await expect(linea.getByRole("listitem").nth(1)).toBeVisible();
  await expect(linea).toContainText("Trace ID");
  await eventos.getByRole("textbox", { name: "Referencia" }).fill("sin-coincidencias");
  await eventos.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(eventos.getByText("No hay eventos con estos filtros.")).toBeVisible();
  await expect(exportar).toHaveCount(0);
});

test("Legal consulta las restricciones sin poder crearlas ni levantarlas", async ({ page }) => {
  await iniciarSesion(page, "legal@correo.com");
  const restricciones = page.getByRole("region", { name: "Restricciones de mercado" });
  await expect(restricciones).toContainText("las crea y las levanta Administración");
  await expect(restricciones.getByText("No hay restricciones registradas.")).toBeVisible();
  await expect(restricciones.getByRole("form")).toHaveCount(0);
  await expect(restricciones.getByRole("button", { name: /Levantar restricción/ })).toHaveCount(0);
});

test("maneja el rechazo de autorización en los eventos", async ({ page }) => {
  await page.addInitScript(() => {
    const enviar = window.fetch.bind(window);
    window.fetch = (entrada, opciones) => {
      if (String(entrada).includes("/auditoria/eventos?")) {
        return Promise.resolve(Response.json({ codigo: "ACCESO_DENEGADO" }, { status: 403 }));
      }
      return enviar(entrada, opciones);
    };
  });
  await iniciarSesion(page, "legal@correo.com");
  const eventos = page.getByRole("region", { name: "Eventos de auditoría" });
  await expect(eventos.getByRole("alert")).toContainText("No tienes permiso");
  await expect(eventos.getByRole("button", { name: "Descargar reporte CSV" })).toHaveCount(0);
});

test("la ruta de auditoría está reservada al rol Legal", async ({ page }) => {
  await iniciarSesion(page, "admin@correo.com");
  await page.goto("/#/auditoria");
  await expect(page.getByRole("heading", { name: /no tienes acceso/i })).toBeVisible();
});
