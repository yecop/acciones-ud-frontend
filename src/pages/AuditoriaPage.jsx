import { useEffect, useRef, useState } from "react";
import { listarEventos, obtenerTrazabilidad } from "../api/gestionApi.js";
import { etiquetaEstado } from "../components/order/estadosOrden.js";
import Paginacion from "../components/ui/Paginacion.jsx";
import RestriccionesLegal from "../components/auditoria/RestriccionesLegal.jsx";
import { descargarEventosCsv } from "./auditoriaCsv.js";
import { mensajeConsulta } from "../utils/errores.js";
import styles from "./AuditoriaPage.module.css";

const tipos = {
  ORDEN_ESTADO_CAMBIADO: "Cambio de estado de orden",
  HORARIO_ACTUALIZADO: "Horario actualizado",
  USUARIO_ACTUALIZADO: "Usuario actualizado",
  PARAMETROS_ACTUALIZADOS: "Parámetros actualizados",
  RESTRICCION_CREADA: "Restricción creada",
  RESTRICCION_LEVANTADA: "Restricción levantada",
};
const formatoFecha = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "medium" });
const fechaLocal = (iso) =>
  Number.isFinite(Date.parse(iso)) ? formatoFecha.format(new Date(iso)) : "—";
const tamano = 15;

function Eventos({ revision, abrirOrden }) {
  const [consulta, setConsulta] = useState({ filtros: {}, pagina: 0 });
  const [resultado, setResultado] = useState(null);
  const [errorFiltros, setErrorFiltros] = useState("");
  const [exportando, setExportando] = useState(false);
  const [mensajeExportacion, setMensajeExportacion] = useState(null);
  const exportacion = useRef(null);
  const { filtros, pagina } = consulta;

  useEffect(() => {
    const controller = new AbortController();
    listarEventos({ ...filtros, pagina, tamano }, { signal: controller.signal })
      .then((datos) => {
        if (!controller.signal.aborted) setResultado({ consulta, revision, datos });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResultado({
            consulta,
            revision,
            error: mensajeConsulta(error, "No pudimos consultar la auditoría."),
          });
        }
      });
    return () => controller.abort();
  }, [consulta, filtros, pagina, revision]);

  useEffect(() => () => exportacion.current?.abort(), []);

  function buscar(evento) {
    evento.preventDefault();
    const valores = new FormData(evento.currentTarget);
    const desde = valores.get("desde");
    const hasta = valores.get("hasta");
    if (desde && hasta && desde > hasta) {
      setErrorFiltros("La fecha final debe ser igual o posterior a la inicial.");
      return;
    }
    setErrorFiltros("");
    setMensajeExportacion(null);
    setConsulta({
      filtros: {
        desde,
        hasta,
        tipo: valores.get("tipo"),
        referenciaId: valores.get("referenciaId").trim(),
      },
      pagina: 0,
    });
  }

  async function exportar() {
    if (exportacion.current) return;
    const controller = new AbortController();
    exportacion.current = controller;
    setExportando(true);
    setMensajeExportacion(null);
    try {
      const opciones = { signal: controller.signal };
      const primera = await listarEventos({ ...filtros, pagina: 0, tamano }, opciones);
      const eventos = [...primera.contenido];
      for (let numero = 1; numero < primera.totalPaginas; numero += 1) {
        const siguiente = await listarEventos({ ...filtros, pagina: numero, tamano }, opciones);
        eventos.push(...siguiente.contenido);
      }
      if (controller.signal.aborted) return;
      if (eventos.length === 0) {
        setMensajeExportacion({ texto: "No hay eventos para exportar con estos filtros." });
        return;
      }
      descargarEventosCsv(eventos);
      setMensajeExportacion({ texto: "Reporte CSV descargado." });
    } catch (error) {
      if (!controller.signal.aborted) {
        setMensajeExportacion({
          error: true,
          texto: error.mensajeUsuario ?? "No pudimos exportar el reporte.",
        });
      }
    } finally {
      exportacion.current = null;
      if (!controller.signal.aborted) setExportando(false);
    }
  }

  const actual =
    resultado?.consulta === consulta && resultado.revision === revision ? resultado : null;
  const datos = actual?.datos;
  return (
    <section className={styles.card} aria-labelledby="eventos-titulo">
      <h2 id="eventos-titulo">Eventos de auditoría</h2>
      <form aria-label="Filtros de auditoría" onSubmit={buscar}>
        <fieldset className={styles.filtros} disabled={exportando}>
          <label>
            Tipo de evento
            <select name="tipo">
              <option value="">Todos</option>
              {Object.entries(tipos).map(([id, etiqueta]) => (
                <option key={id} value={id}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </label>
          <label>
            Referencia
            <input name="referenciaId" />
          </label>
          <label>
            Desde
            <input name="desde" type="date" />
          </label>
          <label>
            Hasta
            <input name="hasta" type="date" />
          </label>
          <div className={styles.acciones}>
            <button className={styles.primary}>Aplicar filtros</button>
            <button
              type="reset"
              onClick={() => {
                setErrorFiltros("");
                setMensajeExportacion(null);
                setConsulta({ filtros: {}, pagina: 0 });
              }}
            >
              Limpiar
            </button>
          </div>
        </fieldset>
      </form>
      {errorFiltros && (
        <p className={styles.error} role="alert">
          {errorFiltros}
        </p>
      )}
      {!actual && <p role="status">Cargando eventos…</p>}
      {actual?.error && (
        <>
          <p className={styles.error} role="alert">
            {actual.error}
          </p>
          <button type="button" onClick={() => setConsulta({ ...consulta })}>
            Reintentar eventos
          </button>
        </>
      )}
      {datos?.contenido.length === 0 && <p>No hay eventos con estos filtros.</p>}
      {datos?.contenido.length > 0 && (
        <>
          <button
            type="button"
            className={styles.exportar}
            disabled={exportando}
            onClick={exportar}
          >
            {exportando ? "Preparando reporte…" : "Descargar reporte CSV"}
          </button>
          <ul className={styles.lista}>
            {datos.contenido.map((evento) => (
              <li key={evento.id}>
                <div className={styles.fila}>
                  <strong>{tipos[evento.tipo] ?? evento.tipo}</strong>
                  <time dateTime={evento.fecha}>{fechaLocal(evento.fecha)}</time>
                </div>
                <p>
                  Referencia <code>{evento.referenciaId ?? "—"}</code>
                </p>
                <p>
                  Actor <code>{evento.actorId ?? "Sistema"}</code>
                </p>
                <p>
                  Trace ID <code>{evento.traceId ?? "—"}</code>
                </p>
                {evento.tipo === "ORDEN_ESTADO_CAMBIADO" && (
                  <button type="button" onClick={() => abrirOrden(evento.referenciaId)}>
                    Ver trazabilidad
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Paginacion
            pagina={pagina + 1}
            totalPaginas={datos.totalPaginas}
            totalElementos={datos.totalElementos}
            unidad="eventos"
            onCambiar={(numero) => setConsulta({ filtros, pagina: numero - 1 })}
          />
        </>
      )}
      {mensajeExportacion && (
        <p
          className={mensajeExportacion.error ? styles.error : styles.exito}
          role={mensajeExportacion.error ? "alert" : "status"}
        >
          {mensajeExportacion.texto}
        </p>
      )}
    </section>
  );
}

function Trazabilidad({ consulta, consultar, titulo }) {
  const [resultado, setResultado] = useState(null);
  useEffect(() => {
    if (!consulta) return;
    const controller = new AbortController();
    obtenerTrazabilidad(consulta.id, { signal: controller.signal })
      .then((datos) => {
        if (!controller.signal.aborted) setResultado({ consulta, datos });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const mensaje = error.status === 404 ? "No encontramos esa orden." : error.mensajeUsuario;
        setResultado({ consulta, error: mensaje ?? "No pudimos consultar la trazabilidad." });
      });
    return () => controller.abort();
  }, [consulta]);

  const actual = resultado?.consulta === consulta ? resultado : null;
  return (
    <section className={styles.card} aria-labelledby="trazabilidad-titulo">
      <h2 id="trazabilidad-titulo" ref={titulo} tabIndex={-1}>
        Trazabilidad de una orden
      </h2>
      <form
        className={styles.form}
        aria-label="Consultar orden"
        key={consulta?.id}
        onSubmit={(evento) => {
          evento.preventDefault();
          const id = new FormData(evento.currentTarget).get("orden").trim();
          if (id) consultar(id);
        }}
      >
        <label>
          ID de la orden
          <input name="orden" defaultValue={consulta?.id} required pattern=".*\S.*" />
        </label>
        <button className={styles.primary}>Consultar orden</button>
      </form>
      {consulta && !actual && <p role="status">Cargando trazabilidad…</p>}
      {actual?.error && (
        <p role="alert" className={styles.error}>
          {actual.error}
        </p>
      )}
      {actual?.datos?.estados.length === 0 && <p>Esta orden aún no tiene cambios de estado.</p>}
      {actual?.datos?.estados.length > 0 && (
        <ol className={styles.lista} aria-label="Cambios de estado de la orden">
          {actual.datos.estados.map((estado, indice) => (
            <li key={`${estado.traceId}-${indice}`}>
              <div className={styles.fila}>
                <strong>{etiquetaEstado(estado).etiqueta}</strong>
                <time dateTime={estado.fecha}>{fechaLocal(estado.fecha)}</time>
              </div>
              {estado.motivo && <p>{estado.motivo}</p>}
              <p>
                Actor <code>{estado.actor?.id ?? estado.actor?.tipo ?? "Sistema"}</code>
              </p>
              <p>
                Trace ID <code>{estado.traceId ?? "—"}</code>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function AuditoriaPage() {
  const [consulta, setConsulta] = useState(null);
  const [revision, setRevision] = useState(0);
  const titulo = useRef(null);
  const consultar = (id) => setConsulta({ id });
  return (
    <div className={styles.main}>
      <header>
        <h1>Auditoría y cumplimiento</h1>
        <p>
          Consulta la actividad, sigue el historial de una orden y gestiona restricciones de
          mercado.
        </p>
      </header>
      <Eventos
        revision={revision}
        abrirOrden={(id) => {
          consultar(id);
          titulo.current?.focus();
        }}
      />
      <Trazabilidad consulta={consulta} consultar={consultar} titulo={titulo} />
      <RestriccionesLegal onCambio={() => setRevision((actual) => actual + 1)} />
    </div>
  );
}
