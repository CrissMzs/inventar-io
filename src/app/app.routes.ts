import { Routes, CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { ProductosService } from './services/productos.service';
const requiereSesion: CanActivateFn = () => inject(ProductosService).sesion() ? true : inject(Router).createUrlTree(['/dashboard']);

const requiereAdmin: CanActivateFn = () => inject(ProductosService).admin() ? true : inject(Router).createUrlTree(['/dashboard']);
import { AprobacionesComponent } from './components/aprobaciones/aprobaciones.component';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { ProductosComponent } from './components/productos/productos.component';
import { InventarioComponent } from './components/inventario/inventario.component';
import { MovimientosComponent } from './components/movimientos/movimientos.component';
import { ProveedoresComponent } from './components/proveedores/proveedores.component';
import { ReportesComponent } from './components/reportes/reportes.component';
import { ConfiguracionComponent } from './components/configuracion/configuracion.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    component: DashboardComponent
  },
  {
    path: 'productos',
    canActivate: [requiereSesion],
    component: ProductosComponent
  },
  {
    path: 'inventario',
    canActivate: [requiereSesion],
    component: InventarioComponent
  },
  {
    path: 'movimientos',
    canActivate: [requiereSesion],
    component: MovimientosComponent
  },
  {
    path: 'proveedores',
    canActivate: [requiereSesion],
    component: ProveedoresComponent
  },
  {
    path: 'reportes',
    canActivate: [requiereSesion],
    component: ReportesComponent
  },
  {
    path: 'aprobaciones',
    canActivate: [requiereAdmin],
    component: AprobacionesComponent
  },
  {
    path: 'configuracion',
    canActivate: [requiereSesion],
    component: ConfiguracionComponent
  },
  {
    path: '**',
    redirectTo: 'dashboard'
  }
];