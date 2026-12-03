import { mensajeConsulta } from "./errores.js";

describe("mensajeConsulta", () => {
  it("avisa cuando el servidor no tiene la consulta", () => {
    for (const status of [404, 405, 501]) {
      expect(mensajeConsulta({ status, mensajeUsuario: "Otro" }, "Por defecto")).toMatch(
        /aún no está disponible/
      );
    }
  });

  it("conserva el mensaje del error y usa el de respaldo si no hay", () => {
    expect(mensajeConsulta({ status: 500, mensajeUsuario: "Falla del servidor" }, "X")).toBe(
      "Falla del servidor"
    );
    expect(mensajeConsulta(new Error("red"), "Por defecto")).toBe("Por defecto");
  });
});
