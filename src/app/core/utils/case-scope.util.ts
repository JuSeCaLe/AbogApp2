import { ActivatedRoute, ActivatedRouteSnapshot } from '@angular/router';
import { Case } from '../models/case.model';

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

const INSOLVENCIA_PROCESS_TYPE_NAME = 'INSOLVENCIA';

// En Insolvencia los roles procesales quedan al revés que en el resto de
// casos (ver case-create.ts): el Demandado queda anclado al banco (siempre
// el mismo) y el cliente real es el Demandante. Los listados/títulos deben
// seguir identificando el caso por su cliente, así que acá se resuelve cuál
// de las dos partes es "la persona" según el tipo de proceso.
export function getClientParty(c: Case): any | null {
  const parties = c.partiesInfo as any[];
  if (!Array.isArray(parties)) return null;

  const processType = String((c.process as any)?.processType ?? '').trim().toUpperCase();
  const role = processType === INSOLVENCIA_PROCESS_TYPE_NAME ? 'DEMANDANTE' : 'DEMANDADO';

  return parties.find(p => p.processRole === role) ?? null;
}

export function getClientName(c: Case): string {
  const party = getClientParty(c);
  if (!party?.person) return '-';
  return String(party.person).split('|')[0]?.trim() || '-';
}
