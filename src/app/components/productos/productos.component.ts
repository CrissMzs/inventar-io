import { idSeguro } from '../../models/id-seguro';
import { Component, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  LucideBox,
  LucideSearch,
  LucidePlus,
  LucidePencil,
  LucideTrash2,
  LucideList,
  LucideLayoutGrid,
  LucideChevronLeft,
  LucideChevronRight,
  LucideX,
  LucideCheck,
  LucideTag,
  LucideLayers,
  LucideMapPin,
  LucideBell,
  LucideDollarSign,
  LucideFileText,
  LucideMonitor,
  LucideHeadphones,
  LucideMouse
} from '@lucide/angular';

import {
  Producto,
  FormularioProducto,
  obtenerEstado
} from '../../models/producto';

import {
  ProductosService
} from '../../services/productos.service';

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideBox,
    LucideSearch,
    LucidePlus,
    LucidePencil,
    LucideTrash2,
    LucideList,
    LucideLayoutGrid,
    LucideChevronLeft,
    LucideChevronRight,
    LucideX,
    LucideCheck,
    LucideTag,
    LucideLayers,
    LucideMapPin,
    LucideBell,
    LucideDollarSign,
    LucideFileText,
    LucideMonitor,
    LucideHeadphones,
    LucideMouse
  ],
  templateUrl: './productos.component.html',
  styleUrl: './productos.component.css'
})
export class ProductosComponent {
  private readonly inventarOperacionesPendientes = new Set<string>();


  private readonly servicio = inject(ProductosService);
  readonly admin=this.servicio.admin;

  readonly productos = this.servicio.productos;
  readonly obtenerEstado = obtenerEstado;

  // Catálogos administrados desde Configuración.

  get categorias(): string[] {
    return this.servicio.categorias()
      .map(categoria => categoria.nombre);
  }

  get ubicaciones(): string[] {
    return this.servicio.ubicaciones()
      .filter(ubicacion =>
        ubicacion.activo ||
        ubicacion.nombre === this.productoEditando?.ubicacion
      )
      .map(ubicacion => ubicacion.nombre);
  }

  estados = [
    'Disponible',
    'Bajo',
    'Inactivo'
  ];

  // Filtros

  busqueda = '';
  categoriaSeleccionada = '';
  estadoSeleccionado = '';

  // Vista y paginación

  vista: 'lista' | 'cuadricula' = 'lista';

  paginaActual = 1;
  productosPorPagina = 5;

  // Selección múltiple

  seleccionados = new Set<string>();

  // Modal

  modalAbierto = false;
  productoEditando: Producto | null = null;

  formulario: FormularioProducto = this.formularioVacio();

  error = '';
  errorGeneral = this.servicio.errorCarga;

  // Confirmación de eliminación

  modalEliminar = false;
  idsEliminar: string[] = [];

  // ===============================
  // FILTROS
  // ===============================

  get productosFiltrados(): Producto[] {

    const busqueda = this.busqueda.trim().toLowerCase();

    return this.productos().filter(producto => {

      const coincideBusqueda =
        producto.nombre.toLowerCase().includes(busqueda) ||
        producto.sku.toLowerCase().includes(busqueda) ||
        producto.categoria.toLowerCase().includes(busqueda);

      const coincideCategoria =
        !this.categoriaSeleccionada ||
        producto.categoria === this.categoriaSeleccionada;

      const coincideEstado =
        !this.estadoSeleccionado ||
        obtenerEstado(producto) === this.estadoSeleccionado;

      return coincideBusqueda &&
        coincideCategoria &&
        coincideEstado;

    });

  }

  cambiarFiltros(): void {

    this.paginaActual = 1;
    this.seleccionados.clear();

  }

  cambiarVista(vista: 'lista' | 'cuadricula'): void {

    this.vista = vista;
    this.paginaActual = 1;

  }

  // ===============================
  // PAGINACIÓN
  // ===============================

  get totalPaginas(): number {

    return Math.max(
      1,
      Math.ceil(
        this.productosFiltrados.length /
        this.productosPorPagina
      )
    );

  }

  get productosPaginados(): Producto[] {

    const inicio =
      (this.paginaActual - 1) * this.productosPorPagina;

    return this.productosFiltrados.slice(
      inicio,
      inicio + this.productosPorPagina
    );

  }

  get paginas(): number[] {

    const inicio = Math.max(
      1,
      Math.min(
        this.paginaActual - 2,
        this.totalPaginas - 4
      )
    );

    const fin = Math.min(
      this.totalPaginas,
      inicio + 4
    );

    return Array.from(
      { length: fin - inicio + 1 },
      (_, i) => inicio + i
    );

  }

  get primerProducto(): number {

    if (!this.productosFiltrados.length) {
      return 0;
    }

    return (this.paginaActual - 1) *
      this.productosPorPagina + 1;

  }

  get ultimoProducto(): number {

    return Math.min(
      this.paginaActual * this.productosPorPagina,
      this.productosFiltrados.length
    );

  }

  cambiarPagina(pagina: number): void {

    if (pagina >= 1 && pagina <= this.totalPaginas) {
      this.paginaActual = pagina;
    }

  }

  // ===============================
  // SELECCIÓN
  // ===============================

  get todosSeleccionados(): boolean {

    return this.productosPaginados.length > 0 &&
      this.productosPaginados.every(
        p => this.seleccionados.has(p.id)
      );

  }

  seleccionarProducto(id: string): void {

    if (this.seleccionados.has(id)) {
      this.seleccionados.delete(id);
    } else {
      this.seleccionados.add(id);
    }

  }

  seleccionarTodos(): void {

    const seleccionar = !this.todosSeleccionados;

    this.productosPaginados.forEach(producto => {

      if (seleccionar) {
        this.seleccionados.add(producto.id);
      } else {
        this.seleccionados.delete(producto.id);
      }

    });

  }

  // ===============================
  // FORMULARIO
  // ===============================

  private formularioVacio(): FormularioProducto {

    return {
      nombre: '',
      sku: '',
      categoria: '',
      precio: 0,
      stock: 0,
      stockMinimo: 0,
      ubicacion: '',
      activo: true,
      descripcion: ''
    };

  }

  abrirNuevoProducto(): void {

    this.productoEditando = null;
    this.formulario = this.formularioVacio();

    this.error = '';
    this.modalAbierto = true;

  }

  editarProducto(producto: Producto): void {

    this.productoEditando = producto;

    this.formulario = {
      nombre: producto.nombre,
      sku: producto.sku,
      categoria: producto.categoria,
      precio: producto.precio,
      stock: producto.stock,
      stockMinimo: producto.stockMinimo,
      ubicacion: producto.ubicacion,
      activo: producto.activo,
      descripcion: producto.descripcion
    };

    this.error = '';
    this.modalAbierto = true;

  }

  cerrarModal(): void {

    this.modalAbierto = false;
    this.productoEditando = null;
    this.error = '';

  }

  get estadoFormulario(): string {
    return obtenerEstado(this.formulario);
  }

  get stockBajoFormulario(): boolean {

    return this.formulario.stock === 0 ||
      this.formulario.stock <= this.formulario.stockMinimo;

  }

  async guardarProducto(): Promise<void> {
    if(this.inventarOperacionesPendientes.has("guardarProducto")) return; this.inventarOperacionesPendientes.add("guardarProducto"); try {

    this.error = '';

    const datos: FormularioProducto = {
      ...this.formulario,
      nombre: this.formulario.nombre.trim(),
      sku: this.formulario.sku.trim().toUpperCase(),
      descripcion: this.formulario.descripcion.trim()
    };

    if (!datos.nombre || !datos.sku || !datos.categoria) {

      this.error = 'Completa todos los campos obligatorios.';
      return;

    }

    if (
      !Number.isFinite(datos.precio) ||
      datos.precio < 0
    ) {

      this.error = 'Introduce un precio válido.';
      return;

    }

    if (
      !Number.isInteger(datos.stock) ||
      !Number.isInteger(datos.stockMinimo) ||
      datos.stock < 0 ||
      datos.stockMinimo < 0
    ) {

      this.error =
        'Las existencias deben ser números enteros positivos o cero.';

      return;

    }

    if (
      this.servicio.existeSku(
        datos.sku,
        this.productoEditando?.id
      )
    ) {

      this.error = 'Ya existe un producto con ese código SKU.';
      return;

    }

    const fecha = new Date().toISOString();

    const producto: Producto = {

      ...datos,

      precio: Math.round(datos.precio * 100) / 100,

      id: this.productoEditando?.id ??
        idSeguro(),

      fechaCreacion:
        this.productoEditando?.fechaCreacion ?? fecha,

      fechaActualizacion: fecha

    };

    try {

      if (this.productoEditando) {

        await this.servicio.actualizar(producto, this.productoEditando?.fechaActualizacion);

      } else {

        await this.servicio.crear(producto);

        this.busqueda = '';
        this.categoriaSeleccionada = '';
        this.estadoSeleccionado = '';

        this.cambiarFiltros();

        this.paginaActual = this.totalPaginas;

      }

      this.paginaActual = Math.min(
        this.paginaActual,
        this.totalPaginas
      );

      this.cerrarModal();

    } catch (error) {

      this.error = error instanceof Error
        ? error.message
        : 'No fue posible guardar el producto.';

    }

  
    } finally { this.inventarOperacionesPendientes.delete("guardarProducto"); }
}

  // ===============================
  // ELIMINACIÓN
  // ===============================

  eliminarProducto(producto: Producto): void {

    this.idsEliminar = [producto.id];
    this.modalEliminar = true;
    this.errorGeneral = '';

  }

  eliminarSeleccionados(): void {

    if (!this.seleccionados.size) {
      return;
    }

    this.idsEliminar = [...this.seleccionados];
    this.modalEliminar = true;
    this.errorGeneral = '';

  }

  async confirmarEliminacion(): Promise<void> {
    if(!this.modalEliminar||!this.admin()||!this.idsEliminar.length)return;
    if(this.inventarOperacionesPendientes.has("confirmarEliminacion")) return; this.inventarOperacionesPendientes.add("confirmarEliminacion"); try {

    try {

      await this.servicio.eliminarVarios(this.idsEliminar);

      this.idsEliminar.forEach(
        id => this.seleccionados.delete(id)
      );

      this.paginaActual = Math.min(
        this.paginaActual,
        this.totalPaginas
      );

      this.cerrarEliminacion();

    } catch (error) {

      this.errorGeneral = error instanceof Error
        ? error.message
        : 'No fue posible eliminar los productos.';

      this.cerrarEliminacion();

    }

  
    } finally { this.inventarOperacionesPendientes.delete("confirmarEliminacion"); }
}

  get eliminando():boolean { return this.inventarOperacionesPendientes.has("confirmarEliminacion"); }

  cancelarEliminacion(): void {
    if(this.eliminando)return;
    this.cerrarEliminacion();
  }

  private cerrarEliminacion():void {
    this.modalEliminar = false;
    this.idsEliminar = [];

  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {

    if (this.modalEliminar) {
      this.cancelarEliminacion();
    } else if (this.modalAbierto) {
      this.cerrarModal();
    }

  }

}