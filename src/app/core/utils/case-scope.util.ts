import { ActivatedRoute, ActivatedRouteSnapshot } from '@angular/router';

// El módulo Insolvencias reutiliza los mismos componentes de Casos (lista,
// alta, edición, terminados), montados aparte en /insolvencias con
// data: { insolvencia: true } (ver app-routing.module.ts). Ese `data` vive en
// la ruta con loadChildren y no se hereda a las rutas hijas del módulo
// cargado, así que se detecta subiendo manualmente por la cadena de rutas
// padre en vez de leer solo route.snapshot.data.
export function isInsolvenciaScope(route: ActivatedRoute): boolean {
  let snapshot: ActivatedRouteSnapshot | null = route.snapshot;
  while (snapshot) {
    if (snapshot.data?.['insolvencia']) return true;
    snapshot = snapshot.parent;
  }
  return false;
}
