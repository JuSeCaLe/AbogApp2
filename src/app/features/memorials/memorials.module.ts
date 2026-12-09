import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { MemorialsRoutingModule } from './memorials-routing.module';
import { Memorials } from './memorials';
import { MaterialModule } from '../../shared/material.module';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';

@NgModule({
  declarations: [
    Memorials
  ],
  imports: [
    CommonModule,
    MemorialsRoutingModule,
    MaterialModule,
    FormsModule,
    ReactiveFormsModule,
    NgxMatSelectSearchModule
  ]
})
export class MemorialsModule { }
