import { expect, test } from "@playwright/test";
import { iniciarSesion } from "./ayudas.js";

test("valida el reparto antes del envío y muestra el rechazo y la confirmación", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const enviar = window.fetch.bind(window);
    window.intentosReparto = 0;
    window.fetch = (entrada, opciones) => {
      if (String(entrada).includes("/admin/parametros/") && opciones?.method === "PUT") {
        window.intentosReparto += 1;
        if (window.intentosReparto === 1) {
          return Promise.resolve(
            Response.json(
              {
                codigo: "VALIDACION_FALLIDA",
                detalles: [
                  {
                    campo: "porcentajePlataforma",
                    problema: "El servidor rechazó el reparto de prueba.",
                  },
                ],
              },
              { status: 400 }
            )
          );
        }
      }
      return enviar(entrada, opciones);
    };
  });
  await iniciarSesion(page, "admin@correo.com");
  const comision = page.getByRole("region", { name: "Reparto de comisión" });
  await comision.getByLabel("Plataforma (%)").fill("62,50");
  const guardar = comision.getByRole("button", { name: "Guardar reparto" });
  await guardar.click();
  await expect(comision.getByRole("alert")).toContainText("debe sumar 100 %");
  expect(await page.evaluate(() => window.intentosReparto)).toBe(0);
  await comision.getByLabel("Comisionista (%)").fill("37.50");
  await guardar.click();
  await expect(comision.getByRole("alert")).toHaveText("El servidor rechazó el reparto de prueba.");
  await expect(comision.getByLabel("Plataforma (%)")).toHaveValue("62,50");
  await guardar.click();
  await expect(comision.getByRole("status")).toHaveText("Reparto de comisión actualizado.");
});

test("gestiona horarios, restricciones, roles y certificación", async ({ page }) => {
  await iniciarSesion(page, "admin@correo.com");
  const horarios = page.getByRole("region", { name: "Horarios de mercado" });
  await horarios.getByLabel("Cierre").fill("08:00");
  const guardarHorario = horarios.getByRole("button", { name: "Guardar horario" });
  await guardarHorario.click();
  await expect(horarios.getByRole("alert")).toContainText("El cierre debe ser posterior");
  await horarios.getByLabel("Cierre").fill("17:00");
  await horarios.getByLabel("Feriados", { exact: true }).fill("2026-12-25");
  await guardarHorario.click();
  await expect(horarios.getByRole("status")).toHaveText("Horario actualizado.");
  const mercado = horarios.getByRole("combobox", { name: "Mercado", exact: true });
  await mercado.selectOption("NASDAQ");
  await mercado.selectOption("NYSE");
  await expect(horarios.getByLabel("Cierre")).toHaveValue("17:00");

  const restriccion = page.getByRole("form", { name: "Crear restricción" });
  await restriccion.getByLabel("Motivo").fill("Revisión de prueba");
  await restriccion.getByLabel("Referencia de caso").fill("CASO-68");
  await restriccion.getByRole("button", { name: "Crear restricción" }).click();
  await expect(restriccion.getByRole("status")).toHaveText("Restricción creada.");
  await page.getByRole("button", { name: "Levantar restricción de NYSE" }).click();
  const levantar = page.getByRole("form", { name: "Levantar restricción" });
  await expect(levantar.getByLabel("Motivo")).toHaveCount(0);
  await levantar.getByRole("button", { name: "Confirmar levantamiento" }).click();
  await expect(page.getByText("Restricción levantada.", { exact: true })).toBeVisible();
  await expect(page.getByText("NYSE · Levantada", { exact: true })).toBeVisible();

  const usuarios = page.getByRole("region", { name: "Roles y certificaciones" });
  const usuario = usuarios.getByRole("combobox", { name: "Usuario" });
  const rol = usuarios.getByRole("combobox", { name: "Rol", exact: true });
  await usuario.selectOption({ label: "Laura" });
  await rol.selectOption("COMISIONISTA");
  await usuarios.getByRole("button", { name: "Guardar usuario" }).click();
  await expect(usuarios.getByRole("alert")).toContainText("primero marca la certificación");
  await usuarios.getByRole("checkbox", { name: "Comisionista certificado" }).check();
  await usuarios.getByRole("button", { name: "Guardar usuario" }).click();
  await expect(usuarios.getByRole("alert")).toContainText("número de licencia");
  await usuarios.getByLabel("Número de licencia").fill("LIC-2026");
  await usuarios.getByLabel("Entidad certificadora").fill("AMV Colombia");
  await usuarios.getByRole("button", { name: "Guardar usuario" }).click();
  await expect(usuarios.getByRole("status")).toHaveText("Usuario actualizado.");
  await usuario.selectOption({ label: "Carlos" });
  await usuario.selectOption({ label: "Laura" });
  await expect(rol).toHaveValue("COMISIONISTA");
  await expect(usuarios.getByRole("checkbox")).toBeChecked();
  // Guardar de nuevo sin cambiar la certificación no pide la licencia ni la renueva.
  await expect(usuarios.getByLabel("Número de licencia")).toHaveCount(0);
  await usuarios.getByRole("button", { name: "Guardar usuario" }).click();
  await expect(usuarios.getByRole("status")).toHaveText("Usuario actualizado.");
});

test("una cuenta inversionista no puede abrir administración por URL", async ({ page }) => {
  await iniciarSesion(page, "laura@correo.com");
  await page.goto("/#/admin");
  await expect(page.getByRole("heading", { name: /no tienes acceso/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar reparto" })).toHaveCount(0);
});

test("avisa con claridad cuando el servidor aún no tiene una consulta", async ({ page }) => {
  await page.addInitScript(() => {
    const enviar = window.fetch.bind(window);
    window.fetch = (entrada, opciones) =>
      String(entrada).endsWith("/admin/usuarios")
        ? Promise.resolve(Response.json({ codigo: "NO_ENCONTRADO" }, { status: 404 }))
        : enviar(entrada, opciones);
  });
  await iniciarSesion(page, "admin@correo.com");
  const usuarios = page.getByRole("region", { name: "Roles y certificaciones" });
  await expect(usuarios.getByRole("alert")).toHaveText(
    "Esta consulta aún no está disponible en el servidor."
  );
  await expect(page.getByRole("region", { name: "Horarios de mercado" })).toBeVisible();
});
