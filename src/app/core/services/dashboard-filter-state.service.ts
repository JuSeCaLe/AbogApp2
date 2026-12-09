import { Injectable } from '@angular/core';

export interface DashboardFilterState {
  processTypeFilter: string | null;
  courtFilter: string | null;
  coordinatorFilter: string | null;
  demandanteFilter: string | null;
}

// Guarda en memoria los últimos filtros del Dashboard mientras la app sigue
// abierta: al entrar a un caso desde ahí y volver, Dashboard los restaura en
// vez de arrancar en blanco. Vive en un servicio (no en el componente)
// porque Dashboard se destruye al navegar a /cases/:id/edit y se vuelve a
// crear al volver.
@Injectable({ providedIn: 'root' })
export class DashboardFilterStateService {
  private state: DashboardFilterState | null = null;

  save(state: DashboardFilterState): void {
    this.state = { ...state };
  }

  restore(): DashboardFilterState | null {
    return this.state ? { ...this.state } : null;
  }

  clear(): void {
    this.state = null;
  }
}
