export type RolUsuario = 'Administrador' | 'Cajero' | 'Almacén';
export interface UsuarioLocal { id: string; nombre: string; rol: RolUsuario; activo: boolean; claveHash?: string; claveConfigurada?: boolean; }
export interface CategoriaLocal { id: string; nombre: string; }
export interface UbicacionLocal { id: string; nombre: string; descripcion: string; activo: boolean; }
export interface ConfiguracionLocal {
  usuarios: UsuarioLocal[];
  usuarioActualId: string;
  categorias: CategoriaLocal[];
  ubicaciones: UbicacionLocal[];
}
