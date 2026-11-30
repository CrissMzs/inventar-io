import { inject, provideAppInitializer } from '@angular/core';
import { ProductosService } from './productos.service';
export function inicializarInventarDisco() {
  return provideAppInitializer(() => inject(ProductosService).iniciar());
}
