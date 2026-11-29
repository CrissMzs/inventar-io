import { Injectable, computed, signal } from '@angular/core';
import { Producto } from '../models/producto';
import { Movimiento, TipoMovimiento, FormularioMovimiento, EstadoAlmacenamiento } from '../models/movimiento';
import { ConfiguracionLocal, UsuarioLocal, RolUsuario, CategoriaLocal, UbicacionLocal } from '../models/configuracion';

import { generarDemo } from '../models/demo';

type Estado = EstadoAlmacenamiento & { configuracion: ConfiguracionLocal; demoCargada?: boolean };
const clave = 'inventar-io.estado.v1';
const normalizar = (v: string) => v.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const roles: RolUsuario[] = ['Administrador', 'Cajero', 'Almacén'];
const categoriasIniciales = ['Electrónica', 'Cómputo', 'Accesorios', 'Audio', 'Papelería', 'Otros'];
const ubicacionesIniciales = ['Almacén principal', 'Almacén secundario', 'Estante A', 'Estante B', 'Estante C'];
function inicial(productos: Producto[] = []): ConfiguracionLocal {
  const usuario: UsuarioLocal = { id: 'usuario-inicial', nombre: 'CrissMzs', rol: 'Administrador', activo: true };
  // Se conservan también las opciones previas de los formularios, aunque aún no tengan productos.
  const categorias = [...new Set([...categoriasIniciales, ...productos.map(p => p.categoria).filter(Boolean)])];
  const ubicaciones = [...new Set([...ubicacionesIniciales, ...productos.map(p => p.ubicacion).filter(Boolean)])];
  return { usuarios: [usuario], usuarioActualId: usuario.id,
    categorias: categorias.map(nombre => ({ id: crypto.randomUUID(), nombre })),
    ubicaciones: ubicaciones.map(nombre => ({ id: crypto.randomUUID(), nombre, descripcion: '', activo: true })) };
}
@Injectable({ providedIn: 'root' })
export class ProductosService {
  private readonly estado = signal<Estado>({ productos: [], movimientos: [], configuracion: inicial() });
  readonly productos = computed(() => this.estado().productos);
  readonly movimientos = computed(() => this.estado().movimientos);
  readonly configuracion = computed(() => this.estado().configuracion);
  readonly usuarios = computed(() => this.configuracion().usuarios);
  readonly categorias = computed(() => this.configuracion().categorias);
  readonly ubicaciones = computed(() => this.configuracion().ubicaciones);
  readonly usuarioActual = computed(() => this.usuarios().find(u => u.id === this.configuracion().usuarioActualId && u.activo) ?? this.usuarios().find(u => u.activo)!);
  errorCarga = '';
  constructor() { this.cargar(); }
  private cargar(): void {
    try {
      const raw = localStorage.getItem(clave);
      if (raw !== null) {
        const datos = JSON.parse(raw);
        if (!datos || !Array.isArray(datos.productos) || !Array.isArray(datos.movimientos)) throw new Error('Formato inválido');
        if (datos.configuracion !== undefined) {
          const c = datos.configuracion;
          if (!c || !Array.isArray(c.usuarios) || !Array.isArray(c.categorias) || !Array.isArray(c.ubicaciones) || !c.usuarios.some((u: UsuarioLocal) => u.activo)) throw new Error('Configuración inválida');
          this.estado.set(datos);
        } else {
          this.guardar({ ...datos, configuracion: inicial(datos.productos) });
        }
      } else {
        const anterior = localStorage.getItem('inventar-io.productos');
        const productos = anterior === null ? [] : JSON.parse(anterior);
        if (!Array.isArray(productos)) throw new Error('Formato inválido');
        this.guardar({ productos, movimientos: [], configuracion: inicial(productos) });
      }
    } catch { this.errorCarga = 'No fue posible leer o migrar los datos almacenados.'; }
  }
  private guardar(estado: Estado): void {
    if (this.errorCarga) throw new Error(this.errorCarga);
    localStorage.setItem(clave, JSON.stringify(estado));
    this.estado.set(estado);
  }
  private guardarConfig(configuracion: ConfiguracionLocal, productos = this.productos()): void {
    this.guardar({ ...this.estado(), configuracion, productos });
  }
  obtenerTodos(): Producto[] { return [...this.productos()]; }
  obtenerPorId(id: string): Producto | undefined { return this.productos().find(p => p.id === id); }
  existeSku(sku: string, excluirId?: string): boolean { return this.productos().some(p => p.sku.trim().toLowerCase() === sku.trim().toLowerCase() && p.id !== excluirId); }
  private validarStock(stock: number): void { if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('El stock debe ser un entero mayor o igual a cero.'); }
  private validarCatalogos(p: Producto, anterior?: Producto): void {
    if (!this.categorias().some(c => c.nombre === p.categoria)) throw new Error('Selecciona una categoría existente.');
    if (p.ubicacion && !this.ubicaciones().some(u => u.nombre === p.ubicacion && (u.activo || anterior?.ubicacion === p.ubicacion))) throw new Error('Selecciona una ubicación activa.');
  }
  private construirMovimiento(p: Producto, tipo: TipoMovimiento, anterior: number, resultado: number, referencia: string, nota: string): Movimiento {
    return { id: crypto.randomUUID(), productoId: p.id, productoNombre: p.nombre, sku: p.sku, tipo,
      cantidad: resultado - anterior, stockAnterior: anterior, stockResultante: resultado, ubicacion: p.ubicacion,
      referencia: referencia.trim(), nota: nota.trim(), usuario: this.usuarioActual().nombre, fecha: new Date().toISOString() };
  }
  crear(producto: Producto): void {
    if (this.existeSku(producto.sku)) throw new Error('Ya existe un producto con ese SKU.');
    this.validarStock(producto.stock); this.validarCatalogos(producto);
    const movimientos = [...this.movimientos()];
    if (producto.stock > 0) movimientos.unshift(this.construirMovimiento(producto, 'entrada', 0, producto.stock, 'STOCK-INICIAL', 'Existencias iniciales del producto.'));
    this.guardar({ ...this.estado(), productos: [...this.productos(), producto], movimientos });
  }
  actualizar(producto: Producto): void {
    const anterior = this.obtenerPorId(producto.id);
    if (!anterior) throw new Error('El producto ya no existe.');
    if (this.existeSku(producto.sku, producto.id)) throw new Error('Ya existe un producto con ese SKU.');
    this.validarStock(producto.stock); this.validarCatalogos(producto, anterior);
    const movimientos = [...this.movimientos()];
    if (anterior.stock !== producto.stock) movimientos.unshift(this.construirMovimiento(producto, 'ajuste', anterior.stock, producto.stock, 'EDICION-PRODUCTO', 'Modificación de existencias desde el catálogo.'));
    this.guardar({ ...this.estado(), productos: this.productos().map(p => p.id === producto.id ? producto : p), movimientos });
  }
  eliminar(id: string): void { this.eliminarVarios([id]); }
  eliminarVarios(ids: string[]): void {
    const movimientos = [...this.movimientos()];
    for (const p of this.productos().filter(p => ids.includes(p.id) && p.stock > 0)) movimientos.unshift(this.construirMovimiento(p, 'salida', p.stock, 0, 'BAJA-PRODUCTO', 'Retirada de existencias por eliminación del producto.'));
    this.guardar({ ...this.estado(), productos: this.productos().filter(p => !ids.includes(p.id)), movimientos });
  }
  registrarMovimiento(datos: FormularioMovimiento): Movimiento {
    const p = this.obtenerPorId(datos.productoId);
    if (!p || !p.activo) throw new Error('El producto no existe o está inactivo.');
    this.validarStock(datos.cantidad);
    let resultado: number;
    switch (datos.tipo) {
      case 'entrada': resultado = p.stock + datos.cantidad; break;
      case 'salida': resultado = p.stock - datos.cantidad; break;
      case 'ajuste': resultado = datos.cantidad; break;
      default: throw new Error('Tipo de movimiento incorrecto.');
    }
    if (resultado < 0) throw new Error('No hay suficientes existencias.');
    this.validarStock(resultado);
    if (resultado === p.stock) throw new Error('El movimiento no modifica las existencias.');
    const m = this.construirMovimiento(p, datos.tipo, p.stock, resultado, datos.referencia, datos.nota);
    this.guardar({ ...this.estado(), productos: this.productos().map(x => x.id === p.id ? { ...x, stock: resultado, fechaActualizacion: m.fecha } : x), movimientos: [m, ...this.movimientos()] });
    return m;
  }
  readonly demoCargada = computed(() => this.estado().demoCargada === true);
  cargarDemo(): { productos: number; movimientos: number } {
    if (this.errorCarga) throw new Error(this.errorCarga);
    if (this.demoCargada()) throw new Error('La demostración ya fue cargada.');
    const demo = generarDemo(this.productos(), this.configuracion());
    const movimientos = [...demo.movimientos.reverse(), ...this.movimientos()]
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    this.guardar({ ...this.estado(), productos: [...this.productos(), ...demo.productos],
      movimientos, configuracion: demo.configuracion, demoCargada: true });
    return { productos: demo.productos.length, movimientos: demo.movimientos.length };
  }
  // Configuración: los cambios de catálogo y productos se guardan juntos.
  private validarNombre<T extends { id: string; nombre: string }>(lista: T[], nombre: string, id?: string): string {
    const limpio = nombre.trim();
    if (!limpio || limpio.length > 100) throw new Error('Introduce un nombre válido (máximo 100 caracteres).');
    if (lista.some(x => x.id !== id && normalizar(x.nombre) === normalizar(limpio))) throw new Error('Ya existe un registro con ese nombre.');
    if (id && !lista.some(x => x.id === id)) throw new Error('El registro ya no existe.');
    return limpio;
  }
  guardarUsuario(datos: Omit<UsuarioLocal, 'id'>, id?: string): void {
    const nombre = this.validarNombre(this.usuarios(), datos.nombre, id);
    if (!roles.includes(datos.rol)) throw new Error('Rol inválido.');
    if (id === this.usuarioActual().id && !datos.activo) throw new Error('Cambia de usuario antes de desactivar el usuario actual.');
    const usuario: UsuarioLocal = { ...datos, nombre, id: id ?? crypto.randomUUID() };
    const usuarios = id ? this.usuarios().map(u => u.id === id ? usuario : u) : [...this.usuarios(), usuario];
    this.guardarConfig({ ...this.configuracion(), usuarios });
  }
  cambiarUsuario(id: string): void {
    if (!this.usuarios().some(u => u.id === id && u.activo)) throw new Error('El usuario no está activo.');
    this.guardarConfig({ ...this.configuracion(), usuarioActualId: id });
  }
  eliminarUsuario(id: string): void {
    if (id === this.usuarioActual().id) throw new Error('No puedes eliminar el usuario actual.');
    this.guardarConfig({ ...this.configuracion(), usuarios: this.usuarios().filter(u => u.id !== id) });
  }
  guardarCategoria(nombre: string, id?: string): void {
    nombre = this.validarNombre(this.categorias(), nombre, id);
    const anterior = this.categorias().find(c => c.id === id);
    const categoria: CategoriaLocal = { id: id ?? crypto.randomUUID(), nombre };
    const categorias = id ? this.categorias().map(c => c.id === id ? categoria : c) : [...this.categorias(), categoria];
    const fecha = new Date().toISOString();
    const productos = anterior && anterior.nombre !== nombre ? this.productos().map(p => p.categoria === anterior.nombre ? { ...p, categoria: nombre, fechaActualizacion: fecha } : p) : this.productos();
    this.guardarConfig({ ...this.configuracion(), categorias }, productos);
  }
  eliminarCategoria(id: string): void {
    const c = this.categorias().find(x => x.id === id); if (!c) return;
    if (this.productos().some(p => p.categoria === c.nombre)) throw new Error('La categoría tiene productos asociados. Reasígnalos antes de eliminarla.');
    this.guardarConfig({ ...this.configuracion(), categorias: this.categorias().filter(x => x.id !== id) });
  }
  guardarUbicacion(datos: Omit<UbicacionLocal, 'id'>, id?: string): void {
    const nombre = this.validarNombre(this.ubicaciones(), datos.nombre, id);
    const anterior = this.ubicaciones().find(u => u.id === id);
    const ubicacion: UbicacionLocal = { ...datos, nombre, descripcion: datos.descripcion.trim(), id: id ?? crypto.randomUUID() };
    const ubicaciones = id ? this.ubicaciones().map(u => u.id === id ? ubicacion : u) : [...this.ubicaciones(), ubicacion];
    const fecha = new Date().toISOString();
    const productos = anterior && anterior.nombre !== nombre ? this.productos().map(p => p.ubicacion === anterior.nombre ? { ...p, ubicacion: nombre, fechaActualizacion: fecha } : p) : this.productos();
    this.guardarConfig({ ...this.configuracion(), ubicaciones }, productos);
  }
  eliminarUbicacion(id: string): void {
    const u = this.ubicaciones().find(x => x.id === id); if (!u) return;
    if (this.productos().some(p => p.ubicacion === u.nombre)) throw new Error('La ubicación tiene productos asociados. Reasígnalos antes de eliminarla.');
    this.guardarConfig({ ...this.configuracion(), ubicaciones: this.ubicaciones().filter(x => x.id !== id) });
  }
}
