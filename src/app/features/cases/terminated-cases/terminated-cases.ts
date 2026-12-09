import { Component, OnInit, ViewChild, AfterViewInit, inject } from '@angular/core';
import { CaseService } from '../../../core/services/case.service';
import { AuthService } from '../../../core/services/auth.service';
import { ActivatedRoute, Router } from '@angular/router';
import { Case } from '../../../core/models/case.model';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { MatSort, Sort } from '@angular/material/sort';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { isInsolvenciaScope } from '../../../core/utils/case-scope.util';

// Mismo listado/filtros que Cases, pero restringido a los casos cuya última
// etapa registrada es "TERMINACIÓN" (ver CaseService.isTerminated) — es la
// única noción de "caso cerrado" que existe hoy en la app, ya que el modelo
// de datos de cierre (CaseClosure) no tiene ninguna pantalla que lo edite.
@Component({
  selector: 'app-terminated-cases',
  standalone: false,
  templateUrl: './terminated-cases.html',
  styleUrls: ['./terminated-cases.css']
})
export class TerminatedCases implements OnInit, AfterViewInit {
  private _liveAnnouncer = inject(LiveAnnouncer);
  displayedColumns: string[] = ['radicado', 'defendantName', 'document', 'terminatedAt', 'actions'];
  dataSource = new MatTableDataSource<Case>([]);

  filterRadicado = '';
  filterNombre = '';
  filterDocumento = '';

  get isAdmin(): boolean {
    return this.auth.hasRole('r-admin');
  }

  // true cuando esta pantalla está montada bajo /insolvencias/terminated
  // (ver app-routing.module.ts) en vez de /cases/terminated.
  isInsolvencia = false;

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

    if (this.isAdmin) {
      this.displayedColumns = ['radicado', 'defendantName', 'document', 'terminatedAt', 'delete', 'actions'];
    }

    this.caseService.getCases(this.isInsolvencia).subscribe(cases => {
      this.dataSource.data = cases.filter(c => this.caseService.isTerminated(c));
    });

    this.dataSource.filterPredicate = (c: Case, filter: string) => {
      const f = JSON.parse(filter || '{}');
      const radicado = c.process.radicado?.toLowerCase() || '';
      const name = this.getDefendantName(c).toLowerCase();
      const document = this.getDocument(c).toLowerCase();

      return (!f.radicado || radicado.includes(f.radicado)) &&
        (!f.nombre || name.includes(f.nombre)) &&
        (!f.documento || document.includes(f.documento));
    };

    this.dataSource.sortingDataAccessor = (c: Case, column: string) => {
      switch (column) {
        case 'radicado':
          return c.process.radicado?.toLowerCase() || '';
        case 'defendantName':
          return this.getDefendantName(c).toLowerCase();
        case 'document':
          return this.getDocument(c).toLowerCase();
        case 'terminatedAt':
          return this.getTerminatedAt(c) ?? '';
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
      documento: this.filterDocumento.trim().toLowerCase()
    });

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  clearFilters() {
    this.filterRadicado = '';
    this.filterNombre = '';
    this.filterDocumento = '';
    this.applyFilters();
  }

  getDefendant(c: Case): any | null {
    const parties = c.partiesInfo as any[];
    if (!Array.isArray(parties)) return null;
    return parties.find(p => p.processRole === 'DEMANDADO') ?? null;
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

  // Fecha de la etapa "TERMINACIÓN" misma (la más reciente del caso, que es
  // justo la que lo califica como terminado — ver CaseService.isTerminated).
  getTerminatedAt(c: Case): string | null {
    const stages = c.processStages;
    if (!stages || stages.length === 0) return null;
    const latest = [...stages].sort((a, b) => b.id - a.id)[0];
    return latest.createdAt ?? null;
  }

  editCase(c: Case) {
    this.router.navigate([this.isInsolvencia ? '/insolvencias' : '/cases', c.id, 'edit']);
  }

  // Solo un admin ve el botón (ver terminated-cases.html); el backend
  // también lo exige por su cuenta, esto no es la única barrera.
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

  announceSortChange(sortState: Sort) {
    if (sortState.direction) {
      this._liveAnnouncer.announce(`Sorted ${sortState.direction}ending`);
    } else {
      this._liveAnnouncer.announce('Sorting cleared');
    }
  }
}
