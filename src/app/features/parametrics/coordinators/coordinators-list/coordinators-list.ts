import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, combineLatest, map, startWith } from 'rxjs';
import { Coordinator } from '../../../../core/models/coordinator.model';
import { CoordinatorService } from '../../../../core/services/coordinator.service';
import { FormControl } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-coordinators-list',
  standalone: false,
  templateUrl: './coordinators-list.html',
  styleUrl: './coordinators-list.css',
})
export class CoordinatorsList implements OnInit {
  items$!: Observable<Coordinator[]>;
  filtered$!: Observable<Coordinator[]>;
  search = new FormControl<string>('', { nonNullable: true });

  displayedColumns: string[] = ['name', 'description', 'createdAt', 'active', 'actions'];

  loading = false;
  error = '';

  constructor(
    private service: CoordinatorService,
    private router: Router,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.items$ = this.service.items$;
    this.reload();

    this.filtered$ = combineLatest([
      this.items$,
      this.search.valueChanges.pipe(startWith(this.search.value)),
    ]).pipe(
      map(([items, q]) => {
        const query = (q ?? '').trim().toLowerCase();
        if (!query) return items;
        return items.filter(x =>
          (x.name ?? '').toLowerCase().includes(query) ||
          (x.description ?? '').toLowerCase().includes(query)
        );
      })
    );
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.service.refresh().subscribe({
      next: () => (this.loading = false),
      error: (e) => {
        this.loading = false;
        this.error = e?.error?.message || 'No se pudieron cargar los coordinadores';
      },
    });
  }

  goNew(): void {
    this.router.navigate(['/parametrics/coordinators/new']);
  }

  goEdit(x: Coordinator): void {
    this.router.navigate(['/parametrics/coordinators', x.id]);
  }

  toggle(x: Coordinator): void {
    this.service.toggleActive(x.id).subscribe({
      error: (e) => (this.error = e?.error?.message || 'No se pudo cambiar el estado'),
    });
  }

  remove(x: Coordinator): void {
    const ref = this.dialog.open(ConfirmDialog, {
      width: '420px',
      panelClass: 'confirm-dialog-panel',
      data: {
        title: 'Eliminar Coordinador',
        message: `¿Seguro que deseas eliminar "${x.name}"?\nEsta acción NO se puede deshacer.`,
        confirmText: 'Eliminar',
        cancelText: 'Cancelar',
      },
    });

    ref.afterClosed().subscribe((ok: boolean) => {
      if (!ok) return;
      this.service.delete(x.id).subscribe({
        error: (e) => (this.error = e?.error?.message || 'No se pudo eliminar'),
      });
    });
  }
}
