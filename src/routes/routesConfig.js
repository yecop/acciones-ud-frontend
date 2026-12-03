import { ROLES } from "../auth/roles.js";

/** Rutas públicas. */
export const RUTAS = {
  ingreso: "/ingreso",
  verificacion: "/verificacion",
  registro: "/registro",
  sinAcceso: "/sin-acceso",
  fondos: "/portafolio/fondos",
};

/**
 * Rutas protegidas y roles que pueden verlas. Fuente única para el router y la navegación:
 * el menú de cada rol se arma filtrando esta lista.
 * `pendiente` indica la tarea del backlog que construirá la pantalla real.
 */
export const RUTAS_PROTEGIDAS = [
  { id: "panel", path: "/panel", titulo: "Panel", roles: [ROLES.INV] },
  {
    id: "acciones",
    path: "/acciones",
    titulo: "Acciones",
    roles: [ROLES.INV, ROLES.COM],
  },
  {
    id: "operar",
    path: "/operar",
    titulo: "Operar",
    // El comisionista opera por propuestas; /ordenes sin inversionistaId le responde 400.
    roles: [ROLES.INV],
  },
  {
    id: "historial",
    path: "/historial",
    titulo: "Historial",
    roles: [ROLES.INV],
  },
  {
    id: "portafolio",
    path: "/portafolio",
    titulo: "Portafolio y órdenes",
    roles: [ROLES.INV],
  },
  {
    id: "premium",
    path: "/premium",
    titulo: "Premium",
    roles: [ROLES.INV],
  },
  {
    id: "perfil",
    path: "/perfil",
    titulo: "Perfil",
    // El perfil y las preferencias son del inversionista (el backend responde 403 a otros roles).
    roles: [ROLES.INV],
  },
  {
    id: "mi-comisionista",
    path: "/mi-comisionista",
    titulo: "Mi comisionista",
    roles: [ROLES.INV],
  },
  {
    id: "comisionista",
    path: "/comisionista",
    titulo: "Mis clientes",
    roles: [ROLES.COM],
  },
  {
    id: "estrategias",
    path: "/estrategias",
    titulo: "Estrategias",
    roles: [ROLES.COM],
  },
  {
    id: "propuestas",
    path: "/propuestas",
    titulo: "Propuestas",
    roles: [ROLES.INV, ROLES.COM],
  },
  {
    id: "admin",
    path: "/admin",
    titulo: "Administración",
    roles: [ROLES.ADM],
  },
  {
    id: "auditoria",
    path: "/auditoria",
    titulo: "Auditoría",
    roles: [ROLES.LEG],
  },
  {
    id: "reportes",
    path: "/reportes",
    titulo: "Reportes",
    roles: [ROLES.INV, ROLES.COM, ROLES.LEG, ROLES.JD],
  },
];

/** Pantalla a la que va cada rol después de iniciar sesión. */
export const RUTA_INICIAL_POR_ROL = {
  [ROLES.INV]: "/panel",
  [ROLES.COM]: "/comisionista",
  [ROLES.ADM]: "/admin",
  [ROLES.LEG]: "/auditoria",
  [ROLES.JD]: "/reportes",
};

export function rutaDeNavegacion(id) {
  return RUTAS_PROTEGIDAS.find((r) => r.id === id)?.path ?? "/";
}

export function rutasDelRol(rol) {
  return RUTAS_PROTEGIDAS.filter((r) => r.roles.includes(rol));
}

export function menuDelRol(rol, pathname) {
  return rutasDelRol(rol).map(({ id, titulo, path }) => ({
    id,
    label: titulo,
    active: pathname === path || pathname.startsWith(`${path}/`),
  }));
}
