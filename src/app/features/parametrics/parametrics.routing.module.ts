import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CourtsList } from './courts/courts-list/courts-list';
import { CourtForm } from './courts/court-form/court-form';
import { ObligationTypeForm } from './obligation-types/obligation-types-form/obligation-types-form';
import { ObligationTypeList } from './obligation-types/obligation-types-list/obligation-types-list';
import { ProcessTypeList } from './process-types/process-types-list/process-types-list';
import { ProcessTypeForm } from './process-types/process-types-form/process-types-form';
import { MemorialTemplatesList } from './memorial-templates/memorial-templates-list/memorial-templates-list';
import { CaseBulkImport } from './case-bulk-import/case-bulk-import';
import { CoordinatorsList } from './coordinators/coordinators-list/coordinators-list';
import { CoordinatorsForm } from './coordinators/coordinators-form/coordinators-form';
import { roleGuard } from '../../core/guards/role.guard';

const adminOnly = { canMatch: [roleGuard], data: { roles: ['r-admin'] } };

const routes: Routes = [
  { path: 'courts', component: CourtsList, ...adminOnly },
  { path: 'courts/new', component: CourtForm, ...adminOnly },
  { path: 'courts/:id', component: CourtForm, ...adminOnly },

  { path: 'obligationType', component: ObligationTypeList, ...adminOnly },
  { path: 'obligationType/new', component: ObligationTypeForm, ...adminOnly },
  { path: 'obligationType/:id', component: ObligationTypeForm, ...adminOnly },

  { path: 'processType', component: ProcessTypeList, ...adminOnly },
  { path: 'processType/new', component: ProcessTypeForm, ...adminOnly },
  { path: 'processType/:id', component: ProcessTypeForm, ...adminOnly },

  { path: 'memorialTemplates', component: MemorialTemplatesList, ...adminOnly },
  { path: 'caseBulkImport', component: CaseBulkImport, ...adminOnly },

  { path: 'coordinators', component: CoordinatorsList, ...adminOnly },
  { path: 'coordinators/new', component: CoordinatorsForm, ...adminOnly },
  { path: 'coordinators/:id', component: CoordinatorsForm, ...adminOnly }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ParametricsRoutingModule { }
