import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { Login } from './auth/login/login';
import { Home } from './core/layout/home/home';
import { Forbidden } from './shared/components/forbidden/forbidden';
import { AuthGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';

const routes: Routes = [
  { path: 'login', component: Login },
  { path: '',
    component: Home,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.module')
          .then(m => m.DashboardModule)
      },
      {
        path: 'cases',
        loadChildren: () => import('./features/cases/cases.module')
          .then(m => m.CasesModule)
      },
      {
        path: 'memorials',
        loadChildren: () => import('./features/memorials/memorials.module')
          .then(m => m.MemorialsModule)
      },
      {
        // Mismo módulo de Casos, montado aparte: data.insolvencia hace que
        // Cases/CaseCreate/TerminatedCases (ver isInsolvenciaScope) se
        // comporten como el módulo dedicado de Insolvencias en vez de Casos.
        path: 'insolvencias',
        canMatch: [roleGuard],
        data: { roles: ['r-admin', 'r-insolvencias'], insolvencia: true },
        loadChildren: () => import('./features/cases/cases.module')
          .then(m => m.CasesModule)
      },
      {
        // Mismo módulo de Memoriales, montado aparte: data.insolvencia hace
        // que Memorials (ver isInsolvenciaScope) liste y genere solo sobre
        // casos de Insolvencia.
        path: 'insolvencias/memorials',
        canMatch: [roleGuard],
        data: { roles: ['r-admin', 'r-insolvencias'], insolvencia: true },
        loadChildren: () => import('./features/memorials/memorials.module')
          .then(m => m.MemorialsModule)
      },
      {
        path: 'security',
        canMatch: [roleGuard],
        data: { roles: ['r-admin'] },
        loadChildren: () => import('./features/security/security.module')
          .then(m => m.SecurityModule)
      },
      {
        path: 'parametrics',
        canMatch: [roleGuard],
        data: { roles: ['r-admin'] },
        loadChildren: () => import('./features/parametrics/parametrics.module')
          .then(m => m.ParametricsModule)
      }
    ]
  },
  { path: 'forbidden', component: Forbidden },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })],
  exports: [RouterModule]
})
export class AppRoutingModule {}
