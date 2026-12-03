import { useEffect, useState } from "react";
import { listarRestricciones } from "../../api/gestionApi.js";
import { mensajeConsulta } from "../../utils/errores.js";
import styles from "../../pages/AuditoriaPage.module.css";

/**
 * Legal consulta las restricciones de mercado (GET /restricciones). Crearlas y levantarlas es
 * exclusivo de Administración: el backend protege /admin/** solo para ADMIN.
 */
export default function RestriccionesLegal() {
  const [restricciones, setRestricciones] = useState(null);
  const [intento, setIntento] = useState(0);
  const [errorCarga, setErrorCarga] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    listarRestricciones({ signal: controller.signal })
      .then((lista) => {
        if (!controller.signal.aborted) setRestricciones(lista);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setErrorCarga(mensajeConsulta(error, "No pudimos cargar las restricciones."));
        }
      });
    return () => controller.abort();
  }, [intento]);

  return (
    <section className={styles.card} aria-labelledby="restricciones-legal-titulo">
      <h2 id="restricciones-legal-titulo">Restricciones de mercado</h2>
      <p>Las restricciones las crea y las levanta Administración. Aquí puedes consultarlas.</p>
      {!restricciones && !errorCarga && <p role="status">Cargando restricciones…</p>}
      {errorCarga && (
        <>
          <p role="alert" className={styles.error}>
            {errorCarga}
          </p>
          <button
            type="button"
            onClick={() => {
              setErrorCarga("");
              setIntento((actual) => actual + 1);
            }}
          >
            Reintentar restricciones
          </button>
        </>
      )}
      {restricciones?.length === 0 && <p>No hay restricciones registradas.</p>}
      {restricciones?.length > 0 && (
        <ul className={styles.lista}>
          {restricciones.map((item) => (
            <li key={item.id}>
              <strong>
                {item.mercado} · {item.activa ? "Activa" : "Levantada"}
              </strong>
              <p>
                {item.motivo}
                {item.referenciaCaso ? ` · ${item.referenciaCaso}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
