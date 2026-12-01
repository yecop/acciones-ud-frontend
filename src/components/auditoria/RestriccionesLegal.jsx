import { useEffect, useRef, useState } from "react";
import {
  crearRestriccion,
  levantarRestriccion,
  listarRestricciones,
} from "../../api/gestionApi.js";
import { listarMercados } from "../../api/mercadosApi.js";
import { mensajeConsulta } from "../../utils/errores.js";
import styles from "../../pages/AuditoriaPage.module.css";

export default function RestriccionesLegal({ onCambio }) {
  const [datos, setDatos] = useState(null);
  const [intento, setIntento] = useState(0);
  const [errorCarga, setErrorCarga] = useState("");
  const [seleccion, setSeleccion] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const operacion = useRef(null);
  const titulo = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      listarRestricciones({ signal: controller.signal }),
      listarMercados(controller.signal),
    ])
      .then(([restricciones, mercados]) => {
        if (!controller.signal.aborted) setDatos({ restricciones, mercados });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setErrorCarga(mensajeConsulta(error, "No pudimos cargar las restricciones."));
        }
      });
    return () => controller.abort();
  }, [intento]);

  useEffect(() => () => operacion.current?.abort(), []);

  function seleccionar(item) {
    setSeleccion(item);
    setMensaje(null);
    titulo.current?.focus();
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (operacion.current) return;
    const form = evento.currentTarget;
    const valores = new FormData(form);
    const motivo = valores.get("motivo").trim();
    const referenciaCaso = valores.get("referenciaCaso").trim();
    if (!motivo || !referenciaCaso) {
      setMensaje({ error: true, texto: "Escribe un motivo y una referencia de caso." });
      form.elements.namedItem(!motivo ? "motivo" : "referenciaCaso")?.focus();
      return;
    }
    const mercado = valores.get("mercado");
    if (!seleccion && !datos.mercados.some(({ codigo }) => codigo === mercado)) {
      setMensaje({ error: true, texto: "Selecciona un mercado." });
      return;
    }
    const controller = new AbortController();
    operacion.current = controller;
    setGuardando(true);
    setMensaje(null);
    try {
      const opciones = { signal: controller.signal };
      const caso = { motivo, referenciaCaso };
      const guardado = seleccion
        ? await levantarRestriccion(seleccion.id, caso, opciones)
        : await crearRestriccion({ mercado, ...caso }, opciones);
      if (controller.signal.aborted) return;
      setDatos((actual) => ({
        ...actual,
        restricciones: seleccion
          ? actual.restricciones.map((item) => (item.id === guardado.id ? guardado : item))
          : [guardado, ...actual.restricciones],
      }));
      form.reset();
      setSeleccion(null);
      setMensaje({ texto: seleccion ? "Restricción levantada." : "Restricción creada." });
      onCambio();
    } catch (error) {
      if (!controller.signal.aborted) {
        setMensaje({
          error: true,
          texto:
            error.detalles?.find(({ problema }) => problema)?.problema ??
            error.mensajeUsuario ??
            "No pudimos guardar la restricción.",
        });
      }
    } finally {
      operacion.current = null;
      if (!controller.signal.aborted) setGuardando(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="restricciones-legal-titulo">
      <h2 id="restricciones-legal-titulo">Restricciones de mercado</h2>
      {!datos && !errorCarga && <p role="status">Cargando restricciones…</p>}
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
      {datos && (
        <>
          {datos.restricciones.length === 0 && <p>No hay restricciones registradas.</p>}
          {datos.restricciones.length > 0 && (
            <ul className={styles.lista}>
              {datos.restricciones.map((item) => (
                <li key={item.id}>
                  <strong>
                    {item.mercado} · {item.activa ? "Activa" : "Levantada"}
                  </strong>
                  <p>
                    {item.motivo}
                    {item.referenciaCaso ? ` · ${item.referenciaCaso}` : ""}
                  </p>
                  {item.motivoLevantamiento && (
                    <p>Motivo del levantamiento: {item.motivoLevantamiento}</p>
                  )}
                  {item.activa && (
                    <button type="button" disabled={guardando} onClick={() => seleccionar(item)}>
                      Levantar restricción de {item.mercado}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3 ref={titulo} tabIndex={-1}>
            {seleccion ? "Levantar restricción" : "Crear restricción"}
          </h3>
          {!seleccion && datos.mercados.length === 0 && <p>No hay mercados disponibles.</p>}
          {(seleccion || datos.mercados.length > 0) && (
            <form
              key={seleccion?.id ?? "nueva"}
              aria-label={seleccion ? "Levantar restricción" : "Crear restricción"}
              onSubmit={guardar}
            >
              <fieldset className={styles.form} disabled={guardando}>
                {seleccion ? (
                  <p>Mercado: {seleccion.mercado}</p>
                ) : (
                  <label>
                    Mercado
                    <select name="mercado" required>
                      <option value="">Selecciona un mercado</option>
                      {datos.mercados.map(({ codigo }) => (
                        <option key={codigo}>{codigo}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Motivo
                  <textarea name="motivo" rows={3} required />
                </label>
                <label>
                  Referencia de caso
                  <input name="referenciaCaso" defaultValue={seleccion?.referenciaCaso} required />
                </label>
                <div className={styles.acciones}>
                  <button className={styles.primary}>
                    {guardando
                      ? "Guardando…"
                      : seleccion
                        ? "Confirmar levantamiento"
                        : "Crear restricción"}
                  </button>
                  {seleccion && (
                    <button type="button" onClick={() => seleccionar(null)}>
                      Cancelar
                    </button>
                  )}
                </div>
              </fieldset>
            </form>
          )}
          {mensaje && (
            <p
              role={mensaje.error ? "alert" : "status"}
              className={mensaje.error ? styles.error : styles.exito}
            >
              {mensaje.texto}
            </p>
          )}
        </>
      )}
    </section>
  );
}
