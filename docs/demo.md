# Guía de demo — Acciones UD

Recorrido para presentar la interfaz sin backend. Todo funciona con la API simulada (MSW).

## Arranque

```bash
npm install
npm start        # http://localhost:5173 con el mock activo
```

Contraseña de todas las cuentas: `Demo1234` · código MFA: `482913` (`111111` simula un código vencido).

## Cuentas

| Correo                 | Rol             | Qué mostrar                                                              |
| ---------------------- | --------------- | ------------------------------------------------------------------------ |
| `laura@correo.com`     | Inversionista   | Panel, operar, historial, portafolio, Premium, notificaciones            |
| `mateo@correo.com`     | Inversionista   | Cliente de Carlos: propuestas recibidas para aprobar, rechazar, firmar   |
| `valentina@correo.com` | Inversionista   | Cliente de Andrea P., sin propuestas: estado vacío y «no ve» lo de Mateo |
| `nuevo@correo.com`     | Inversionista   | Cuenta vacía: portafolio y órdenes sin datos                             |
| `carlos@correo.com`    | Comisionista    | Clientes, estrategias, crear y seguir propuestas                         |
| `admin@correo.com`     | Administrador   | Administración: horarios, restricciones, reparto de comisión, roles      |
| `legal@correo.com`     | Legal           | Auditoría: eventos, exportar CSV, trazabilidad y restricciones           |
| `junta@correo.com`     | Junta directiva | Reportes con dashboard: ingresos por periodo, mercado y fuente y CSV     |

El registro de una cuenta nueva (`#/registro`) deja el usuario «pendiente de alta»: no puede ingresar hasta que se habilite.

## Recorrido sugerido (10–12 min)

1. **Acceso y seguridad.** Ingreso con MFA de Laura; error de código; abrir `#/admin` con Laura → «no tienes acceso».
2. **Panel y acciones (Laura).** Panel con fondos, portafolio y gráfica; Acciones: filtrar por mercado y abrir una cotización.
   **Fondos:** desde Portafolio, «Depósitos y retiros»: depositar un monto, retirar (no puede superar el saldo disponible) y ver el historial de movimientos. En Premium, la suscripción se paga con la tarjeta de prueba de Stripe (4242 aprueba, 0002 rechaza).
3. **Órdenes.** Operar → Comprar con orden de mercado, límite, Stop Loss y Take Profit; el formulario bloquea combinaciones no permitidas y pide confirmar antes de programar. Con el mercado cerrado la orden se encola y muestra la próxima apertura.
4. **Historial.** Filtros, paginación en la URL, detalle de una orden y cancelación con confirmación.
5. **Notificaciones.** La campana cuenta no leídas; vistas Todas/Sin leer, filtro por tipo y enlace a la orden. Ejecutar o cancelar una orden genera su aviso. No consulta mientras la pestaña está oculta.
6. **Comisionista.** Con Carlos: clientes (solo los suyos), estrategias y crear una propuesta. Con Mateo: aprobar → firmar, o rechazar. Si Carlos abre por URL a un cliente ajeno (p. ej. Valentina), la app avisa que no está asignado a su cuenta y no muestra sus datos.
7. **Administración (Admin).** Cambiar el horario de un mercado y sus feriados, crear una restricción de mercado (pide motivo y referencia de caso) y levantarla, editar el reparto de comisión (plataforma y comisionista deben sumar 100 %) y los roles y certificaciones de los usuarios (para certificar a un comisionista se pide número de licencia y entidad certificadora; la certificación vale un año). Los feriados escritos se suman a los ya registrados.
8. **Auditoría (Legal).** Filtrar los eventos por tipo, referencia y fechas, descargar el reporte CSV, consultar la trazabilidad de una orden con su ID y revisar las restricciones de mercado (solo lectura: crearlas y levantarlas es de Admin, como en el backend). Los cambios que hizo Admin en el paso 7 aparecen como eventos.
9. **Reportes (Junta).** Aplicar un periodo, ver el dashboard empresarial (ingresos totales y su desglose por mercado y fuente) y descargar los CSV. Laura, Carlos y Legal también abren Reportes, pero ven solo la lista de reportes disponibles de su rol.
10. **Errores.** Sesión que vence (renovación automática), proveedor de cotizaciones caído y propuesta vencida (ver «Casos simulados»).

## Casos simulados (consola del navegador)

| Quiero mostrar…                       | Ejecutar en la consola                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| Mercado cerrado / orden encolada      | `__mock.mercadoAbierto("NYSE", false)`                                           |
| Volver al horario real                | `__mock.mercadoAbierto("NYSE", null)`                                            |
| Proveedor de cotizaciones caído (502) | `__mock.proveedorCaido(true)`                                                    |
| Cotización con dato antiguo           | `__mock.datoAntiguo("AAPL", 600)`                                                |
| Falla al enviar una orden             | `__mock.ordenes.fallar("PROVEEDOR_NO_DISPONIBLE")`                               |
| Respuestas lentas                     | `__mock.ordenes.latencia(2000)`                                                  |
| Ejecutar órdenes pendientes           | `__mock.ordenes.ejecutarPendientes()`                                            |
| Nueva notificación                    | `__mock.notificaciones.crear()`                                                  |
| Renovación automática del token       | `__mock.expirarToken()` y luego usar la app                                      |
| Propuesta vencida                     | `__mock.comisionista.vencer("<id>")` (ids en `__mock.comisionista.propuestas()`) |
| Volver al estado inicial              | `__mock.reiniciar()`                                                             |

Los datos del mock viven en memoria y recargar la página los restablece, salvo el perfil (nombre, celular, preferencias), el estado Premium y las sesiones, que se conservan en `sessionStorage` mientras la pestaña siga abierta. Para empezar de cero usa `__mock.reiniciar()` o cierra la pestaña.

## Qué es de verdad y qué es simulado

- La interfaz, las validaciones, los permisos por rol y el manejo de errores (403, 409, 5xx, red) son reales.
- Las cotizaciones, órdenes, saldos y propuestas vienen del mock; el contrato asumido está en [`trading-mock.md`](trading-mock.md), con las preguntas abiertas para backend.
- Administración, Auditoría y Reportes ya tienen pantallas: la interfaz, las validaciones y los permisos son reales; los datos (horarios, restricciones, eventos e ingresos) vienen del mock.
- El pago de Premium es de prueba y no genera cobros.

## Calidad

`npm test` (pruebas unitarias), `npm run test:e2e` (Playwright, escritorio y móvil, incluye permisos por rol y accesibilidad con axe) y el CI «Lint, build y pruebas».
