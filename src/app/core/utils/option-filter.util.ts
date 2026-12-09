import { FormControl } from '@angular/forms';

// Agrega "escribir para filtrar" a un <mat-select> (vía ngx-mat-select-search)
// sin tocar el FormControl real del formulario: searchCtrl es un control
// aparte, solo para el texto de búsqueda. Ver uso en los *.html junto a
// <ngx-mat-select-search [formControl]="x.searchCtrl">.
export class OptionFilter<T> {
  readonly searchCtrl = new FormControl('');
  filtered: T[] = [];

  constructor(private getAll: () => T[], private displayFn: (item: T) => string) {
    this.refresh();
    this.searchCtrl.valueChanges.subscribe(() => this.refresh());
  }

  // Llamar de nuevo cada vez que cambie la lista fuente (ej. al recibir la
  // respuesta de un catálogo), ya que getAll() solo se evalúa acá.
  refresh(): void {
    const term = (this.searchCtrl.value ?? '').toString().trim().toLowerCase();
    const all = this.getAll();
    this.filtered = term ? all.filter(i => this.displayFn(i).toLowerCase().includes(term)) : all;
  }
}
