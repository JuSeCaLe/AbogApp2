import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Case, CaseProcessStage, CaseProceduralNote, DriveFile } from '../models/case.model';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class CaseService {
  private readonly baseUrl = `${environment.apiUrl}/cases`;

  constructor(private http: HttpClient) {}

  // onlyInsolvencia=true pide el listado del módulo Insolvencias (solo esos
  // casos); el backend exige rol r-admin o r-insolvencias para ese filtro.
  // Sin eso, Casos/Dashboard de siempre: el admin ve todo mezclado, y el
  // resto de usuarios nunca ve ahí los casos de Insolvencia (ver CasesController).
  getCases(onlyInsolvencia = false): Observable<Case[]> {
    const params = new HttpParams().set('onlyInsolvencia', onlyInsolvencia);
    return this.http.get<Case[]>(this.baseUrl, { params }).pipe(map(cases => this.enrich(cases)));
  }

  // Rol-demandante (banco) al que deben quedar anclados los casos de
  // Insolvencia como Demandado (ver case-create.ts). Requiere rol r-admin o
  // r-insolvencias; el backend lo resuelve por nombre, no por id fijo.
  getInsolvenciaBankRole(): Observable<{ id: string; name: string }> {
    return this.http.get<{ id: string; name: string }>(`${this.baseUrl}/insolvencia-bank-role`);
  }

  getCaseById(id: number): Observable<Case | undefined> {
    return this.http.get<Case>(`${this.baseUrl}/${id}`).pipe(map(c => this.enrich([c])[0]));
  }

  searchByRadicado(radicado: string, onlyInsolvencia = false): Observable<Case[]> {
    const params = new HttpParams().set('radicado', radicado.trim()).set('onlyInsolvencia', onlyInsolvencia);
    return this.http.get<Case[]>(`${this.baseUrl}/search`, { params }).pipe(map(cases => this.enrich(cases)));
  }

  createCase(c: Case): Observable<Case> {
    // folderNumber solo se manda al crear: el backend no lo acepta en el
    // update (UpdateCaseRequest no tiene esa propiedad), así queda protegido
    // contra cambios accidentales una vez creado el caso.
    const body = { ...this.toRequest(c), folderNumber: c.folderNumber ?? null };
    return this.http.post<Case>(this.baseUrl, body).pipe(map(created => this.enrich([created])[0]));
  }

  updateCase(c: Case): Observable<Case> {
    return this.http.put<Case>(`${this.baseUrl}/${c.id}`, this.toRequest(c)).pipe(map(updated => this.enrich([updated])[0]));
  }

  // Solo un admin puede llamar esto con éxito (el backend lo exige); el
  // botón de eliminar solo se muestra a un admin en la pantalla (ver
  // cases.ts/html).
  deleteCase(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  addProcessStage(caseId: number, stage: CaseProcessStage): Observable<Case | undefined> {
    return this.http.post<Case>(`${this.baseUrl}/${caseId}/stages`, {
      stageDate: stage.createdAt,
      stageName: stage.stageName,
      subStageName: stage.subStageName,
      observation: stage.observation
    }).pipe(map(c => this.enrich([c])[0]));
  }

  updateProcessStage(caseId: number, stage: CaseProcessStage): Observable<Case | undefined> {
    return this.http.put<Case>(`${this.baseUrl}/${caseId}/stages/${stage.id}`, {
      stageDate: stage.createdAt,
      stageName: stage.stageName,
      subStageName: stage.subStageName,
      observation: stage.observation
    }).pipe(map(c => this.enrich([c])[0]));
  }

  deleteProcessStage(caseId: number, stageId: number): Observable<Case | undefined> {
    return this.http.delete<Case>(`${this.baseUrl}/${caseId}/stages/${stageId}`)
      .pipe(map(c => this.enrich([c])[0]));
  }

  addProceduralNote(caseId: number, note: CaseProceduralNote): Observable<Case | undefined> {
    return this.http.post<Case>(`${this.baseUrl}/${caseId}/notes`, {
      text: note.text
    }).pipe(map(c => this.enrich([c])[0]));
  }

  // Exporta a Excel los casos visibles para el usuario actual (el backend
  // aplica el mismo filtro por rol-demandante que usa el listado).
  exportToExcel(onlyInsolvencia = false): Observable<Blob> {
    const params = new HttpParams().set('onlyInsolvencia', onlyInsolvencia);
    return this.http.get(`${this.baseUrl}/export`, { params, responseType: 'blob' });
  }

  // ===============================
  // DOCUMENTOS (Google Drive)
  // ===============================

  createDriveFolder(caseId: number): Observable<{ id: string; url: string }> {
    return this.http.post<{ id: string; url: string }>(`${this.baseUrl}/${caseId}/drive-folder`, {});
  }

  getDriveFiles(caseId: number): Observable<DriveFile[]> {
    return this.http.get<DriveFile[]>(`${this.baseUrl}/${caseId}/drive-files`);
  }

  uploadDriveFile(caseId: number, file: File, documentType: string): Observable<DriveFile> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    return this.http.post<DriveFile>(`${this.baseUrl}/${caseId}/drive-files`, formData);
  }

  // Solo un admin puede llamar esto con éxito (el backend lo exige); a los
  // demás usuarios ni siquiera se les muestra el botón (ver case-edit.html).
  deleteDriveFile(caseId: number, fileId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${caseId}/drive-files/${fileId}`);
  }

  // ===============================
  // ALERT LOGIC (computed on frontend)
  // ===============================
  //
  // Reference date = date of the most recent process stage,
  // or the case's own createdAt if no stages exist yet.
  //
  // Days elapsed = today − reference date.
  // daysInMonth  = number of days in the reference date's calendar month.
  //
  //   green  (Al día)          : elapsed ≤ 25
  //   orange (Próximos a vencer): 25 < elapsed ≤ daysInMonth
  //   red    (Vencido)         : elapsed > daysInMonth
  //
  // nextDueDate is set to (refDate + daysInMonth) so callers can compute
  // days-until-expiry (positive = days left; negative = days overdue).

  private enrich(cases: Case[]): Case[] {
    return cases.map(c => ({
      ...c,
      alertColor: this.getAlertColor(c),
      nextDueDate: this.getNextDate(c)
    }));
  }

  private getRefDate(c: Case): Date | null {
    const stages = c.processStages;
    if (stages && stages.length > 0) {
      const latest = [...stages].sort((a, b) =>
        a.createdAt < b.createdAt ? 1 : -1
      )[0];
      const d = new Date(latest.createdAt);
      return isNaN(d.getTime()) ? null : d;
    }
    if (c.createdAt) {
      const d = new Date(c.createdAt);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  private getNextDate(c: Case): Date | null {
    const ref = this.getRefDate(c);
    if (!ref) return null;
    const daysInMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
    return new Date(ref.getTime() + daysInMonth * 86400000);
  }

  private getAlertColor(c: Case): 'red' | 'orange' | 'green' {
    // Mientras el caso esté en etapa SUSPENSIÓN (y no se haya levantado la
    // suspensión), el conteo de días queda congelado: no pasa a "Por vencer"
    // ni a "Vencido", así no infla esos conteos en el dashboard.
    if (this.isSuspended(c)) return 'green';

    const ref = this.getRefDate(c);
    if (!ref) return 'green';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const refDay = new Date(ref);
    refDay.setHours(0, 0, 0, 0);

    const elapsed = Math.floor((today.getTime() - refDay.getTime()) / 86400000);
    const daysInMonth = new Date(refDay.getFullYear(), refDay.getMonth() + 1, 0).getDate();

    if (elapsed <= 25) return 'green';
    if (elapsed <= daysInMonth) return 'orange';
    return 'red';
  }

  // Un caso se considera "terminado" cuando la última etapa que le
  // registraron (por id, mismo criterio que usa el backend para la "Etapa
  // actual" del export a Excel) es la etapa "TERMINACIÓN" — ya existe en los
  // tres catálogos actuales (Hipotecario, Restitución, Insolvencia), así que
  // no depende de ningún campo nuevo, solo de las etapas que ya se cargan.
  isTerminated(c: Case): boolean {
    const stages = c.processStages;
    if (!stages || stages.length === 0) return false;

    const latest = [...stages].sort((a, b) => b.id - a.id)[0];
    return (latest.stageName ?? '').trim().toUpperCase() === 'TERMINACIÓN';
  }

  // La etapa "SUSPENSIÓN" agrupa tanto las causales de suspensión como la
  // subetapa que la levanta ("LEVANTA SUSPENSIÓN PROCESO" — ver
  // CatalogSeeder), así que no basta con mirar el stageName: si la última
  // subetapa es esa, la suspensión ya se levantó y el conteo de días debe
  // seguir normal desde esa fecha.
  isSuspended(c: Case): boolean {
    const stages = c.processStages;
    if (!stages || stages.length === 0) return false;

    const latest = [...stages].sort((a, b) => b.id - a.id)[0];
    if ((latest.stageName ?? '').trim().toUpperCase() !== 'SUSPENSIÓN') return false;

    const subStage = (latest.subStageName ?? '').trim().toUpperCase();
    return !subStage.startsWith('LEVANTA');
  }

  // ===============================
  // HELPERS
  // ===============================

  private toRequest(c: Case) {
    return {
      demandanteRoleId: c.demandanteRoleId,
      coordinatorId: c.coordinatorId ?? null,
      process: c.process,
      partiesInfo: c.partiesInfo,
      financialInfo: c.financialInfo ?? null,
      measures: c.measures ?? null,
      stages: c.stages ?? null,
      auction: c.auction ?? null,
      closure: c.closure ?? null
    };
  }
}
