import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { CaseService } from '../../core/services/case.service';
import { AuthService } from '../../core/services/auth.service';
import { Case } from '../../core/models/case.model';

type RichCase = Case & { alertColor: 'red' | 'orange' | 'green'; nextDueDate: Date | null };

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class Dashboard implements OnInit {
  cases: RichCase[] = [];
  loading = true;

  readonly urgentCols = ['defendant', 'processType', 'radicado', 'nextDate', 'actions'];
  readonly upcomingCols = ['defendant', 'processType', 'radicado', 'nextDate', 'actions'];
  readonly okCols = ['defendant', 'processType', 'radicado', 'actions'];

  // ===== Filtros =====
  processTypeFilter: string | null = null;
  courtFilter: string | null = null;
  coordinatorFilter: string | null = null;
  demandanteFilter: string | null = null;

  // ===== Paginación por pestaña (Vencidos / Próximos a vencer / Al día) =====
  // El tamaño de página es compartido entre las 3 tablas; el índice de
  // página es independiente para que cambiar de pestaña no pierda el lugar.
  pageSize = 5;
  readonly pageSizeOptions = [5, 10, 25];
  private urgentPageIndex = 0;
  private upcomingPageIndex = 0;
  private okPageIndex = 0;

  // Mismo criterio que en Casos: el filtro por Coordinador solo tiene
  // sentido para quien ve casos de restitución de Davivienda.
  get showCoordinatorFeature(): boolean {
    return this.auth.hasRole('r-admin') || this.auth.hasRole('Davivienda');
  }

  // Filtro por Demandante: solo lo ve el admin (igual que en Casos).
  get isAdmin(): boolean {
    return this.auth.hasRole('r-admin');
  }

  // Un usuario solo-insolvencias no tiene acceso al módulo de Casos normal,
  // así que su Dashboard debe mostrar únicamente sus casos de Insolvencia.
  get isInsolvenciaOnly(): boolean {
    return this.auth.isInsolvenciaOnly;
  }

  constructor(
    private caseService: CaseService,
    private auth: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    // Los casos terminados ya no se muestran acá — viven solo en el módulo
    // de Casos terminados (ver TerminatedCases).
    this.caseService.getCases(this.isInsolvenciaOnly).subscribe(c => {
      this.cases = c.filter(x => !this.caseService.isTerminated(x)) as RichCase[];
      this.loading = false;
      this.cdr.detectChanges();
    });
  }

  get totalCases(): number { return this.cases.length; }

  // Opciones de los selects, derivadas de los casos cargados (solo muestra
  // valores que realmente existen en los datos).
  get processTypeOptions(): string[] {
    return this.uniqueSorted(this.cases.map(c => c.process?.processType));
  }

  get courtOptions(): string[] {
    return this.uniqueSorted(this.cases.map(c => c.process?.court));
  }

  get coordinatorOptions(): string[] {
    return this.uniqueSorted(this.cases.map(c => c.coordinatorName));
  }

  get demandanteOptions(): string[] {
    return this.uniqueSorted(this.cases.map(c => c.demandanteRoleName));
  }

  private uniqueSorted(values: (string | undefined)[]): string[] {
    const set = new Set(values.filter((v): v is string => !!v));
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  // Casos con los filtros de tipo de proceso / juzgado aplicados (el estado
  // decide qué secciones se muestran, no qué filas se recortan).
  private get filteredCases(): RichCase[] {
    return this.cases.filter(c =>
      (!this.processTypeFilter || c.process?.processType === this.processTypeFilter) &&
      (!this.courtFilter || c.process?.court === this.courtFilter) &&
      (!this.coordinatorFilter || c.coordinatorName === this.coordinatorFilter) &&
      (!this.demandanteFilter || c.demandanteRoleName === this.demandanteFilter)
    );
  }

  get urgentCases(): RichCase[] { return this.filteredCases.filter(c => c.alertColor === 'red'); }
  get upcomingCases(): RichCase[] { return this.filteredCases.filter(c => c.alertColor === 'orange'); }
  get okCases(): RichCase[] { return this.filteredCases.filter(c => c.alertColor === 'green'); }

  get pagedUrgentCases(): RichCase[] { return this.paginate(this.urgentCases, this.urgentPageIndex); }
  get pagedUpcomingCases(): RichCase[] { return this.paginate(this.upcomingCases, this.upcomingPageIndex); }
  get pagedOkCases(): RichCase[] { return this.paginate(this.okCases, this.okPageIndex); }

  private paginate(items: RichCase[], pageIndex: number): RichCase[] {
    const start = pageIndex * this.pageSize;
    return items.slice(start, start + this.pageSize);
  }

  onUrgentPage(e: PageEvent): void {
    this.urgentPageIndex = e.pageIndex;
    this.pageSize = e.pageSize;
  }

  onUpcomingPage(e: PageEvent): void {
    this.upcomingPageIndex = e.pageIndex;
    this.pageSize = e.pageSize;
  }

  onOkPage(e: PageEvent): void {
    this.okPageIndex = e.pageIndex;
    this.pageSize = e.pageSize;
  }

  get hasActiveFilters(): boolean {
    return !!this.processTypeFilter || !!this.courtFilter || !!this.coordinatorFilter || !!this.demandanteFilter;
  }

  // Cambiar cualquier filtro vuelve las 3 tablas a su primera página, para
  // no quedar "varado" en una página que ya no tiene filas.
  onFilterChange(): void {
    this.urgentPageIndex = 0;
    this.upcomingPageIndex = 0;
    this.okPageIndex = 0;
  }

  clearFilters(): void {
    this.processTypeFilter = null;
    this.courtFilter = null;
    this.coordinatorFilter = null;
    this.demandanteFilter = null;
    this.onFilterChange();
  }

  getDefendantName(c: Case): string {
    const parties = c.partiesInfo as any[];
    const d = parties?.find(p => p.processRole === 'DEMANDADO');
    return d?.person?.split('|')[0]?.trim() ?? '-';
  }

  daysUntilExpiry(date: Date | null | undefined): number | null {
    if (!date) return null;
    return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  }

  daysOverdue(date: Date | null | undefined): number | null {
    const d = this.daysUntilExpiry(date);
    return d !== null ? -d : null;
  }

  goToCase(c: Case): void {
    this.router.navigate([this.isInsolvenciaOnly ? '/insolvencias' : '/cases', c.id, 'edit']);
  }

  newCase(): void {
    this.router.navigate([this.isInsolvenciaOnly ? '/insolvencias/new' : '/cases/new']);
  }
}
