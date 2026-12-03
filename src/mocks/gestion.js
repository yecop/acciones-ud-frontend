import { http as rest, HttpResponse } from "msw";
import { nuevoUuid } from "../api/httpClient.js";
import { MERCADOS, monto } from "./mercadosData.js";

const ADM = "ADMINISTRADOR";
const LEG = "LEGAL";
const JD = "JUNTA_DIRECTIVA";
const INV = "INVERSIONISTA";
const COM = "COMISIONISTA";
const ROLES = [ADM, LEG, JD, INV, COM];
const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function fechaValida(fecha) {
  return (
    FECHA.test(fecha) &&
    Number.isFinite(Date.parse(fecha)) &&
    new Date(fecha).toISOString().startsWith(fecha)
  );
}

function filtrarPeriodo(datos, { desde, hasta }) {
  return datos.filter(({ fecha }) => {
    const dia = fecha.slice(0, 10);
    return (!desde || dia >= desde) && (!hasta || dia <= hasta);
  });
}

export function crearHandlersGestion({ raiz, db, protegido, error, leerCuerpo, pagina }) {
  function eventosIniciales() {
    const orden = db.trading.ordenes.find((item) => item.historial.length > 1);
    if (!orden) return [];
    const ultimo = orden.historial.at(-1);
    return [
      {
        id: nuevoUuid(),
        tipo: "ORDEN_ESTADO_CAMBIADO",
        actorId: ultimo.actor?.id,
        referenciaId: orden.id,
        fecha: ultimo.fecha,
        traceId: ultimo.traceId,
      },
    ];
  }

  const estado = () =>
    (db.gestion ??= {
      mercados: MERCADOS.map((mercado) => ({ ...mercado, feriados: [] })),
      usuarios: db.usuarios.map(({ id, nombre, rol }) => ({
        id,
        nombre,
        rol,
        certificado: rol === COM,
      })),
      parametros: [
        {
          clave: "comision.reparto.plataforma",
          valor: "60.00",
          descripcion: "Porcentaje de la comisión para Acciones UD con comisionista",
        },
        {
          clave: "comision.reparto.comisionista",
          valor: "40.00",
          descripcion: "Porcentaje de la comisión para el comisionista",
        },
      ],
      restricciones: [],
      eventos: eventosIniciales(),
    });
  const invalidar = (request, campo, problema) =>
    error(request, 400, "VALIDACION_FALLIDA", problema, { detalles: [{ campo, problema }] });
  const noEncontrado = (request) => error(request, 404, "NO_ENCONTRADO", "Registro no encontrado.");

  const registrar = ({ request, usuario }, tipo, referenciaId) => {
    estado().eventos.unshift({
      id: nuevoUuid(),
      tipo,
      actorId: usuario.id,
      referenciaId,
      fecha: new Date().toISOString(),
      traceId: request.headers.get("X-Trace-Id") ?? nuevoUuid(),
    });
  };

  const periodo = (url) => ({
    desde: url.searchParams.get("desde"),
    hasta: url.searchParams.get("hasta"),
  });
  const filtrar = (request, consultar) => {
    const fechas = periodo(new URL(request.url));
    for (const [campo, fecha] of Object.entries(fechas)) {
      if (fecha && !fechaValida(fecha)) return invalidar(request, campo, "Usa una fecha válida.");
    }
    if (fechas.desde && fechas.hasta && fechas.desde > fechas.hasta) {
      return invalidar(request, "hasta", "La fecha final debe ser igual o posterior a la inicial.");
    }
    return consultar(fechas);
  };

  return [
    rest.put(
      `${raiz}/admin/mercados/:codigo/horario`,
      protegido([ADM], async (ctx) => {
        const { request, params } = ctx;
        const mercado = estado().mercados.find(({ codigo }) => codigo === params.codigo);
        if (!mercado) return noEncontrado(request);
        const datos = await leerCuerpo(request);
        const { zonaHoraria, horaApertura, horaCierre } = { ...mercado, ...datos };
        if (typeof zonaHoraria !== "string" || !zonaHoraria.trim()) {
          return invalidar(request, "zonaHoraria", "Indica la zona horaria del mercado.");
        }
        if (!HORA.test(horaApertura))
          return invalidar(request, "horaApertura", "Indica una hora válida.");
        if (!HORA.test(horaCierre) || horaCierre <= horaApertura) {
          return invalidar(request, "horaCierre", "El cierre debe ser posterior a la apertura.");
        }
        Object.assign(mercado, { zonaHoraria, horaApertura, horaCierre });
        registrar(ctx, "HORARIO_ACTUALIZADO", mercado.codigo);
        return HttpResponse.json({ codigo: mercado.codigo, zonaHoraria, horaApertura, horaCierre });
      })
    ),
    rest.post(
      `${raiz}/admin/mercados/:codigo/feriados`,
      protegido([ADM], async ({ request, params }) => {
        const mercado = estado().mercados.find(({ codigo }) => codigo === params.codigo);
        if (!mercado) return noEncontrado(request);
        const { fecha } = await leerCuerpo(request);
        if (!fechaValida(fecha)) return invalidar(request, "fecha", "Indica una fecha válida.");
        if (!mercado.feriados.includes(fecha)) mercado.feriados.push(fecha);
        return HttpResponse.json(
          { codigo: mercado.codigo, feriados: mercado.feriados },
          { status: 201 }
        );
      })
    ),
    rest.delete(
      `${raiz}/admin/mercados/:codigo/feriados/:fecha`,
      protegido([ADM], ({ request, params }) => {
        const mercado = estado().mercados.find(({ codigo }) => codigo === params.codigo);
        if (!mercado) return noEncontrado(request);
        mercado.feriados = mercado.feriados.filter((fecha) => fecha !== params.fecha);
        return HttpResponse.json({ codigo: mercado.codigo, feriados: mercado.feriados });
      })
    ),
    rest.get(
      `${raiz}/admin/usuarios`,
      protegido([ADM], () => HttpResponse.json(estado().usuarios))
    ),
    rest.get(
      `${raiz}/admin/comisionistas`,
      protegido([ADM], () =>
        HttpResponse.json(
          estado()
            .usuarios.filter((u) => u.numeroLicencia)
            .map((u) => ({
              usuarioId: u.id,
              numeroLicencia: u.numeroLicencia,
              entidadCertificadora: u.entidadCertificadora,
              certificadoDesde: u.certificadoDesde ?? null,
              certificadoHasta: u.certificadoHasta ?? null,
              activo: Boolean(u.certificado),
            }))
        )
      )
    ),
    rest.put(
      `${raiz}/admin/comisionistas/:id/certificacion`,
      protegido([ADM], async (ctx) => {
        const { request, params } = ctx;
        const usuario = estado().usuarios.find(({ id }) => id === params.id);
        if (!usuario) return noEncontrado(request);
        const datos = await leerCuerpo(request);
        for (const campo of ["numeroLicencia", "entidadCertificadora"]) {
          if (typeof datos[campo] !== "string" || !datos[campo].trim()) {
            return invalidar(request, campo, "El campo es obligatorio");
          }
        }
        if (typeof datos.activo !== "boolean") {
          return invalidar(request, "activo", "Debe indicarse si la certificación queda activa");
        }
        Object.assign(usuario, {
          certificado: datos.activo,
          certificadoDesde: datos.certificadoDesde ?? null,
          certificadoHasta: datos.certificadoHasta ?? null,
          numeroLicencia: datos.numeroLicencia.trim(),
          entidadCertificadora: datos.entidadCertificadora.trim(),
        });
        registrar(ctx, "USUARIO_ACTUALIZADO", usuario.id);
        return HttpResponse.json({ usuarioId: usuario.id, ...datos });
      })
    ),
    rest.put(
      `${raiz}/admin/usuarios/:id/rol`,
      protegido([ADM], async (ctx) => {
        const { request, params } = ctx;
        const usuario = estado().usuarios.find(({ id }) => id === params.id);
        if (!usuario) return noEncontrado(request);
        const { rol: pedido } = await leerCuerpo(request);
        const rol = pedido === "ADMIN" ? ADM : pedido;
        if (!ROLES.includes(rol)) return invalidar(request, "rol", "Selecciona un rol válido.");
        if (usuario.rol === rol) return HttpResponse.json({ usuarioId: usuario.id, rol });
        if (rol === COM && !usuario.certificado) {
          return invalidar(
            request,
            "rol",
            "Antes de asignar COMISIONISTA debe aprobarse su certificación"
          );
        }
        Object.assign(usuario, { rol, certificado: rol === COM && usuario.certificado });
        registrar(ctx, "USUARIO_ACTUALIZADO", usuario.id);
        return HttpResponse.json({ usuarioId: usuario.id, rol });
      })
    ),
    rest.get(
      `${raiz}/admin/parametros`,
      protegido([ADM], () => HttpResponse.json(estado().parametros))
    ),
    rest.put(
      `${raiz}/admin/parametros/:clave`,
      protegido([ADM], async (ctx) => {
        const { request, params } = ctx;
        const parametro = estado().parametros.find(({ clave }) => clave === params.clave);
        if (!parametro) return noEncontrado(request);
        const { valor } = await leerCuerpo(request);
        const numero = Number(valor);
        if (typeof valor !== "string" || !/^\d{1,3}(\.\d{1,2})?$/.test(valor) || numero > 100) {
          return invalidar(request, "valor", "El porcentaje debe estar entre 0 y 100");
        }
        parametro.valor = numero.toFixed(2);
        registrar(ctx, "PARAMETROS_ACTUALIZADOS", parametro.clave);
        return HttpResponse.json(parametro);
      })
    ),
    rest.get(
      `${raiz}/auditoria/eventos`,
      protegido([LEG], ({ request }) =>
        filtrar(request, (fechas) => {
          const url = new URL(request.url);
          const tipo = url.searchParams.get("tipo");
          const referencia = url.searchParams.get("referenciaId");
          const eventos = filtrarPeriodo(estado().eventos, fechas).filter(
            (evento) =>
              (!tipo || evento.tipo === tipo) && (!referencia || evento.referenciaId === referencia)
          );
          return HttpResponse.json(pagina(eventos, url));
        })
      )
    ),
    rest.get(
      `${raiz}/auditoria/ordenes/:id/historial`,
      protegido([LEG], ({ params, request }) => {
        const orden = db.trading.ordenes.find(({ id }) => id === params.id);
        return orden
          ? HttpResponse.json({ ordenId: orden.id, estados: orden.historial })
          : noEncontrado(request);
      })
    ),
    rest.get(
      `${raiz}/restricciones`,
      protegido([ADM, LEG], () => HttpResponse.json(estado().restricciones))
    ),
    rest.post(
      `${raiz}/admin/mercados/:codigo/restricciones`,
      protegido([ADM], async (ctx) => {
        const { request, params } = ctx;
        const mercado = estado().mercados.find(({ codigo }) => codigo === params.codigo);
        if (!mercado) return noEncontrado(request);
        const datos = await leerCuerpo(request);
        if (typeof datos.motivo !== "string" || !datos.motivo.trim()) {
          return invalidar(request, "motivo", "El motivo es obligatorio");
        }
        if (datos.motivo.trim().length > 200) {
          return invalidar(request, "motivo", "El motivo no puede superar 200 caracteres");
        }
        if (!Number.isFinite(Date.parse(datos.iniciaEn))) {
          return invalidar(request, "iniciaEn", "Indica una fecha de inicio válida.");
        }
        const restriccion = {
          id: nuevoUuid(),
          mercado: mercado.codigo,
          motivo: datos.motivo.trim(),
          activa: true,
        };
        estado().restricciones.unshift(restriccion);
        registrar(ctx, "RESTRICCION_CREADA", restriccion.id);
        return HttpResponse.json(
          { codigo: mercado.codigo, operacion: "RESTRICCION_ALTA", entidadId: restriccion.id },
          { status: 201 }
        );
      })
    ),
    rest.delete(
      `${raiz}/admin/mercados/:codigo/restricciones/:id`,
      protegido([ADM], (ctx) => {
        const restriccion = estado().restricciones.find(
          ({ id, mercado }) => id === ctx.params.id && mercado === ctx.params.codigo
        );
        if (!restriccion) return noEncontrado(ctx.request);
        if (restriccion.activa) {
          restriccion.activa = false;
          registrar(ctx, "RESTRICCION_LEVANTADA", restriccion.id);
        }
        return HttpResponse.json({
          codigo: restriccion.mercado,
          operacion: "RESTRICCION_BAJA",
          entidadId: restriccion.id,
        });
      })
    ),
    rest.get(
      `${raiz}/reportes`,
      protegido([INV, COM, JD, LEG], ({ usuario, request }) =>
        filtrar(request, (fechas) => {
          const fecha = new Date().toISOString().slice(0, 10);
          const titulo = {
            [INV]: "Resumen de inversiones",
            [COM]: "Resumen de comisiones",
            [JD]: "Informe empresarial",
            [LEG]: "Registro de auditoría",
          }[usuario.rol];
          const reportes = [{ id: usuario.rol, titulo, fecha, moneda: "USD", total: "125.00" }];
          return HttpResponse.json(filtrarPeriodo(reportes, fechas));
        })
      )
    ),
    // Misma forma que el backend (/reportes/usuario y /reportes/comisionista): solo lo que la
    // pantalla usa, las transacciones del periodo.
    ...[
      [`${raiz}/reportes/usuario`, [INV]],
      [`${raiz}/reportes/comisionista`, [COM]],
    ].map(([ruta, roles]) =>
      rest.get(
        ruta,
        protegido(roles, () =>
          HttpResponse.json({
            transacciones: {
              totalRegistros: 1,
              registros: [
                {
                  id: `tx-${roles[0]}`,
                  fecha: new Date().toISOString(),
                  ticker: "AAPL",
                  lado: "COMPRA",
                  cantidad: 1,
                  precio: "125.00",
                },
              ],
            },
          })
        )
      )
    ),
    rest.get(
      `${raiz}/reportes/dashboard`,
      protegido([JD], ({ request }) =>
        filtrar(request, (fechas) => {
          const fecha = new Date().toISOString().slice(0, 10);
          const ingresos = filtrarPeriodo(
            [
              { fecha, mercado: "NYSE", fuente: "COMISIONES", monto: "75.00" },
              { fecha, mercado: "NASDAQ", fuente: "COMISIONES", monto: "50.00" },
            ],
            fechas
          );
          const total = ingresos.reduce((suma, item) => suma + Number(item.monto), 0);
          return HttpResponse.json({ ingresos, total: monto(total), moneda: "USD" });
        })
      )
    ),
  ];
}
