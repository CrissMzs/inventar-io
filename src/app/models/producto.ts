export type EstadoProducto =
  | 'Disponible'
  | 'Bajo'
  | 'Inactivo';

export interface Producto {

  id: string;

  nombre: string;
  sku: string;
  categoria: string;

  precio: number;
  stock: number;
  stockMinimo: number;

  ubicacion: string;
  activo: boolean;

  descripcion: string;

  fechaCreacion: string;
  fechaActualizacion: string;

}

export type FormularioProducto = Omit<
  Producto,
  'id' | 'fechaCreacion' | 'fechaActualizacion'
>;

export function obtenerEstado(
  producto: Pick<Producto, 'activo' | 'stock' | 'stockMinimo'>
): EstadoProducto {

  if (!producto.activo) {
    return 'Inactivo';
  }

  if (producto.stock === 0 || producto.stock <= producto.stockMinimo) {
    return 'Bajo';
  }

  return 'Disponible';

}