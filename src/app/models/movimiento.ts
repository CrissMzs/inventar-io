export type TipoMovimiento =
  | 'entrada'
  | 'salida'
  | 'ajuste';

export interface Movimiento {
  id: string;

  productoId: string;
  productoNombre: string;
  sku: string;

  tipo: TipoMovimiento;

  cantidad: number;
  stockAnterior: number;
  stockResultante: number;

  ubicacion: string;
  referencia: string;
  nota: string;

  usuario: string;
  fecha: string;
}

export interface FormularioMovimiento {
  productoId: string;
  tipo: TipoMovimiento;
  cantidad: number;
  referencia: string;
  nota: string;
}

export interface EstadoAlmacenamiento {
  productos: import('./producto').Producto[];
  movimientos: Movimiento[];
}