import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';

import { CaseService } from '../../../core/services/case.service';
import { CatalogService, CatalogItem } from '../../../core/services/catalog.service';
import { PersonService, Person } from '../../../core/services/person.service';
import { Case } from '../../../core/models/case.model';
import { CourtsService } from '../../../core/services/court.service';
import { ProcessTypeService } from '../../../core/services/process-type.service';
import { Court } from '../../../core/models/court.model';
import { ProcessType } from '../../../core/models/process-type.model';
import { RolesService } from '../../../core/services/roles.service';
import { ObligationTypeService } from '../../../core/services/obligation-type.service';
import { ObligationType } from '../../../core/models/obligation-type.model';
import { AuthService } from '../../../core/services/auth.service';
import { CoordinatorService } from '../../../core/services/coordinator.service';
import { Coordinator } from '../../../core/models/coordinator.model';
import { isInsolvenciaScope } from '../../../core/utils/case-scope.util';
import { OptionFilter } from '../../../core/utils/option-filter.util';

const INSOLVENCIA_PROCESS_TYPE_NAME = 'INSOLVENCIA';

// En Insolvencia los roles procesales quedan al revés que en los demás
// casos: el Demandado es el banco (siempre este, anclado) y el Demandante
// es el cliente (texto libre, ver buildForm/save). El texto se fija acá y
// no se toma del nombre real del rol-demandante, para que el documento
// generado diga siempre esta razón social exacta.
const INSOLVENCIA_BANK_DISPLAY_NAME = 'BANCO BBVA DE COLOMBIA';

type DemandanteRoleOption = { id: string; name: string };

type ObligationItem = { obligationType: string; number: string };

@Component({
  selector: 'app-case-create',
  standalone: false,
  templateUrl: './case-create.html',
  styleUrls: ['./case-create.css']
})
export class CaseCreate implements OnInit {
  caseForm!: FormGroup;
  editingId: number | null = null;

  // true cuando esta pantalla está montada bajo /insolvencias (ver
  // app-routing.module.ts) en vez de /cases — mismo componente, Tipo de
  // proceso forzado a INSOLVENCIA en vez de ser libre.
  isInsolvencia = false;

  processTypes: ProcessType[] = [];
  courts: Court[] = [];
  processRoles: CatalogItem[] = [];

  // ya lo tenías, lo dejo por si en otras pantallas lo usan
  persons: Person[] = [];

  // NUEVO: roles-demandante (bancos) y tipos de obligación (parametrizados)
  demandanteRoles: DemandanteRoleOption[] = [];
  obligationTypes: ObligationType[] = [];

  // Coordinador: solo aplica a casos de restitución del demandante
  // Davivienda (ver isDaviviendaRestitucion más abajo).
  coordinators: Coordinator[] = [];

  // Filtros "escribir para buscar" de cada <mat-select> (ver OptionFilter);
  // el de tipo de obligación es por fila (FormArray), ver obligationTypeFilters.
  processTypeFilter = new OptionFilter<ProcessType>(() => this.visibleProcessTypes, t => t.name);
  courtFilter = new OptionFilter<Court>(() => this.courts, c => c.name);
  coordinatorFilter = new OptionFilter<Coordinator>(() => this.coordinators, c => c.name);
  demandanteRoleFilter = new OptionFilter<DemandanteRoleOption>(() => this.demandanteRoles, d => d.name);
  obligationTypeFilters: OptionFilter<ObligationType>[] = [];

  constructor(
    private fb: FormBuilder,
    private caseService: CaseService,
    private catalogService: CatalogService,
    private courtService: CourtsService,
    private processTypeService: ProcessTypeService,
    private rolesService: RolesService,
    private obligationTypeService: ObligationTypeService,
    private coordinatorService: CoordinatorService,
    private personService: PersonService,
    private auth: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  // true si el usuario no es admin y está restringido a su(s) rol(es)-demandante:
  // no puede ver el catálogo completo (endpoint admin-only), se le arma
  // la lista con lo que ya viene en su sesión.
  demandanteSelectionError = '';

  // Tipo de proceso visible en el select: en /insolvencias queda forzado a
  // INSOLVENCIA (único valor, control bloqueado); en /cases, al revés, se
  // oculta INSOLVENCIA — esos casos solo se crean desde el módulo dedicado.
  get visibleProcessTypes(): ProcessType[] {
    return this.processTypes.filter(t =>
      this.isInsolvencia
        ? t.name.trim().toUpperCase() === INSOLVENCIA_PROCESS_TYPE_NAME
        : t.name.trim().toUpperCase() !== INSOLVENCIA_PROCESS_TYPE_NAME
    );
  }

  ngOnInit() {
    this.isInsolvencia = isInsolvenciaScope(this.route);
    this.buildForm();

    // Catálogos existentes
    this.processTypeService.refresh().subscribe(r => {
      this.processTypes = r;
      this.processTypeFilter.refresh();

      if (this.isInsolvencia && !this.editingId) {
        const insolvencia = r.find(t => t.name.trim().toUpperCase() === INSOLVENCIA_PROCESS_TYPE_NAME);
        if (insolvencia) {
          this.caseForm.get('process.processType')?.setValue(insolvencia.name);
          this.caseForm.get('process.processType')?.disable();
        }
      }
    });
    this.courtService.refresh().subscribe(r => { this.courts = r; this.courtFilter.refresh(); });
    this.catalogService.getProcessRoles().subscribe(r => this.processRoles = r);

    // Personas existentes (lo dejamos, aunque el MVP no lo requiere)
    this.personService.getPersons().subscribe(r => this.persons = r);

    if (this.isInsolvencia) {
      this.anchorInsolvenciaBankRole();
    } else {
      this.loadDemandanteRoles();
    }
    this.obligationTypeService.refresh().subscribe(r => {
      this.obligationTypes = r;
      this.obligationTypeFilters.forEach(f => f.refresh());
    });

    // Solo se pide el catálogo si el usuario puede llegar a necesitarlo (el
    // endpoint es admin-o-Davivienda, ver CoordinadoresController): evita un
    // 403 innecesario para usuarios de otros demandantes (Bancolombia/BBVA).
    if (this.auth.hasRole('r-admin') || this.auth.hasRole('Davivienda')) {
      this.coordinatorService.refresh().subscribe(r => {
        this.coordinators = r.filter(x => x.active);
        this.coordinatorFilter.refresh();
      });
    }

    this.caseForm.get('process.court')!.valueChanges.subscribe((courtName: string) => {
      const found = this.courts.find(c => c.name === courtName);
      if (found) {
        this.caseForm.get('process.city')!.setValue(found.city, { emitEvent: false });
      }
    });

    // Default: al menos 1 obligación
    if (this.obligationsItemsArray.length === 0) this.addObligationItem();

    const id = this.route.snapshot.params['id'];
    if (id) {
      this.editingId = +id;
      // No modificable después de creado: se deshabilita el control en vez
      // de solo ocultarlo, para que quede claro por qué no se puede tocar.
      this.caseForm.get('folderNumber')?.disable();
      this.caseService.getCaseById(this.editingId).subscribe(c => {
        if (c) this.loadCase(c);
      });
    }
  }

  // Un admin ve el catálogo completo de roles-demandante (vía /Roles, admin-only).
  // Un usuario con un rol-demandante no puede llamar ese endpoint: se le arma
  // la lista con lo que ya vino en su sesión (login/me) y, si tiene exactamente
  // uno, se le preselecciona y bloquea el control.
  private loadDemandanteRoles() {
    if (this.auth.hasRole('r-admin')) {
      this.rolesService.getAll().subscribe(roles => {
        this.demandanteRoles = roles
          .filter(r => r.isDemandante && r.active)
          .map(r => ({ id: r.id, name: r.name }));
        this.demandanteRoleFilter.refresh();
      });
      return;
    }

    const demandantes = this.auth.snapshot?.demandantes ?? [];
    this.demandanteRoles = demandantes.map(d => ({ id: d.id, name: d.name }));
    this.demandanteRoleFilter.refresh();

    const demandanteRoleIdCtrl = this.caseForm.get('partiesInfo.demandanteRoleId');
    if (demandantes.length === 1) {
      demandanteRoleIdCtrl?.setValue(demandantes[0].id);
      demandanteRoleIdCtrl?.disable();
    } else if (demandantes.length === 0) {
      this.demandanteSelectionError = 'Su usuario no está vinculado a ningún rol de demandante. Contacte a un administrador.';
    }
  }

  // En Insolvencia el campo (internamente "demandanteRoleId", ver modelo
  // de Case) queda anclado al banco, que en estos casos actúa como
  // Demandado: no se deja elegir, se resuelve siempre contra el mismo rol
  // (ver CasesController.GetInsolvenciaBankRole) y se bloquea el control.
  private anchorInsolvenciaBankRole() {
    this.caseService.getInsolvenciaBankRole().subscribe({
      next: role => {
        this.demandanteRoles = [{ id: role.id, name: INSOLVENCIA_BANK_DISPLAY_NAME }];
        this.demandanteRoleFilter.refresh();
        const ctrl = this.caseForm.get('partiesInfo.demandanteRoleId');
        ctrl?.setValue(role.id);
        ctrl?.disable();
      },
      error: () => {
        this.demandanteSelectionError =
          `No existe un rol-demandante con "BBVA" en el nombre. Créelo en Seguridad > Roles ` +
          `(marcado como Demandante) antes de crear casos de Insolvencia.`;
      }
    });
  }

  // Solo las restituciones del demandante Davivienda usan coordinador (ver
  // CoordinadoresController/Coordinador.cs): se decide por nombre, no por
  // id fijo, ya que el id lo genera cada ambiente al sembrar los roles.
  get isDaviviendaRestitucion(): boolean {
    const demandanteId = this.caseForm.get('partiesInfo.demandanteRoleId')?.value;
    const role = this.demandanteRoles.find(d => d.id === demandanteId);
    const isDavivienda = !!role && role.name.trim().toLowerCase() === 'davivienda';

    const processType = String(this.caseForm.get('process.processType')?.value || '');
    const isRestitucion = processType.toUpperCase().includes('RESTITU');

    return isDavivienda && isRestitucion;
  }

  buildForm() {
    this.caseForm = this.fb.group({
      // Solo se puede fijar al crear el caso; una vez creado queda de solo
      // lectura (ver ngOnInit, deshabilita el control en modo edición).
      folderNumber: [''],

      // Solo aplica a casos de restitución del demandante Davivienda (ver
      // isDaviviendaRestitucion); para el resto de casos queda en null.
      coordinatorId: [null],

      process: this.fb.group({
        // No es obligatorio al crear: muchos casos aún no tienen número de
        // radicado asignado por el juzgado. Se completa luego en edición.
        radicado: [''],
        processType: [null, Validators.required],
        court: [null, Validators.required],
        city: [''],
        filedAt: [null, Validators.required]
      }),

      // MVP: demandante/demandado (sin romper partiesInfo existente)
      partiesInfo: this.fb.group({
        demandanteRoleId: [null, Validators.required],
        defendantName: ['', [Validators.required, Validators.minLength(3)]],
        defendantDocument: ['', [Validators.required, Validators.minLength(5)]],
        parties: this.fb.array([])
      }),

      financialInfo: this.fb.group({
        capital: [0, [Validators.required, Validators.min(0)]],
        obligations: [''],
        obligationsItems: this.fb.array([]),
        fngFag: [false]
      }),

      // se quedan (no estorban y el servicio de alertas usa estas fechas)
      measures: this.fb.group({
        embargo: [false],
        embargoDate: [null],
        remanentEmbargo: [false],
        remanentEntity: ['']
      }),
      stages: this.fb.group({
        paymentOrder: [false],
        personalNotification: [false],
        firstInstanceDate: [null],
        secondInstanceDate: [null]
      }),
      auction: this.fb.group({
        appraisalStatus: ['N/A'],
        auctionStatus: ['N/A'],
        auctionDate: [null],
        awardDate: [null]
      }),
      closure: this.fb.group({
        terminationDate: [''],
        terminationReason: [''],
        deliveryDate: ['']
      })
    });
  }

  // ---------- Parties (compatibilidad) ----------
  get partiesArray(): FormArray {
    return this.caseForm.get('partiesInfo.parties') as FormArray;
  }

  addParty(p?: {person: string, processRole: string}) {
    this.partiesArray.push(
      this.fb.group({
        person: [p?.person || null, Validators.required],
        processRole: [p?.processRole || null, Validators.required]
      })
    );
  }

  removeParty(i: number) {
    this.partiesArray.removeAt(i);
  }

  // ---------- Obligaciones MVP ----------
  get obligationsItemsArray(): FormArray {
    return this.caseForm.get('financialInfo.obligationsItems') as FormArray;
  }

  addObligationItem(o?: Partial<ObligationItem>) {
    this.obligationsItemsArray.push(
      this.fb.group({
        obligationType: [o?.obligationType ?? null, Validators.required],
        number: [o?.number ?? '', [Validators.required, Validators.minLength(2)]]
      })
    );
    // Cada fila tiene su propio texto de búsqueda (ver OptionFilter); todas
    // comparten el mismo catálogo (this.obligationTypes).
    this.obligationTypeFilters.push(new OptionFilter<ObligationType>(() => this.obligationTypes, t => t.name));
  }

  removeObligationItem(i: number) {
    if (this.obligationsItemsArray.length <= 1) return;
    this.obligationsItemsArray.removeAt(i);
    this.obligationTypeFilters.splice(i, 1);
  }

  // ---------- Load ----------
  loadCase(c: Case) {
    this.caseForm.get('folderNumber')?.setValue(c.folderNumber ?? '');
    this.caseForm.get('coordinatorId')?.setValue(c.coordinatorId ?? null);

    // process (incluye filedAt/observations si existen; no rompe si no)
    this.caseForm.get('process')?.patchValue(c.process as any);

    // ✅ convertir filedAt a Date para el datepicker
    const filedAt = (c.process as any)?.filedAt;
    this.caseForm.get('process.filedAt')?.setValue(this.toDate(filedAt));

    this.caseForm.get('measures.embargoDate')?.setValue(this.toDate((c.measures as any)?.embargoDate));
    // this.caseForm.get('stages.firstInstanceDate')?.setValue(this.toDate((c.stages as any)?.firstInstanceDate));
    // this.caseForm.get('stages.secondInstanceDate')?.setValue(this.toDate((c.stages as any)?.secondInstanceDate));
    // this.caseForm.get('auction.auctionDate')?.setValue(this.toDate((c.auction as any)?.auctionDate));
    // this.caseForm.get('auction.awardDate')?.setValue(this.toDate((c.auction as any)?.awardDate));
    // this.caseForm.get('closure.deliveryDate')?.setValue(this.toDate((c.closure as any)?.deliveryDate));
    // this.caseForm.get('closure.terminationDate')?.setValue(this.toDate((c.closure as any)?.terminationDate));

    // demandante: ahora es un campo de primer nivel en Case (antes se derivaba de partiesInfo)
    if (c.demandanteRoleId) {
      this.caseForm.get('partiesInfo.demandanteRoleId')?.setValue(c.demandanteRoleId);
    }

    // partiesInfo (si ya guardaste con este MVP)
    const pi: any = c.partiesInfo as any;
    if (pi && typeof pi === 'object' && pi.plaintiffId) {
      this.caseForm.get('partiesInfo')?.patchValue({
        defendantName: pi.defendantName,
        defendantDocument: pi.defendantDocument
      });
    }

    // si tu modelo anterior usaba partiesInfo como array, lo dejamos también
    if (Array.isArray(c.partiesInfo) && c.partiesInfo.length) {
      // No llenamos partiesArray automáticamente para MVP, pero si quieres, lo puedes hacer:
      // c.partiesInfo.forEach(p => this.addParty(p));
    }

    // financial
    this.caseForm.get('financialInfo')?.patchValue(c.financialInfo as any);

    // obligaciones: si vienes de string, no podemos reconstruir items; si ya hay items, sí
    const fin: any = c.financialInfo as any;
    this.obligationsItemsArray.clear();
    this.obligationTypeFilters = [];
    if (fin?.obligationsItems?.length) {
      fin.obligationsItems.forEach((o: ObligationItem) => this.addObligationItem(o));
    } else {
      this.addObligationItem();
    }

    this.caseForm.get('measures')?.patchValue(c.measures as any);
    this.caseForm.get('stages')?.patchValue(c.stages as any);
    this.caseForm.get('auction')?.patchValue(c.auction as any);
    this.caseForm.get('closure')?.patchValue(c.closure as any);
  }

  // ---------- Save ----------
  save() {
    if (this.caseForm.invalid) {
      this.caseForm.markAllAsTouched();
      alert('Por favor complete todos los campos requeridos.');
      return;
    }

    if (this.isDaviviendaRestitucion && !this.caseForm.get('coordinatorId')?.value) {
      alert('Seleccione el coordinador asignado.');
      return;
    }

    const v = this.caseForm.getRawValue();

    // Construye obligations string compatible + mantiene items para editar
    const obligationsItems: ObligationItem[] = (v.financialInfo.obligationsItems ?? []).map((x: any) => ({
      obligationType: String(x.obligationType),
      number: String(x.number).trim()
    }));

    const obligationsText = obligationsItems
      .map(o => {
        const typeName = this.obligationTypes.find(t => t.id === o.obligationType)?.name ?? o.obligationType;
        return `${typeName}: ${o.number}`;
      })
      .join(' | ');

    // Construye partiesInfo compatible sin cambiar tu modelo base:
    // guardamos también una forma "objeto" para el MVP, sin romper si Case acepta any.
    const partiesInfoMvp = {
      defendantName: String(v.partiesInfo.defendantName).trim(),
      defendantDocument: String(v.partiesInfo.defendantDocument).trim()
    };

    // Formato estándar "Nombre|Tipo|Documento" (mismo criterio que usa el
    // listado de casos y la exportación a Excel para separar nombre/cédula).
    // En Insolvencia los roles quedan al revés: el texto libre es el
    // Demandante (cliente) y el Demandado queda anclado al banco (ver
    // anchorInsolvenciaBankRole); en el resto de casos, Case.demandanteRoleId
    // ya es el demandante y partiesInfo solo conserva al demandado (texto libre).
    const partiesInfoArray = this.isInsolvencia
      ? [
          { processRole: 'DEMANDADO', person: `${INSOLVENCIA_BANK_DISPLAY_NAME}|NIT|` },
          { processRole: 'DEMANDANTE', person: `${partiesInfoMvp.defendantName}|CC|${partiesInfoMvp.defendantDocument}` }
        ]
      : [
          { processRole: 'DEMANDADO', person: `${partiesInfoMvp.defendantName}|CC|${partiesInfoMvp.defendantDocument}` }
        ];

    const filedAtStr = this.toYmd(v.process.filedAt);
    // // si cambiaste otras fechas:
    // const embargoDateStr = this.toYmd(v.measures.embargoDate);
    // const firstInstanceDateStr = this.toYmd(v.stages.firstInstanceDate);
    // const secondInstanceDateStr = this.toYmd(v.stages.secondInstanceDate);
    // const auctionDateStr = this.toYmd(v.auction.auctionDate);
    // const awardDateStr = this.toYmd(v.auction.awardDate);
    // const deliveryDateStr = this.toYmd(v.closure.deliveryDate);
    // const terminationDateStr = this.toYmd(v.closure.terminationDate);

    const caseToSave: Case = {
      id: this.editingId || 0,
      demandanteRoleId: v.partiesInfo.demandanteRoleId,
      folderNumber: String(v.folderNumber || '').trim() || undefined,
      coordinatorId: this.isDaviviendaRestitucion ? (v.coordinatorId || undefined) : undefined,

      // process incluye filedAt/observations sin romper el resto
      process: {
        ...v.process,
        filedAt: filedAtStr
      } as any,

      // measures: { ...v.measures, embargoDate: embargoDateStr } as any,
      // stages: { ...v.stages, firstInstanceDate: firstInstanceDateStr, secondInstanceDate: secondInstanceDateStr } as any,
      // auction: { ...v.auction, auctionDate: auctionDateStr, awardDate: awardDateStr } as any,
      // closure: { ...v.closure, deliveryDate: deliveryDateStr, terminationDate: terminationDateStr } as any,

      // guardamos ambas formas; la que compile dependerá de tu Case model.
      // Si tu Case model define partiesInfo como array, usa partiesInfoArray.
      // Si lo define como any u objeto, puedes usar partiesInfoMvp.
      partiesInfo: (partiesInfoArray as any),

      financialInfo: {
        ...v.financialInfo,
        obligations: obligationsText,
        obligationsItems // guardamos items para poder editar
      } as any,

      measures: v.measures as any,
      stages: v.stages as any,
      auction: v.auction as any,
      closure: v.closure as any
    };

    const obs = this.editingId
      ? this.caseService.updateCase(caseToSave)
      : this.caseService.createCase(caseToSave);

    obs.subscribe(() => {
      this.router.navigate([this.isInsolvencia ? '/insolvencias' : '/cases']);
    });
  }

  cancel() {
    this.router.navigate([this.isInsolvencia ? '/insolvencias' : '/cases']);
  }

  get formattedCapital(): string {
    const val = Number(this.caseForm.get('financialInfo.capital')?.value);
    if (!val || isNaN(val)) return '';
    return val.toLocaleString('es-CO');
  }

  private toDate(value: any): Date | null {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  private toYmd(value: any): string {
    const d = this.toDate(value);
    if (!d) return '';
    // YYYY-MM-DD
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
