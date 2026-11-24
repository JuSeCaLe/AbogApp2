import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { Coordinator } from '../models/coordinator.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CoordinatorService {
  private apiBase = environment.apiUrl;

  private readonly _items$ = new BehaviorSubject<Coordinator[]>([]);
  readonly items$ = this._items$.asObservable();

  constructor(private http: HttpClient) {}

  refresh(): Observable<Coordinator[]> {
    return this.http.get<Coordinator[]>(`${this.apiBase}/Coordinadores`).pipe(
      tap(list => this._items$.next(list))
    );
  }

  getByIdFromApi(id: string) {
    return this.http.get<Coordinator>(`${this.apiBase}/Coordinadores/${id}`);
  }

  create(payload: Partial<Coordinator>) {
    return this.http.post<Coordinator>(`${this.apiBase}/Coordinadores`, payload).pipe(
      tap(created => this._items$.next([created, ...this._items$.value]))
    );
  }

  update(id: string, payload: Partial<Coordinator>) {
    return this.http.put<void>(`${this.apiBase}/Coordinadores/${id}`, payload).pipe(
      tap(() => {
        const curr = this._items$.value.slice();
        const idx = curr.findIndex(x => x.id === id);
        if (idx >= 0) curr[idx] = { ...curr[idx], ...payload };
        this._items$.next(curr);
      })
    );
  }

  toggleActive(id: string) {
    return this.http.patch<void>(`${this.apiBase}/Coordinadores/${id}/toggle-active`, {}).pipe(
      tap(() => {
        const curr = this._items$.value.slice();
        const idx = curr.findIndex(x => x.id === id);
        if (idx >= 0) curr[idx] = { ...curr[idx], active: !curr[idx].active };
        this._items$.next(curr);
      })
    );
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.apiBase}/Coordinadores/${id}`).pipe(
      tap(() => this._items$.next(this._items$.value.filter(x => x.id !== id)))
    );
  }
}
