import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { iniciarSesion, irASeccion } from "./ayudas.js";

for (const [correo, titulo] of [
  ["laura@correo.com", "Resumen de inversiones"],
  ["carlos@correo.com", "Resumen de comisiones"],
  ["legal@correo.com", "Registro de auditoría"],
]) {
  test(`muestra únicamente el reporte autorizado para ${correo}`, async ({ page }) => {
    await iniciarSesion(page, correo);
    await irASeccion(page, "Reportes");
    const tabla = page.getByRole("table", { name: "Reportes del periodo" });
    await expect(tabla.getByRole("row")).toHaveCount(2);
    await expect(tabla.getByRole("rowheader")).toHaveText(titulo);
    await expect(page.getByRole("heading", { name: "Dashboard empresarial" })).toHaveCount(0);
  });
}

test("junta consulta las cifras de la API y descarga el periodo aplicado", async ({ page }) => {
  await iniciarSesion(page, "junta@correo.com");
  const tablero = page.getByRole("region", { name: "Dashboard empresarial" });
  const ingresos = tablero.getByRole("table", { name: "Detalle de ingresos" });
  await expect(ingresos.getByRole("row")).toHaveCount(3);
  await expect(ingresos.getByRole("row").filter({ hasText: "NYSE" })).toContainText("75,00");
  await expect(ingresos.getByRole("row").filter({ hasText: "NASDAQ" })).toContainText("50,00");
  await expect(tablero.getByText(/USD\s+125,00/)).toBeVisible();
  await expect(tablero.getByText("Ingresos por mercado y fuente")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Informe empresarial" })).toBeVisible();
  const fecha = await ingresos.locator("time").first().getAttribute("datetime");

  const periodo = page.getByRole("form", { name: "Periodo" });
  await periodo.getByLabel("Desde").fill(fecha);
  await periodo.getByLabel("Hasta").fill("2000-01-01");
  const aplicar = periodo.getByRole("button", { name: "Aplicar periodo" });
  await aplicar.click();
  await expect(page.getByRole("alert")).toContainText("La fecha final debe ser igual o posterior");

  await periodo.getByLabel("Hasta").fill(fecha);
  const solicitud = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith("/reportes/dashboard") &&
      url.searchParams.get("desde") === fecha &&
      url.searchParams.get("hasta") === fecha
    );
  });
  await aplicar.click();
  await solicitud;
  await expect(ingresos.getByRole("row")).toHaveCount(3);

  const descarga = page.waitForEvent("download");
  await tablero.getByRole("button", { name: "Descargar ingresos CSV" }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe("ingresos-empresariales.csv");
  const csv = await readFile(await archivo.path(), "utf8");
  expect(csv).toContain(`"NYSE","COMISIONES","${fecha}","USD","75.00"`);
  expect(csv).toContain('"Total","","","USD","125.00"');
  expect(csv.split("\r\n")).toHaveLength(4);

  await periodo.getByRole("button", { name: "Limpiar" }).click();
  await periodo.getByLabel("Hasta").fill("2000-01-01");
  await aplicar.click();
  await expect(tablero.getByText("No hay ingresos para el periodo seleccionado.")).toBeVisible();
  await expect(tablero.getByText(/USD\s+0,00/)).toBeVisible();
  await expect(page.getByText("No hay reportes para el periodo seleccionado.")).toBeVisible();
  await expect(page.getByRole("button", { name: /descargar .* csv/i })).toHaveCount(0);
});

test("un administrador no autorizado no puede abrir reportes por URL", async ({ page }) => {
  await iniciarSesion(page, "admin@correo.com");
  await page.goto("/#/reportes");
  await expect(page.getByRole("heading", { name: /no tienes acceso/i })).toBeVisible();
});
