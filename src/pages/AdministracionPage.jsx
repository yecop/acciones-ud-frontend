import { useEffect, useRef, useState } from "react";
import * as api from "../api/gestionApi.js";
import { mensajeConsulta } from "../utils/errores.js";
import styles from "./AdministracionPage.module.css";

const roles = {
  INVERSIONISTA: "Inversionista",
  COMISIONISTA: "Comisionista",
  ADMINISTRADOR: "Administrador",
  LEGAL: "Legal",
  JUNTA_DIRECTIVA: "Junta directiva",
};
const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function mensajeError(error) {
  const detalle = error.detalles
    ?.map(({ problema }) => problema)
    .filter(Boolean)
    .join(" ");
  return detalle || error.mensajeUsuario || error.message || "No pudimos completar la solicitud.";
}

function Seccion({ id, titulo, cargar, children }) {
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    cargar({ signal: controller.signal })
      .then((datos) => {
        if (!datos) throw new Error("La respuesta del servicio está vacía.");
        if (!controller.signal.aborted) setResultado({ datos });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResultado({
            error: [404, 405, 501].includes(error.status)
              ? mensajeConsulta(error)
              : mensajeError(error),
          });
        }
      });
    return () => controller.abort();
  }, [cargar, intento]);

  return (
    <section className={styles.card} aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {!resultado && <p role="status">Cargando…</p>}
      {resultado?.error && (
        <>
          <p className={styles.error} role="alert">
            {resultado.error}
          </p>
          <button
            type="button"
            onClick={() => {
              setResultado(null);
              setIntento((valor) => valor + 1);
            }}
          >
            Reintentar
          </button>
        </>
      )}
      {resultado?.datos &&
        children(resultado.datos, (actualizar) => {
          setResultado(({ datos }) => ({ datos: actualizar(datos) }));
        })}
    </section>
  );
}

function Formulario({ nombre, accion, texto, validar, guardar, onGuardado, children }) {
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState(null);
  const enCurso = useRef(false);

  async function enviar(evento) {
    evento.preventDefault();
    if (enCurso.current) return;
    const formulario = evento.currentTarget;
    try {
      const datos = validar(new FormData(formulario));
      enCurso.current = true;
      setOcupado(true);
      setResultado(null);
      const guardado = await guardar(datos);
      onGuardado(guardado, formulario);
      setResultado({ exito: texto });
    } catch (error) {
      setResultado({ error: mensajeError(error) });
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }

  return (
    <form aria-label={nombre} onSubmit={enviar}>
      <fieldset className={styles.form} disabled={ocupado}>
        {children}
        <button className={styles.primary} type="submit">
          {ocupado ? "Guardando…" : accion}
        </button>
      </fieldset>
      {resultado?.error && (
        <p className={styles.error} role="alert">
          {resultado.error}
        </p>
      )}
      {resultado?.exito && (
        <p className={styles.exito} role="status">
          {resultado.exito}
        </p>
      )}
    </form>
  );
}

function actualizarElemento(lista, guardado, clave = "id") {
  return lista.map((elemento) => (elemento[clave] === guardado[clave] ? guardado : elemento));
}

function validarHorario(datos) {
  const horaApertura = datos.get("horaApertura");
  const horaCierre = datos.get("horaCierre");
  if (!HORA.test(horaApertura) || !HORA.test(horaCierre) || horaCierre <= horaApertura) {
    throw new Error("Selecciona un horario válido. El cierre debe ser posterior a la apertura.");
  }
  const feriados = datos
    .get("feriados")
    .split(/[,\n]/)
    .map((fecha) => fecha.trim())
    .filter(Boolean);
  if (
    feriados.some(
      (fecha) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
        !Number.isFinite(Date.parse(fecha)) ||
        !new Date(fecha).toISOString().startsWith(fecha)
    )
  ) {
    throw new Error("Escribe fechas válidas en formato AAAA-MM-DD para los feriados.");
  }
  return { horaApertura, horaCierre, feriados: [...new Set(feriados)] };
}

function Horarios({ mercados, actualizar }) {
  const [codigo, setCodigo] = useState(mercados[0]?.codigo);
  const mercado = mercados.find((item) => item.codigo === codigo);
  if (!mercado) return <p>No hay mercados disponibles.</p>;
  return (
    <>
      <label className={styles.campo}>
        Mercado
        <select value={codigo} onChange={(evento) => setCodigo(evento.target.value)}>
          {mercados.map(({ codigo, nombre }) => (
            <option key={codigo} value={codigo}>
              {codigo} · {nombre}
            </option>
          ))}
        </select>
      </label>
      <p className={styles.ayuda}>Zona horaria del mercado: {mercado.zonaHoraria}</p>
      <Formulario
        key={codigo}
        nombre="Editar horario"
        accion="Guardar horario"
        texto="Horario actualizado."
        validar={validarHorario}
        guardar={(datos) => api.actualizarHorario(codigo, datos)}
        onGuardado={(guardado) =>
          actualizar((lista) => actualizarElemento(lista, guardado, "codigo"))
        }
      >
        <div className={styles.camposDobles}>
          <label className={styles.campo}>
            Apertura
            <input name="horaApertura" type="time" defaultValue={mercado.horaApertura} required />
          </label>
          <label className={styles.campo}>
            Cierre
            <input name="horaCierre" type="time" defaultValue={mercado.horaCierre} required />
          </label>
        </div>
        <label className={styles.campo}>
          Feriados
          <textarea name="feriados" rows={3} aria-describedby="feriados-ayuda" />
        </label>
        <p className={styles.ayuda} id="feriados-ayuda">
          Escribe una fecha por línea en formato AAAA-MM-DD. Se suman a los feriados ya registrados.
        </p>
      </Formulario>
      <FeriadosRegistrados mercado={mercado} actualizar={actualizar} />
    </>
  );
}

function FeriadosRegistrados({ mercado, actualizar }) {
  const [error, setError] = useState("");
  const [quitando, setQuitando] = useState(null);
  const feriados = mercado.feriados ?? [];
  async function quitar(fecha) {
    setError("");
    setQuitando(fecha);
    try {
      const guardado = await api.eliminarFeriado(mercado.codigo, fecha);
      actualizar((lista) => actualizarElemento(lista, guardado, "codigo"));
    } catch (fallo) {
      setError(mensajeError(fallo));
    } finally {
      setQuitando(null);
    }
  }
  return (
    <div role="group" aria-label={`Feriados registrados de ${mercado.codigo}`}>
      <h3>Feriados registrados</h3>
      {feriados.length === 0 ? (
        <p className={styles.ayuda}>No hay feriados registrados para {mercado.codigo}.</p>
      ) : (
        <ul>
          {feriados.map(({ fecha, descripcion }) => (
            <li key={fecha}>
              <time dateTime={fecha}>{fecha}</time> · {descripcion}{" "}
              <button
                type="button"
                onClick={() => quitar(fecha)}
                disabled={quitando !== null}
                aria-label={`Quitar feriado ${fecha}`}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function validarCaso(datos) {
  const motivo = datos.get("motivo").trim();
  const referenciaCaso = datos.get("referenciaCaso").trim();
  if (!motivo || !referenciaCaso) throw new Error("Escribe un motivo y una referencia de caso.");
  return { motivo, referenciaCaso };
}

function CamposCaso() {
  return (
    <>
      <label className={styles.campo}>
        Motivo
        <textarea name="motivo" rows={2} required />
      </label>
      <label className={styles.campo}>
        Referencia de caso
        <input name="referenciaCaso" required />
      </label>
    </>
  );
}

function Restricciones({ restricciones, mercados, actualizar }) {
  const [id, setId] = useState(null);
  const [aviso, setAviso] = useState("");
  const seleccionada = restricciones.find((item) => item.id === id && item.activa);
  return (
    <>
      {mercados.length > 0 && (
        <Formulario
          nombre="Crear restricción"
          accion="Crear restricción"
          texto="Restricción creada."
          validar={(datos) => {
            const mercado = datos.get("mercado");
            if (!mercados.some(({ codigo }) => codigo === mercado))
              throw new Error("Selecciona un mercado válido.");
            return { mercado, ...validarCaso(datos) };
          }}
          guardar={api.crearRestriccion}
          onGuardado={(guardado, form) => {
            actualizar((lista) => [guardado, ...lista]);
            form.reset();
          }}
        >
          <label className={styles.campo}>
            Mercado que quieres restringir
            <select name="mercado" required>
              {mercados.map(({ codigo }) => (
                <option key={codigo}>{codigo}</option>
              ))}
            </select>
          </label>
          <CamposCaso />
        </Formulario>
      )}
      <h3>Restricciones registradas</h3>
      {aviso && (
        <p role="status" className={styles.exito}>
          {aviso}
        </p>
      )}
      {restricciones.length === 0 ? (
        <p>No hay restricciones registradas.</p>
      ) : (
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
              {item.activa && (
                <button
                  type="button"
                  onClick={() => {
                    setAviso("");
                    setId(item.id === id ? null : item.id);
                  }}
                  aria-expanded={seleccionada?.id === item.id}
                >
                  Levantar restricción de {item.mercado}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {seleccionada && (
        <Formulario
          key={id}
          nombre="Levantar restricción"
          accion="Confirmar levantamiento"
          texto="Restricción levantada."
          validar={() => seleccionada}
          guardar={(restriccion) => api.levantarRestriccion(restriccion)}
          onGuardado={(guardado) => {
            actualizar((lista) => actualizarElemento(lista, guardado));
            setAviso("Restricción levantada.");
          }}
        >
          <h3>Levantar restricción de {seleccionada.mercado}</h3>
          <p className={styles.ayuda}>
            La restricción queda en el histórico como levantada. El evento de auditoría registra
            quién la levantó.
          </p>
        </Formulario>
      )}
    </>
  );
}

function validarReparto(datos) {
  const porcentajes = ["porcentajePlataforma", "porcentajeComisionista"].map((campo) => {
    const valor = datos.get(campo).trim().replace(",", ".");
    return /^\d{1,3}(\.\d{1,2})?$/.test(valor) ? Math.round(Number(valor) * 100) : NaN;
  });
  if (porcentajes.some((valor) => !Number.isFinite(valor) || valor > 10000)) {
    throw new Error("Ingresa porcentajes entre 0 y 100 con máximo dos decimales.");
  }
  if (porcentajes[0] + porcentajes[1] !== 10000) {
    throw new Error("El reparto de comisión debe sumar 100 %.");
  }
  return {
    porcentajePlataforma: porcentajes[0] / 100,
    porcentajeComisionista: porcentajes[1] / 100,
  };
}

function EditorUsuario({ usuario, actualizar }) {
  const [rol, setRol] = useState(usuario.rol);
  const [certificado, setCertificado] = useState(Boolean(usuario.certificado));
  // El backend no devuelve la licencia: solo se pide cuando hay que enviar la certificación,
  // es decir, al volverlo comisionista o al cambiar si está certificado.
  const certificar =
    rol === "COMISIONISTA" &&
    (usuario.rol !== "COMISIONISTA" || certificado !== Boolean(usuario.certificado));
  return (
    <Formulario
      nombre="Editar usuario"
      accion="Guardar usuario"
      texto="Usuario actualizado."
      validar={(datos) => {
        const nuevoRol = datos.get("rol");
        if (!Object.hasOwn(roles, nuevoRol)) throw new Error("Selecciona un rol válido.");
        if (nuevoRol === "COMISIONISTA" && usuario.rol !== "COMISIONISTA" && !certificado) {
          throw new Error("Para asignar el rol Comisionista primero marca la certificación.");
        }
        const numeroLicencia = (datos.get("numeroLicencia") ?? "").trim();
        const entidadCertificadora = (datos.get("entidadCertificadora") ?? "").trim();
        if (certificar && (!numeroLicencia || !entidadCertificadora)) {
          throw new Error("Indica el número de licencia y la entidad certificadora.");
        }
        return {
          rol: nuevoRol,
          certificar,
          certificado: nuevoRol === "COMISIONISTA" && certificado,
          numeroLicencia,
          entidadCertificadora,
        };
      }}
      guardar={(datos) => api.actualizarUsuario(usuario.id, datos)}
      onGuardado={(guardado) => actualizar((lista) => actualizarElemento(lista, guardado))}
    >
      <label className={styles.campo}>
        Rol
        <select name="rol" value={rol} onChange={(evento) => setRol(evento.target.value)} required>
          {Object.entries(roles).map(([id, etiqueta]) => (
            <option key={id} value={id}>
              {etiqueta}
            </option>
          ))}
        </select>
      </label>
      {rol === "COMISIONISTA" && (
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            name="certificado"
            checked={certificado}
            onChange={(evento) => setCertificado(evento.target.checked)}
          />{" "}
          Comisionista certificado
        </label>
      )}
      {certificar && (
        <>
          <label className={styles.campo}>
            Número de licencia
            <input name="numeroLicencia" />
          </label>
          <label className={styles.campo}>
            Entidad certificadora
            <input name="entidadCertificadora" />
          </label>
          <p className={styles.ayuda}>La certificación vale un año desde hoy.</p>
        </>
      )}
    </Formulario>
  );
}

function descripcionCertificacion(c) {
  const hoy = new Date().toISOString().slice(0, 10);
  let estado = c.certificadoHasta ? `vigente hasta ${c.certificadoHasta}` : "sin vencimiento";
  if (!c.activo) estado = "inactiva";
  else if (c.certificadoHasta && c.certificadoHasta < hoy)
    estado = `vencida el ${c.certificadoHasta}`;
  return `Licencia ${c.numeroLicencia} · ${c.entidadCertificadora} · ${estado}`;
}

function Usuarios({ usuarios, actualizar }) {
  const [id, setId] = useState(usuarios[0]?.id);
  const usuario = usuarios.find((item) => item.id === id);
  if (!usuario) return <p>No hay usuarios disponibles.</p>;
  return (
    <>
      <label className={styles.campo}>
        Usuario
        <select value={id} onChange={(evento) => setId(evento.target.value)}>
          {usuarios.map((item) => (
            <option key={item.id} value={item.id}>
              {[item.nombre, item.correo, roles[item.rol] ?? item.rol].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      </label>
      <dl className={styles.ayuda} aria-label="Datos del usuario">
        <dt>Correo</dt>
        <dd>{usuario.correo ?? "—"}</dd>
        <dt>Rol actual</dt>
        <dd>{roles[usuario.rol] ?? usuario.rol}</dd>
        {usuario.certificacion && (
          <>
            <dt>Certificación</dt>
            <dd>{descripcionCertificacion(usuario.certificacion)}</dd>
          </>
        )}
      </dl>
      <EditorUsuario key={id} usuario={usuario} actualizar={actualizar} />
    </>
  );
}

async function cargarRestricciones(opciones) {
  const [lista, mercados] = await Promise.all([
    api.listarRestricciones(opciones),
    api.listarHorarios(opciones),
  ]);
  return { lista, mercados };
}

export default function AdministracionPage() {
  return (
    <div className={styles.main}>
      <header>
        <h1>Administración</h1>
        <p>Configura los mercados, el reparto de comisiones y los accesos del equipo.</p>
      </header>
      <div className={styles.grid}>
        <Seccion id="horarios" titulo="Horarios de mercado" cargar={api.listarHorarios}>
          {(mercados, actualizar) => <Horarios mercados={mercados} actualizar={actualizar} />}
        </Seccion>
        <Seccion id="comisiones" titulo="Reparto de comisión" cargar={api.obtenerParametros}>
          {(parametros, actualizar) => (
            <Formulario
              nombre="Editar reparto de comisión"
              accion="Guardar reparto"
              texto="Reparto de comisión actualizado."
              validar={validarReparto}
              guardar={api.actualizarParametros}
              onGuardado={(guardado) => actualizar(() => guardado)}
            >
              <div className={styles.camposDobles}>
                <label className={styles.campo}>
                  Plataforma (%)
                  <input
                    name="porcentajePlataforma"
                    inputMode="decimal"
                    defaultValue={parametros.porcentajePlataforma}
                    required
                  />
                </label>
                <label className={styles.campo}>
                  Comisionista (%)
                  <input
                    name="porcentajeComisionista"
                    inputMode="decimal"
                    defaultValue={parametros.porcentajeComisionista}
                    required
                  />
                </label>
              </div>
              <p className={styles.ayuda}>Los porcentajes deben sumar 100 %.</p>
            </Formulario>
          )}
        </Seccion>
        <Seccion id="restricciones" titulo="Restricciones de mercado" cargar={cargarRestricciones}>
          {({ lista, mercados }, actualizar) => (
            <Restricciones
              restricciones={lista}
              mercados={mercados}
              actualizar={(cambiar) =>
                actualizar((actual) => ({ ...actual, lista: cambiar(actual.lista) }))
              }
            />
          )}
        </Seccion>
        <Seccion id="usuarios" titulo="Roles y certificaciones" cargar={api.listarUsuarios}>
          {(usuarios, actualizar) => <Usuarios usuarios={usuarios} actualizar={actualizar} />}
        </Seccion>
      </div>
    </div>
  );
}
