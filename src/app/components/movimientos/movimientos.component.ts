import { ConfirmacionService } from '../../services/confirmacion.service';
import {
  Component,
  HostListener,
  ChangeDetectorRef,
  inject
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  LucideArrowRight,
  LucideArrowLeft,
  LucideArrowLeftRight,
  LucideLayers,
  LucideSearch,
  LucidePlus,
  LucideDownload,
  LucideCalendar,
  LucideBox,
  LucideMonitor,
  LucideKeyboard,
  LucideMouse,
  LucideHeadphones,
  LucideLaptop,
  LucideMapPin,
  LucideTag,
  LucideUserRound,
  LucideFileText,
  LucideEllipsisVertical,
  LucideChevronLeft,
  LucideChevronRight,
  LucideX,
  LucideCheck
} from '@lucide/angular';

import { isTauri } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';

import {
  Movimiento,
  TipoMovimiento
} from '../../models/movimiento';

import { ProductosService } from '../../services/productos.service';

import { ContadorDirective } from '../../directives/contador.directive';

@Component({
  selector: 'app-movimientos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ContadorDirective,
    LucideArrowRight,
    LucideArrowLeft,
    LucideArrowLeftRight,
    LucideLayers,
    LucideSearch,
    LucidePlus,
    LucideDownload,
    LucideCalendar,
    LucideBox,
    LucideMonitor,
    LucideKeyboard,
    LucideMouse,
    LucideHeadphones,
    LucideLaptop,
    LucideMapPin,
    LucideTag,
    LucideUserRound,
    LucideFileText,
    LucideEllipsisVertical,
    LucideChevronLeft,
    LucideChevronRight,
    LucideX,
    LucideCheck
  ],
  templateUrl: './movimientos.component.html',
  styleUrl: './movimientos.component.css'
})
export class MovimientosComponent {
  private readonly inventarOperacionesPendientes = new Set<string>();


  private readonly servicio = inject(ProductosService);
  readonly admin=this.servicio.admin;
  private readonly confirmacion=inject(ConfirmacionService);
  eliminarHistorial(id:string):void {
    if(!this.admin()) return;
    this.confirmacion.pedir({titulo:'Eliminar movimiento',descripcion:'Se eliminará este registro del historial. Las existencias actuales no se modificarán; esta acción no revierte el movimiento.',aceptar:'Eliminar movimiento'},async()=>{await this.servicio.eliminarMovimiento(id);this.cerrarDetalles();this.errorGeneral='';this.mensaje='Movimiento eliminado del historial. Las existencias no cambiaron.';});
  }

  private readonly cd = inject(ChangeDetectorRef);

  readonly movimientos = this.servicio.movimientos;

  readonly productos = this.servicio.productos;

  // ==========================================
  // ESTADÍSTICAS
  // ==========================================

  get movimientosDelMes(): Movimiento[] {

    const ahora = new Date();

    const inicio = new Date(
      ahora.getFullYear(),
      ahora.getMonth(),
      1
    );

    const fin = new Date(
      ahora.getFullYear(),
      ahora.getMonth() + 1,
      1
    );

    return this.movimientos().filter(m => {

      const fecha = new Date(m.fecha);

      return fecha >= inicio && fecha < fin;

    });

  }

  get entradasMes(): number {

    return this.movimientosDelMes.filter(
      m => m.tipo === 'entrada'
    ).length;

  }

  get salidasMes(): number {

    return this.movimientosDelMes.filter(
      m => m.tipo === 'salida'
    ).length;

  }

  get ajustesMes(): number {

    return this.movimientosDelMes.filter(
      m => m.tipo === 'ajuste'
    ).length;

  }

  get totalMovimientos(): number {

    return this.movimientos().length;

  }

  // ==========================================
  // FILTROS
  // ==========================================

  busqueda = '';

  tipoSeleccionado = '';

  fechaSeleccionada = '';

  filtroProductoId = '';

  private normalizar(texto: string): string {

    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  }

  nombreTipo(tipo: TipoMovimiento): string {

    const nombres: Record<TipoMovimiento, string> = {

      entrada: 'Entrada',
      salida: 'Salida',
      ajuste: 'Ajuste'

    };

    return nombres[tipo];

  }

  get productosHistoricos() {

    const productos = new Map<
      string,
      { id: string; nombre: string; sku: string }
    >();

    // Incluye productos que ya fueron eliminados.

    this.movimientos().forEach(m => {

      if (!productos.has(m.productoId)) {

        productos.set(m.productoId, {

          id: m.productoId,

          nombre: m.productoNombre,

          sku: m.sku

        });

      }

    });

    this.productos().forEach(p => {

      productos.set(p.id, {

        id: p.id,

        nombre: p.nombre,

        sku: p.sku

      });

    });

    return [...productos.values()].sort(
      (a, b) => a.nombre.localeCompare(b.nombre)
    );

  }

  private coincideFecha(fecha: string): boolean {

    if (!this.fechaSeleccionada) {
      return true;
    }

    const ahora = new Date();

    const movimiento = new Date(fecha);

    const hoy = new Date(
      ahora.getFullYear(),
      ahora.getMonth(),
      ahora.getDate()
    );

    const manana = new Date(hoy);

    manana.setDate(manana.getDate() + 1);

    switch (this.fechaSeleccionada) {

      case 'hoy':

        return movimiento >= hoy &&
          movimiento < manana;

      case 'semana': {

        const inicio = new Date(hoy);

        inicio.setDate(inicio.getDate() - 6);

        return movimiento >= inicio &&
          movimiento < manana;

      }

      case 'mes': {

        const inicio = new Date(
          ahora.getFullYear(),
          ahora.getMonth(),
          1
        );

        const fin = new Date(
          ahora.getFullYear(),
          ahora.getMonth() + 1,
          1
        );

        return movimiento >= inicio &&
          movimiento < fin;

      }

      case 'anio': {

        return movimiento.getFullYear() ===
          ahora.getFullYear();

      }

      default:

        return true;

    }

  }

  get movimientosFiltrados(): Movimiento[] {

    const texto = this.normalizar(this.busqueda);

    return this.movimientos()

      .filter(m => {

        const coincideBusqueda = [

          m.productoNombre,
          m.sku,
          m.referencia,
          m.nota,
          m.usuario,
          m.ubicacion,
          this.nombreTipo(m.tipo)

        ].some(valor =>
          this.normalizar(valor).includes(texto)
        );

        const coincideTipo =
          !this.tipoSeleccionado ||
          m.tipo === this.tipoSeleccionado;

        const coincideProducto =
          !this.filtroProductoId ||
          m.productoId === this.filtroProductoId;

        return coincideBusqueda &&
          coincideTipo &&
          coincideProducto &&
          this.coincideFecha(m.fecha);

      })

      .sort((a, b) =>
        new Date(b.fecha).getTime() -
        new Date(a.fecha).getTime()
      );

  }

  cambiarFiltros(): void {

    this.paginaActual = 1;

  }

  limpiarFiltros(): void {

    this.busqueda = '';

    this.tipoSeleccionado = '';

    this.fechaSeleccionada = '';

    this.filtroProductoId = '';

    this.cambiarFiltros();

  }

  // ==========================================
  // PAGINACIÓN
  // ==========================================

  paginaActual = 1;

  movimientosPorPagina = 5;

  get totalPaginas(): number {

    return Math.max(
      1,
      Math.ceil(
        this.movimientosFiltrados.length /
        this.movimientosPorPagina
      )
    );

  }

  get movimientosPaginados(): Movimiento[] {

    const inicio =
      (this.paginaActual - 1) *
      this.movimientosPorPagina;

    return this.movimientosFiltrados.slice(

      inicio,

      inicio + this.movimientosPorPagina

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

  get primerMovimiento(): number {

    if (!this.movimientosFiltrados.length) {
      return 0;
    }

    return (
      (this.paginaActual - 1) *
      this.movimientosPorPagina
    ) + 1;

  }

  get ultimoMovimiento(): number {

    return Math.min(

      this.paginaActual * this.movimientosPorPagina,

      this.movimientosFiltrados.length

    );

  }

  cambiarPagina(pagina: number): void {

    if (pagina >= 1 && pagina <= this.totalPaginas) {

      this.paginaActual = pagina;

    }

  }

  // ==========================================
  // FORMATO
  // ==========================================

  formatearFecha(fecha: string): string {return this.servicio.fecha(fecha);}

  cantidadConSigno(cantidad: number): string {

    return cantidad > 0
      ? `+${cantidad}`
      : String(cantidad);

  }

  iconoProducto(nombreProducto: string): string {

    const nombre = this.normalizar(nombreProducto);

    if (nombre.includes('monitor')) {
      return 'monitor';
    }

    if (nombre.includes('teclado')) {
      return 'keyboard';
    }

    if (nombre.includes('mouse') ||
        nombre.includes('raton')) {
      return 'mouse';
    }

    if (nombre.includes('audifono') ||
        nombre.includes('auricular')) {
      return 'headphones';
    }

    if (nombre.includes('laptop') ||
        nombre.includes('portatil')) {
      return 'laptop';
    }

    return 'box';

  }

  // ==========================================
  // MODAL NUEVO MOVIMIENTO
  // ==========================================

  modalAbierto = false;

  tipoMovimiento: TipoMovimiento = 'entrada';

  productoSeleccionadoId = '';

  cantidad: number | null = 1;

  referencia = '';

  nota = '';

  error = '';

  errorGeneral = this.servicio.errorCarga;

  mensaje = '';

  get productosDisponibles() {

    return this.productos().filter(p => p.activo);

  }

  get productoSeleccionado() {

    return this.productos().find(
      p => p.id === this.productoSeleccionadoId
    );

  }

  abrirModal(): void {

    this.tipoMovimiento = 'entrada';

    this.productoSeleccionadoId = '';

    this.cantidad = 1;

    this.referencia = '';

    this.nota = '';

    this.error = '';

    this.mensaje = '';

    this.modalAbierto = true;

  }

  cerrarModal(): void {

    this.modalAbierto = false;

    this.error = '';

  }

  cambiarTipo(tipo: TipoMovimiento): void {

    this.tipoMovimiento = tipo;

    this.error = '';

    this.cantidad = tipo === 'ajuste'
      ? this.productoSeleccionado?.stock ?? 0
      : 1;

  }

  cambiarProducto(): void {

    this.error = '';

    if (this.tipoMovimiento === 'ajuste') {

      this.cantidad =
        this.productoSeleccionado?.stock ?? 0;

    }

  }

  get stockResultante(): number | null {

    const producto = this.productoSeleccionado;

    const cantidad = this.cantidad;

    if (
      !producto ||
      cantidad === null ||
      !Number.isSafeInteger(cantidad) ||
      cantidad < 0
    ) {
      return null;
    }

    switch (this.tipoMovimiento) {

      case 'entrada':

        return producto.stock + cantidad;

      case 'salida':

        return producto.stock - cantidad;

      case 'ajuste':

        return cantidad;

    }

  }

  get movimientoValido(): boolean {

    const producto = this.productoSeleccionado;

    const stock = this.stockResultante;

    return Boolean(

      producto?.activo &&

      stock !== null &&

      Number.isSafeInteger(stock) &&

      stock >= 0 &&

      stock !== producto.stock

    );

  }

  async guardarMovimiento(): Promise<void> {
    if(this.inventarOperacionesPendientes.has("guardarMovimiento")) return; this.inventarOperacionesPendientes.add("guardarMovimiento"); try {

    this.error = '';

    if (
      !this.movimientoValido ||
      this.cantidad === null
    ) {

      this.error = 'Completa los datos correctamente.';
      return;

    }

    try {

      await this.servicio.registrarMovimiento({

        productoId: this.productoSeleccionadoId,

        tipo: this.tipoMovimiento,

        cantidad: this.cantidad,

        referencia: this.referencia,

        nota: this.nota

      });

      this.limpiarFiltros();

      this.cerrarModal();

      this.mensaje =
        'Movimiento registrado correctamente.';

    } catch (error) {

      this.error = error instanceof Error
        ? error.message
        : 'No fue posible registrar el movimiento.';

    }

  
    } finally { this.inventarOperacionesPendientes.delete("guardarMovimiento"); }
}

  // ==========================================
  // CONSULTAR DETALLES
  // ==========================================

  movimientoDetalle: Movimiento | null = null;

  verDetalles(movimiento: Movimiento): void {

    this.movimientoDetalle = movimiento;

  }

  cerrarDetalles(): void {

    this.movimientoDetalle = null;

  }

  // ==========================================
  // EXPORTAR CSV
  // ==========================================

  exportando = false;

  private escaparCsv(valor: string | number): string {

    let texto = String(valor);

    // Evita que Excel interprete texto introducido
    // por el usuario como una fórmula.

    if (
      typeof valor === 'string' &&
      /^[\s]*[=+\-@]/.test(texto)
    ) {

      texto = "'" + texto;

    }

    return `"${texto.replace(/"/g, '""')}"`;

  }

  async exportar(): Promise<void> {

    if (this.exportando) {
      return;
    }

    this.errorGeneral = '';

    this.mensaje = '';

    const movimientos = this.movimientosFiltrados;

    if (!movimientos.length) {

      this.errorGeneral =
        'No hay movimientos para exportar.';

      return;

    }

    this.exportando = true;

    try {

      const encabezados = [

        'Fecha',
        'Tipo',
        'Producto',
        'SKU',
        'Cantidad',
        'Stock anterior',
        'Stock resultante',
        'Ubicación',
        'Referencia',
        'Usuario',
        'Nota'

      ];

      const filas = movimientos.map(m => [

        this.formatearFecha(m.fecha),

        this.nombreTipo(m.tipo),

        m.productoNombre,

        m.sku,

        m.cantidad,

        m.stockAnterior,

        m.stockResultante,

        m.ubicacion,

        m.referencia,

        m.usuario,

        m.nota

      ]);

      const contenido = '\uFEFF' + [

        encabezados,

        ...filas

      ].map(fila =>

        fila.map(valor => this.escaparCsv(valor))
          .join(',')

      ).join('\r\n');

      const nombreArchivo =
        `movimientos-${new Date().toISOString().slice(0, 10)}.csv`;

      if (isTauri()) {

        // Ventana nativa para guardar el archivo.

        const ruta = await save({

          defaultPath: nombreArchivo,

          filters: [

            {
              name: 'Archivo CSV',
              extensions: ['csv']
            }

          ]

        });

        if (!ruta) {
          return;
        }

        await writeTextFile(ruta, contenido);

      } else {

        // Alternativa para ejecutar Angular
        // directamente desde el navegador.

        const blob = new Blob(

          [contenido],

          { type: 'text/csv;charset=utf-8;' }

        );

        const url = URL.createObjectURL(blob);

        const enlace = document.createElement('a');

        enlace.href = url;

        enlace.download = nombreArchivo;

        document.body.appendChild(enlace);

        enlace.click();

        enlace.remove();

        setTimeout(
          () => URL.revokeObjectURL(url),
          1000
        );

      }

      this.mensaje =
        'Historial exportado correctamente.';

    } catch (error) {

      this.errorGeneral = error instanceof Error
        ? error.message
        : String(error);

    } finally {

      this.exportando = false;

      this.cd.markForCheck();

    }

  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {

    if (this.movimientoDetalle) {

      this.cerrarDetalles();

    } else if (this.modalAbierto) {

      this.cerrarModal();

    }

  }

}