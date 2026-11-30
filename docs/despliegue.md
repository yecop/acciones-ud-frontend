# Despliegue de la demo

La demo es la aplicación con datos simulados (MSW), publicada como sitio estático en GitHub Pages. No necesita backend.

## Cómo se publica

El flujo `.github/workflows/deploy-demo.yml` se ejecuta con cada push a `main` (y a mano desde la pestaña Actions):

1. Instala dependencias con `npm ci`.
2. Compila con `npx vite build --mode mock --base=/<repositorio>/`.
3. Sube `dist/` y lo publica en GitHub Pages.

La dirección queda en `https://<organización>.github.io/<repositorio>/`. Las rutas usan `HashRouter`, así que no hacen falta reglas de reescritura.

## Activación (una sola vez)

En el repositorio: **Settings > Pages > Build and deployment > Source: GitHub Actions**. Requiere permisos de administrador.

## Probar el sitio antes de publicar

```bash
npx vite build --mode mock --base=/acciones-ud-frontend/
```

Copia `dist/` dentro de una carpeta llamada `acciones-ud-frontend`, sírvela con cualquier servidor estático y abre `/acciones-ud-frontend/#/ingreso`. Cuentas y código en `docs/demo.md`.

## Versión contra el backend real

Para producción real se compila sin `--mode mock` y con `VITE_API_BASE_URL` apuntando al backend (ver README). Ese despliegue depende de definir servidor, dominio y certificado con el equipo.
