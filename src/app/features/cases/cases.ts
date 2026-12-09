import { Component, OnInit, ViewChild, AfterViewInit, inject } from '@angular/core';
import { CaseService } from '../../core/services/case.service';
import { AuthService } from '../../core/services/auth.service';
import { ActivatedRoute, Router } from '@angular/router';
import { Case } from '../../core/models/case.model';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { MatSort, Sort } from '@angular/material/sort';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { isInsolvenciaScope, getClientParty } from '../../core/utils/case-scope.util';
import { OptionFilter } from '../../core/utils/option-filter.util';

@Component({
  selector: 'app-cases',
  standalone: false,
  templateUrl: './cases.html',
  styleUrls: ['./cases.css']
})
export class Cases implements OnInit, AfterViewInit {
  private _liveAnnouncer = inject(LiveAnnouncer);
  displayedColumns: string[] = ['defendantName', 'document', 'observationsCount', 'alert', 'actions'];
  dataSource = new MatTableDataSource<Case>([]);

  filterRadicado = '';
  filterNombre = '';
  filterDocumento = '';
  filterDemandante: string | null = null;

  // Filtros por Nombre/Documento y columna de Coordinador: solo tienen
  // sentido para quien administra casos de restitución de Davivienda (ver
  // sidebar.html / coordinators parametric) — para el resto de usuarios el
  // listado queda igual que antes (solo filtro por Radicado).
  get showCoordinatorFeature(): boolean {
    return this.auth.hasRole('r-admin') || this.auth.hasRole('Davivienda');
  }

  get isAdmin(): boolean {
    return this.auth.hasRole('r-admin');
  }

  // true cuando esta pantalla está montada bajo /insolvencias (ver
  // app-routing.module.ts) en vez de /cases — mismo componente, listado
  // restringido a esos casos.
  isInsolvencia = false;

  // Opciones del filtro de Demandante, derivadas de los casos ya cargados
  // (solo el admin ve todos los demandantes a la vez, por eso solo él tiene este filtro).
  get demandanteOptions(): string[] {
    const set = new Set(this.dataSource.data.map(c => c.demandanteRoleName).filter((v): v is string => !!v));
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  demandanteFilterSearch = new OptionFilter<string>(() => this.demandanteOptions, d => d);

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private caseService: CaseService,
    private auth: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private dialog: MatDialog
  ) { }

  ngOnInit() {
    this.isInsolvencia = isInsolvenciaScope(this.route);

    this.displayedColumns = [
      'defendantName', 'document',
      ...(this.isAdmin ? ['demandante'] : []),
      ...(this.showCoordinatorFeature ? ['coordinator'] : []),
      'observationsCount', 'alert',
      ...(this.isAdmin ? ['delete'] : []),
      'actions'
    ];

    // Los casos terminados viven solo en /cases/terminated (o
    // /insolvencias/terminated, ver TerminatedCases) — acá se excluyen tanto
    // del listado como de cualquier filtro, no solo se ocultan visualmente.
    this.caseService.getCases(this.isInsolvencia).subscribe(cases => {
      this.dataSource.data = cases.filter(c => !this.caseService.isTerminated(c));
      this.demandanteFilterSearch.refresh();
    });

    this.dataSource.filterPredicate = (c: Case, filter: string) => {
      const f = JSON.parse(filter || '{}');
      const radicado = c.process.radicado?.toLowerCase() || '';
      const name = this.getDefendantName(c).toLowerCase();
      const document = this.getDocument(c).toLowerCase();
      const demandante = c.demandanteRoleName || '';

      return (!f.radicado || radicado.includes(f.radicado)) &&
        (!f.nombre || name.includes(f.nombre)) &&
        (!f.documento || document.includes(f.documento)) &&
        (!f.demandante || demandante === f.demandante);
    };

    this.dataSource.sortingDataAccessor = (c: Case, column: string) => {
      switch (column) {
        case 'defendantName':
          return this.getDefendantName(c).toLowerCase();
        case 'document':
          return this.getDocument(c).toLowerCase();
        case 'coordinator':
          return this.getCoordinatorName(c).toLowerCase();
        case 'demandante':
          return (c.demandanteRoleName || '').toLowerCase();
        case 'observationsCount':
          return this.getObservationsCount(c);
        default:
          return '';
      }
    };
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  applyFilters() {
    this.dataSource.filter = JSON.stringify({
      radicado: this.filterRadicado.trim().toLowerCase(),
      nombre: this.filterNombre.trim().toLowerCase(),
      documento: this.filterDocumento.trim().toLowerCase(),
      demandante: this.filterDemandante ?? ''
    });

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  clearFilters() {
    this.filterRadicado = '';
    this.filterNombre = '';
    this.filterDocumento = '';
    this.filterDemandante = null;
    this.applyFilters();
  }

  getCoordinatorName(c: Case): string {
    return c.coordinatorName || '-';
  }

  getDemandanteName(c: Case): string {
    return c.demandanteRoleName || '-';
  }

  getDefendant(c: Case): any | null {
    return getClientParty(c);
  }

  getDefendantName(c: Case): string {
    const defendant = this.getDefendant(c);
    if (!defendant?.person) return '-';

    const [name] = String(defendant.person).split('|');
    return name?.trim() || '-';
  }

  getDocument(c: Case): string {
    const defendant = this.getDefendant(c);
    if (!defendant?.person) return '-';

    const parts = String(defendant.person).split('|').map(x => x.trim());
    const type = parts[1] || 'CC';
    const number = parts[2] || '';

    return `${type} ${number}`.trim();
  }

  getObservationsCount(c: Case): number {
    return c.processStages?.length ?? 0;
  }

  getAlertClass(c: Case): 'red' | 'orange' | 'green' {
    return (c as any).alertColor ?? 'green';
  }

  getAlertLabel(c: Case): string {
    if (this.caseService.isSuspended(c)) return 'Suspendido';

    const color = (c as any).alertColor;
    if (color === 'red') return 'Vencido';
    if (color === 'orange') return 'Por vencer';
    return 'Al día';
  }

  editCase(c: Case) {
    this.router.navigate([this.isInsolvencia ? '/insolvencias' : '/cases', c.id, 'edit']);
  }

  newCase() {
    this.router.navigate([this.isInsolvencia ? '/insolvencias/new' : '/cases/new']);
  }

  // Solo un admin ve el botón (ver cases.html); el backend también lo exige
  // por su cuenta, esto no es la única barrera.
  deleteCase(c: Case) {
    const ref = this.dialog.open(ConfirmDialog, {
      width: '420px',
      panelClass: 'confirm-dialog-panel',
      data: {
        title: 'Eliminar caso',
        message: `¿Seguro que deseas eliminar el caso de "${this.getDefendantName(c)}"?\nEsta acción NO se puede deshacer.`,
        confirmText: 'Eliminar',
        cancelText: 'Cancelar'
      }
    });

    ref.afterClosed().subscribe((ok: boolean) => {
      if (!ok) return;
      this.caseService.deleteCase(c.id).subscribe(() => {
        this.dataSource.data = this.dataSource.data.filter(x => x.id !== c.id);
      });
    });
  }

  exporting = false;

  exportToExcel() {
    this.exporting = true;
    this.caseService.exportToExcel(this.isInsolvencia).subscribe({
      next: (blob) => {
        this.exporting = false;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        const today = new Date().toISOString().substring(0, 10).replace(/-/g, '');
        a.href = url;
        a.download = `casos_${today}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => { this.exporting = false; }
    });
  }

  announceSortChange(sortState: Sort) {
    if (sortState.direction) {
      this._liveAnnouncer.announce(`Sorted ${sortState.direction}ending`);
    } else {
      this._liveAnnouncer.announce('Sorting cleared');
    }
  }
}
