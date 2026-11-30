import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideSettings, LucideUsers, LucideBox, LucideMapPin, LucideInfo, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideCheck, LucideBell, LucideRefreshCw, LucideBan, LucideCalendar, LucideClock, LucideFileText, LucideMonitor, LucideArrowRight, LucideUserRound, LucideChevronLeft, LucideChevronRight, } from '@lucide/angular';
import { isTauri } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { openUrl } from '@tauri-apps/plugin-opener';
import { RedService } from '../../services/red.service';
import { ProductosService } from '../../services/productos.service';
import { RolUsuario, UsuarioLocal, CategoriaLocal, UbicacionLocal } from '../../models/configuracion';
import { ContadorDirective } from '../../directives/contador.directive';

type Pestana = 'general' | 'usuarios' | 'categorias' | 'ubicaciones' | 'acerca' | 'red';
type Catalogo = 'usuarios' | 'categorias' | 'ubicaciones';
type Registro = UsuarioLocal | CategoriaLocal | UbicacionLocal;
type Fila = { id: string; nombre: string; detalle: string; activo: boolean; total: number; actual: boolean; registro: Registro };
const normalizar = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
@Component({
  selector: 'app-configuracion', standalone: true,
  imports: [CommonModule, FormsModule, ContadorDirective, LucideSettings, LucideUsers, LucideBox, LucideMapPin, LucideInfo, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideCheck, LucideBell, LucideRefreshCw, LucideBan, LucideCalendar, LucideClock, LucideFileText, LucideMonitor, LucideArrowRight, LucideUserRound, LucideChevronLeft, LucideChevronRight],
  templateUrl: './configuracion.component.html', styleUrl: './configuracion.component.css'
})
export class ConfiguracionComponent implements OnInit {
  private readonly servicio = inject(ProductosService);
  private readonly cd = inject(ChangeDetectorRef);
  readonly red = inject(RedService);
  readonly pestana = signal<Pestana>('general');
  readonly menu: { id: Pestana; nombre: string; descripcion: string }[] = [
    { id: 'general', nombre: 'General', descripcion: 'Ajustes principales del sistema' },
    { id: 'usuarios', nombre: 'Usuarios y roles', descripcion: 'Gestiona los usuarios del sistema' },
    { id: 'categorias', nombre: 'Categorías', descripcion: 'Organiza tus productos por categorías' },
    { id: 'ubicaciones', nombre: 'Ubicaciones', descripcion: 'Gestiona almacenes, sucursales y áreas de almacenamiento' },
    { id: 'red', nombre: 'Red', descripcion: 'Lector de códigos de barras desde el celular' },
    { id: 'acerca', nombre: 'Acerca de', descripcion: 'Información del sistema y la aplicación' }
  ];
  readonly vista = computed(() => this.menu.find(m => m.id === this.pestana())!);
  readonly usuarioActual = this.servicio.usuarioActual;
  readonly roles: RolUsuario[] = ['Administrador', 'Cajero', 'Almacén'];
  // Solo demostración; no se leen ni guardan en el servicio.
  general = { empresa: 'Mi Empresa', rfc: '', telefono: '', alertas: true, actualizar: true, negativo: false, fecha: 'dd/MM/yyyy', hora: '24 horas' };
  readonly busqueda = signal('');
  readonly pagina = signal(1);
  readonly porPagina = 5;
  readonly filas = computed<Fila[]>(() => {
    const p = this.servicio.productos();
    let filas: Fila[] = [];
    switch (this.pestana()) {
      case 'usuarios': filas = this.servicio.usuarios().map(u => ({ id: u.id, nombre: u.nombre, detalle: u.rol, activo: u.activo, total: 0, actual: u.id === this.usuarioActual().id, registro: u })); break;
      case 'categorias': filas = this.servicio.categorias().map(c => ({ id: c.id, nombre: c.nombre, detalle: '', activo: true, total: p.filter(x => x.categoria === c.nombre).length, actual: false, registro: c })); break;
      case 'ubicaciones': filas = this.servicio.ubicaciones().map(u => ({ id: u.id, nombre: u.nombre, detalle: u.descripcion, activo: u.activo, total: p.filter(x => x.ubicacion === u.nombre).length, actual: false, registro: u })); break;
    }
    const q = normalizar(this.busqueda());
    return filas.filter(f => normalizar(`${f.nombre} ${f.detalle} ${f.activo ? 'Activo' : 'Inactivo'}`).includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX'));
  });
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.filas().length / this.porPagina)));
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.totalPaginas()));
  readonly visibles = computed(() => this.filas().slice((this.paginaActual() - 1) * this.porPagina, this.paginaActual() * this.porPagina));
  readonly paginas = computed(() => { const inicio = Math.max(1, Math.min(this.paginaActual() - 2, this.totalPaginas() - 4)); return Array.from({ length: Math.min(5, this.totalPaginas() - inicio + 1) }, (_, i) => inicio + i); });
  cambiarPestana(id: Pestana): void { if (this.pestana() === id) return; this.pestana.set(id); if (id === 'red') void this.red.refrescar(); this.busqueda.set(''); this.pagina.set(1); this.error = this.servicio.errorCarga; this.mensaje = ''; }
  buscar(v: string): void { this.busqueda.set(v); this.pagina.set(1); }
  cambiarPagina(p: number): void { if (p >= 1 && p <= this.totalPaginas()) this.pagina.set(p); }
  get catalogo(): Catalogo { return this.pestana() as Catalogo; }
  get singular(): string { return this.catalogo === 'usuarios' ? 'usuario' : this.catalogo === 'categorias' ? 'categoría' : 'ubicación'; }
  get nuevoTexto(): string { return this.catalogo === 'usuarios' ? 'Nuevo usuario' : this.catalogo === 'categorias' ? 'Nueva categoría' : 'Nueva ubicación'; }
  error = this.servicio.errorCarga;
  mensaje = '';
  modal: 'editar' | 'eliminar' | null = null;
  modalCatalogo: Catalogo = 'usuarios';
  editandoId: string | undefined;
  formulario = { nombre: '', rol: 'Cajero' as RolUsuario, descripcion: '', activo: true };
  eliminarFila: Fila | null = null;
  errorModal = '';
  get modalSingular(): string { return this.modalCatalogo === 'usuarios' ? 'usuario' : this.modalCatalogo === 'categorias' ? 'categoría' : 'ubicación'; }
  get modalTitulo(): string { return this.editandoId ? `Editar ${this.modalSingular}` : this.modalCatalogo === 'usuarios' ? 'Nuevo usuario' : `Nueva ${this.modalSingular}`; }
  abrirFormulario(fila?: Fila): void {
    this.modalCatalogo = this.catalogo; this.editandoId = fila?.id;
    this.formulario = { nombre: fila?.nombre ?? '', rol: this.catalogo === 'usuarios' && fila ? (fila.registro as UsuarioLocal).rol : 'Cajero', descripcion: this.catalogo === 'ubicaciones' ? fila?.detalle ?? '' : '', activo: fila?.activo ?? true };
    this.errorModal = ''; this.modal = 'editar'; this.mensaje = '';
  }
  cerrarModal(): void { this.modal = null; this.errorModal = ''; this.eliminarFila = null; }
  guardar(): void {
    this.errorModal = '';
    try {
      const f = this.formulario;
      switch (this.modalCatalogo) {
        case 'usuarios': this.servicio.guardarUsuario({ nombre: f.nombre, rol: f.rol, activo: f.activo }, this.editandoId); break;
        case 'categorias': this.servicio.guardarCategoria(f.nombre, this.editandoId); break;
        case 'ubicaciones': this.servicio.guardarUbicacion({ nombre: f.nombre, descripcion: f.descripcion, activo: f.activo }, this.editandoId); break;
      }
      this.mensaje = this.editandoId ? 'Cambios guardados correctamente.' : 'Registro creado correctamente.';
      this.pagina.set(this.paginaActual()); this.cerrarModal();
    } catch (e) { this.errorModal = e instanceof Error ? e.message : String(e); }
  }
  pedirEliminar(f: Fila): void { this.modalCatalogo = this.catalogo; this.eliminarFila = f; this.errorModal = ''; this.modal = 'eliminar'; this.mensaje = ''; }
  confirmarEliminar(): void {
    if (!this.eliminarFila) return;
    try {
      const id = this.eliminarFila.id;
      switch (this.modalCatalogo) {
        case 'usuarios': this.servicio.eliminarUsuario(id); break;
        case 'categorias': this.servicio.eliminarCategoria(id); break;
        case 'ubicaciones': this.servicio.eliminarUbicacion(id); break;
      }
      this.pagina.set(this.paginaActual()); this.cerrarModal(); this.mensaje = 'Registro eliminado correctamente.';
    } catch (e) { this.errorModal = e instanceof Error ? e.message : String(e); }
  }
  @HostListener('document:keydown.escape') escape(): void { if (this.confirmarDemo) this.confirmarDemo = false; else if (this.modal) this.cerrarModal(); }
  readonly demoCargada = this.servicio.demoCargada;
  confirmarDemo = false;
  cargarDemo(): void {
    this.error = ''; this.mensaje = '';
    try {
      const resultado = this.servicio.cargarDemo();
      this.confirmarDemo = false;
      this.mensaje = `Demo cargada: ${resultado.productos} productos y ${resultado.movimientos} movimientos.`;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.confirmarDemo = false;
    }
  }
  version = 'Desarrollo';
  async ngOnInit(): Promise<void> { if (isTauri()) { try { this.version = 'v' + await getVersion(); } catch { this.version = 'No disponible'; } this.cd.markForCheck(); } }
  async abrirDocumentacion(): Promise<void> {
    const url = 'https://github.com/CrissMzs';
    try { if (isTauri()) await openUrl(url); else window.open(url, '_blank', 'noopener,noreferrer'); }
    catch (e) { this.error = 'No se pudo abrir GitHub: ' + String(e); this.cd.markForCheck(); }
  }
}
