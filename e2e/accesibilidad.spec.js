import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { iniciarSesion } from "./ayudas.js";

/**
 * Regresión de accesibilidad (SCRUM-59 / pulido): en cada pantalla real no debe haber
 * problemas graves de axe (contraste incluido) ni scroll horizontal de la página.
 * Corre en los dos proyectos de Playwright (escritorio y móvil).
 */
const PANTALLAS = [
  {
    correo: "laura@correo.com",
    rutas: [
      "/panel",
      "/acciones",
      "/operar",
      "/historial",
      "/portafolio",
      "/portafolio/fondos",
      "/premium",
      "/perfil",
      "/notificaciones",
      "/mi-comisionista",
      "/propuestas",
    ],
  },
  {
    correo: "carlos@correo.com",
    rutas: [
      "/acciones",
      "/operar",
      "/perfil",
      "/notificaciones",
      "/comisionista",
      "/estrategias",
      "/propuestas",
      "/propuestas/nueva",
    ],
  },
  { correo: "admin@correo.com", rutas: ["/admin"] },
  { correo: "legal@correo.com", rutas: ["/auditoria"] },
  { correo: "junta@correo.com", rutas: ["/reportes"] },
];

async function problemasGraves(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

test.describe("accesibilidad", () => {
  for (const { correo, rutas } of PANTALLAS) {
    test(`${correo}: sin problemas graves ni desborde horizontal`, async ({ page }) => {
      await iniciarSesion(page, correo);

      for (const ruta of rutas) {
        await page.goto(`/#${ruta}`);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        await expect(page.getByText(/cargando/i)).toHaveCount(0);

        expect(await problemasGraves(page), `axe en ${ruta}`).toEqual([]);

        const desborde = await page.evaluate(() => {
          window.scrollTo(2000, 0);
          return window.scrollX;
        });
        expect(desborde, `scroll horizontal en ${ruta}`).toBe(0);
      }
    });
  }
});
