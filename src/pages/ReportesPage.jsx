import { useEffect, useState } from "react";
import {
  listarReportes,
  obtenerDashboardEmpresarial,
  reportesDeComisionista,
  reportesDeUsuario,
} from "../api/gestionApi.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { ETIQUETA_ROL, ROLES } from "../auth/roles.js";
import { descargarCsv } from "../utils/descargarCsv.js";
import { mensajeConsulta } from "../utils/errores.js";
import styles from "./ReportesPage.module.css";

const periodoInicial = { desde: "", hasta: "" };
const formatoFecha = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });

function fechaLegible(fecha) {
  return Number.isFinite(Date.parse(fecha)) ? formatoFecha.format(new Date(fecha)) : "—";
}

function dinero(valor, moneda) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: moneda,
    currencyDisplay: "code",
  }).format(Number(valor));
}

function SeccionDatos({ id, titulo, consulta, cargar, children }) {
  const [resultado, setResultado] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    cargar(consulta, { signal: controller.signal })
      .then((datos) => {
        if (!controller.signal.aborted) setResultado({ consulta, intento, datos });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResultado({
            consulta,
            intento,
            error: mensajeConsulta(error, "No pudimos cargar los datos."),
          });
        }
      });
    return () => controller.abort();
  }, [cargar, consulta, intento]);

  const actual =
    resultado?.consulta === consulta && resultado.intento === intento ? resultado : null;
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {!actual && <p role="status">Cargando…</p>}
      {actual?.error && (
        <>
          <p className={styles.error} role="alert">
            {actual.error}
          </p>
          <button type="button" onClick={() => setIntento((i) => i + 1)}>
            Reintentar
          </button>
        </>
      )}
      {actual?.datos && children(actual.datos)}
    </section>
  );
}

function ListadoReportes({ reportes }) {
  if (reportes.length === 0) return <p>No hay reportes para el periodo seleccionado.</p>;
  return (
    <>
      <table className={styles.tabla} aria-label="Reportes del periodo">
        <thead>
          <tr>
            <th scope="col">Reporte</th>
            <th scope="col">Fecha</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {reportes.map(({ id, titulo, fecha, moneda, total }) => (
            <tr key={id}>
              <th scope="row">{titulo}</th>
              <td>
                <time dateTime={fecha}>{fechaLegible(fecha)}</time>
              </td>
              <td>{dinero(total, moneda)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        className={styles.descarga}
        onClick={() =>
          descargarCsv(
            "reportes.csv",
            ["Reporte", "Fecha", "Moneda", "Total"],
            reportes.map(({ titulo, fecha, moneda, total }) => [titulo, fecha, moneda, total])
          )
        }
      >
        Descargar reportes CSV
      </button>
    </>
  );
}

function DashboardEmpresarial({ datos }) {
  const { ingresos, total, moneda } = datos;
  const maximo =
    ingresos.reduce((max, { monto }) => Math.max(max, Math.abs(Number(monto))), 0) || 1;
  return (
    <>
      <div className={styles.total}>
        <span>Ingresos totales del periodo</span>
        <strong>{dinero(total, moneda)}</strong>
      </div>
      {ingresos.length === 0 ? (
        <p>No hay ingresos para el periodo seleccionado.</p>
      ) : (
        <>
          <figure className={styles.grafico}>
            <figcaption>Ingresos por mercado y fuente</figcaption>
            <ul>
              {ingresos.map(({ mercado, fuente, monto, fecha }, indice) => (
                <li key={`${mercado}-${fuente}-${fecha}-${indice}`}>
                  <div className={styles.fila}>
                    <span>
                      {mercado} · {fuente} · {fechaLegible(fecha)}
                    </span>
                    <strong>{dinero(monto, moneda)}</strong>
                  </div>
                  <div className={styles.escala} aria-hidden="true">
                    <div
                      className={styles.barra}
                      style={{ width: `${(Math.abs(Number(monto)) / maximo) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </figure>
          <table className={styles.tabla} aria-label="Detalle de ingresos">
            <thead>
              <tr>
                <th scope="col">Mercado</th>
                <th scope="col">Fuente</th>
                <th scope="col">Fecha</th>
                <th scope="col">Ingreso</th>
              </tr>
            </thead>
            <tbody>
              {ingresos.map(({ mercado, fuente, fecha, monto }, indice) => (
                <tr key={`${mercado}-${fuente}-${fecha}-${indice}`}>
                  <th scope="row">{mercado}</th>
                  <td>{fuente}</td>
                  <td>
                    <time dateTime={fecha}>{fechaLegible(fecha)}</time>
                  </td>
                  <td>{dinero(monto, moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            className={styles.descarga}
            onClick={() =>
              descargarCsv(
                "ingresos-empresariales.csv",
                ["Mercado", "Fuente", "Fecha", "Moneda", "Ingreso"],
                [
                  ...ingresos.map(({ mercado, fuente, fecha, monto }) => [
                    mercado,
                    fuente,
                    fecha,
                    moneda,
                    monto,
                  ]),
                  ["Total", "", "", moneda, total],
                ]
              )
            }
          >
            Descargar ingresos CSV
          </button>
        </>
      )}
    </>
  );
}

export default function ReportesPage() {
  const { rol } = useAuth();
  const [consulta, setConsulta] = useState(periodoInicial);
  const [errorPeriodo, setErrorPeriodo] = useState("");

  function aplicar(evento) {
    evento.preventDefault();
    const valores = new FormData(evento.currentTarget);
    const desde = valores.get("desde");
    const hasta = valores.get("hasta");
    if (desde && hasta && desde > hasta) {
      setErrorPeriodo("La fecha final debe ser igual o posterior a la inicial.");
      return;
    }
    setErrorPeriodo("");
    setConsulta({ desde, hasta });
  }

  return (
    <div className={styles.main}>
      <header>
        <h1>Reportes</h1>
        <p>Reportes disponibles para el rol {ETIQUETA_ROL[rol]}.</p>
      </header>
      <section className={styles.card} aria-labelledby="periodo-titulo">
        <h2 id="periodo-titulo">Periodo</h2>
        <form className={styles.filtros} onSubmit={aplicar} aria-labelledby="periodo-titulo">
          <label>
            Desde
            <input name="desde" type="date" />
          </label>
          <label>
            Hasta
            <input name="hasta" type="date" />
          </label>
          <div className={styles.acciones}>
            <button className={styles.primary}>Aplicar periodo</button>
            <button
              type="reset"
              onClick={() => {
                setErrorPeriodo("");
                setConsulta({ ...periodoInicial });
              }}
            >
              Limpiar
            </button>
          </div>
        </form>
        {errorPeriodo && (
          <p className={styles.error} role="alert">
            {errorPeriodo}
          </p>
        )}
        <p className={styles.periodo} role="status">
          {consulta.desde || consulta.hasta
            ? `Periodo aplicado: ${consulta.desde ? fechaLegible(consulta.desde) : "sin fecha inicial"} a ${consulta.hasta ? fechaLegible(consulta.hasta) : "sin fecha final"}.`
            : "Periodo aplicado: todas las fechas."}
        </p>
      </section>
      {rol === ROLES.JD && (
        <SeccionDatos
          id="dashboard-titulo"
          titulo="Dashboard empresarial"
          consulta={consulta}
          cargar={obtenerDashboardEmpresarial}
        >
          {(datos) => <DashboardEmpresarial datos={datos} />}
        </SeccionDatos>
      )}
      <SeccionDatos
        id="reportes-titulo"
        titulo="Reportes disponibles"
        consulta={consulta}
        cargar={
          rol === ROLES.INV
            ? reportesDeUsuario
            : rol === ROLES.COM
              ? reportesDeComisionista
              : listarReportes
        }
      >
        {(reportes) => <ListadoReportes reportes={reportes} />}
      </SeccionDatos>
    </div>
  );
}
