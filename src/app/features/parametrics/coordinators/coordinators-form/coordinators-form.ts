import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CoordinatorService } from '../../../../core/services/coordinator.service';
import { Coordinator } from '../../../../core/models/coordinator.model';

@Component({
  selector: 'app-coordinators-form',
  standalone: false,
  templateUrl: './coordinators-form.html',
  styleUrl: './coordinators-form.css',
})
export class CoordinatorsForm implements OnInit {
  id: string | null = null;
  isEdit = false;

  form!: FormGroup;
  loading = false;
  error = '';

  constructor(
    private fb: FormBuilder,
    private service: CoordinatorService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      description: [''],
      active: [true],
    });

    this.id = this.route.snapshot.paramMap.get('id');
    this.isEdit = !!this.id;

    if (this.isEdit && this.id) {
      this.loading = true;
      this.service.getByIdFromApi(this.id).subscribe({
        next: (x: Coordinator) => {
          this.loading = false;
          this.form.patchValue({
            name: x.name,
            description: x.description ?? '',
            active: x.active,
          });
        },
        error: () => {
          this.loading = false;
          this.router.navigate(['/parametrics/coordinators']);
        },
      });
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.error = '';

    const payload = this.form.getRawValue();

    if (this.isEdit && this.id) {
      this.service.update(this.id, payload).subscribe({
        next: () => {
          this.loading = false;
          this.router.navigate(['/parametrics/coordinators']);
        },
        error: (e) => {
          this.loading = false;
          this.error = e?.error?.message || 'No se pudo guardar';
        },
      });
    } else {
      this.service.create(payload).subscribe({
        next: () => {
          this.loading = false;
          this.router.navigate(['/parametrics/coordinators']);
        },
        error: (e) => {
          this.loading = false;
          this.error = e?.error?.message || 'No se pudo crear';
        },
      });
    }
  }

  cancel(): void {
    this.router.navigate(['/parametrics/coordinators']);
  }

  get nameCtrl() { return this.form.get('name'); }
}
