import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { CasesRoutingModule } from './cases-routing.module';
import { Cases } from './cases';
import { CaseCreate } from './case-create/case-create';
import { CaseEdit } from './case-edit/case-edit';
import { TerminatedCases } from './terminated-cases/terminated-cases';
import { MaterialModule } from '../../shared/material.module';
import { SharedModule } from '../../shared/shared.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ProcessStageDialog } from './case-edit/process-stage-dialog/process-stage-dialog';
import { ProceduralNoteDialog } from './case-edit/procedural-note-dialog/procedural-note-dialog';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';


@NgModule({
  declarations: [
    Cases,
    CaseCreate,
    CaseEdit,
    TerminatedCases,
    ProcessStageDialog,
    ProceduralNoteDialog
  ],
  imports: [
    CommonModule,
    CasesRoutingModule,
    MaterialModule,
    SharedModule,
    ReactiveFormsModule,
    FormsModule,
    NgxMatSelectSearchModule
  ]
})
export class CasesModule { }
