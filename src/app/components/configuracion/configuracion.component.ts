import { CargaComponent } from '../carga/carga.component';
import { ConfirmacionService } from '../../services/confirmacion.service';
import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef, HostListener, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideSettings, LucideUsers, LucideBox, LucideMapPin, LucideInfo, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideCheck, LucideBell, LucideRefreshCw, LucideBan, LucideCalendar, LucideClock, LucideFileText, LucideMonitor, LucideArrowRight, LucideUserRound, LucideChevronLeft, LucideChevronRight, } from '@lucide/angular';
import { isTauri } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { openUrl } from '@tauri-apps/plugin-opener';
import { RedService } from '../../services/red.service';
import * as QRCode from 'qrcode';
import { ProductosService, InfoCopias, Preferencias } from '../../services/productos.service';
import { RolUsuario, UsuarioLocal, CategoriaLocal, UbicacionLocal } from '../../models/configuracion';
import { ContadorDirective } from '../../directives/contador.directive';
import { identificarDispositivo } from '../../models/dispositivo-conexion';

type Pestana = 'general' | 'usuarios' | 'categorias' | 'ubicaciones' | 'acerca' | 'red' | 'copias' | 'conexiones';
type Catalogo = 'usuarios' | 'categorias' | 'ubicaciones';
type Registro = UsuarioLocal | CategoriaLocal | UbicacionLocal;
type Fila = { id: string; nombre: string; detalle: string; activo: boolean; total: number; actual: boolean; registro: Registro };
const normalizar = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
@Component({
  selector: 'app-configuracion', standalone: true,
  imports: [CargaComponent, CommonModule, FormsModule, ContadorDirective, LucideSettings, LucideUsers, LucideBox, LucideMapPin, LucideInfo, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideCheck, LucideBell, LucideRefreshCw, LucideBan, LucideCalendar, LucideClock, LucideFileText, LucideMonitor, LucideArrowRight, LucideUserRound, LucideChevronLeft, LucideChevronRight],
  templateUrl: './configuracion.component.html', styleUrl: './configuracion.component.css'
})
export class ConfiguracionComponent implements OnInit, OnDestroy {
  private readonly servicio = inject(ProductosService);
  private readonly cd = inject(ChangeDetectorRef);
  readonly red = inject(RedService);
  readonly enNavegador=this.servicio.enNavegador;
  readonly pestana = signal<Pestana>('general');
  readonly admin=this.servicio.admin;
  readonly conexiones=this.servicio.conexiones;
  readonly identificarDispositivo=identificarDispositivo;
  readonly relojConexiones=signal(Date.now());
  private timerConexiones=window.setInterval(()=>this.relojConexiones.set(Date.now()),5000);
  readonly menuBase: { id: Pestana; nombre: string; descripcion: string }[] = [
    { id: 'general', nombre: 'General', descripcion: 'Ajustes principales del sistema' },
    { id: 'usuarios', nombre: 'Usuarios y roles', descripcion: 'Gestiona los usuarios del sistema' },
    { id: 'categorias', nombre: 'Categorías', descripcion: 'Organiza tus productos por categorías' },
    { id: 'ubicaciones', nombre: 'Ubicaciones', descripcion: 'Gestiona almacenes, sucursales y áreas de almacenamiento' },
    { id: 'red', nombre: 'Red', descripcion: 'Acceso desde celulares y computadoras' },
    { id:'conexiones',nombre:'Conexiones',descripcion:'Sesiones de los navegadores conectados' },
    { id: 'copias', nombre: 'Copias de seguridad', descripcion: 'Respaldos automáticos y restauración de datos' },
    { id: 'acerca', nombre: 'Acerca de', descripcion: 'Información del sistema y la aplicación' }
  ];
  readonly menu=computed(()=>this.menuBase.filter(m=>this.admin()||m.id==='acerca'||m.id==='general'));
  readonly vista = computed(() => this.menu().find(m => m.id === this.pestana())!);
  readonly usuarioActual = this.servicio.usuarioActual;
  readonly roles: RolUsuario[] = ['Administrador', 'Cajero', 'Almacén'];
  // Solo demostración; no se leen ni guardan en el servicio.
  general = { empresa:this.servicio.preferencias().empresa??'Inventar-IO', fecha:this.servicio.preferencias().fecha??'dd/MM/yyyy', hora:this.servicio.preferencias().hora??'24 horas' };
  logo=this.servicio.preferencias().logo??'';
  fecha(v:number):string{return this.servicio.fecha(v);}
  async seleccionarLogo(e:Event):Promise<void>{const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>512000){this.error='Usa PNG, JPG o WebP de hasta 500 KB.';return;}const r=new FileReader();r.onload=()=>{this.logo=String(r.result);this.cd.markForCheck();};r.onerror=()=>{this.error='No se pudo leer la imagen.';this.cd.markForCheck();};r.readAsDataURL(f);}
  async guardarGeneral():Promise<void>{const empresa=this.general.empresa.trim();if(!empresa||empresa.length>80){this.error='Introduce un nombre de hasta 80 caracteres.';return;}await this.cambiarPreferencias({empresa,logo:this.logo,fecha:this.general.fecha,hora:this.general.hora});if(!this.error)this.mensaje='Preferencias guardadas.';}
  private readonly confirmacion=inject(ConfirmacionService);
  desconectar(token:string):void {
    if(!this.admin())return;
    const usuario=this.conexiones().find(c=>c.token===token)?.usuario.nombre??'este usuario';
    this.confirmacion.pedir({titulo:'Desconectar dispositivo',descripcion:`Se cerrará la sesión de ${usuario}. Para volver a acceder deberá iniciar sesión nuevamente.`,aceptar:'Desconectar'},()=>this.servicio.desconectarDispositivo(token));
  }
  eliminarDemo():void {
    if(!this.admin())return;
    this.confirmacion.pedir({titulo:'Eliminar datos de demo',descripcion:'Se eliminarán exclusivamente los productos de demostración sin operaciones reales. Los productos y movimientos reales se conservarán.',aceptar:'Eliminar demo'},async()=>{
      const n=await this.servicio.eliminarDemo();this.mensaje=`${n} productos demo eliminados. Se conservaron los que tienen movimientos reales.`;this.error='';
    });
  }

  readonly preferencias = this.servicio.preferencias;
  readonly copias = signal<InfoCopias | null>(null);
  readonly copiasCargando = signal(0);
  readonly mensajesCopias=['Cargando copias de seguridad…','Consultando los respaldos en disco…','Preparando el historial de copias…'];
  readonly guardando = signal(false);
  readonly restaurarId = signal<string | null>(null);
  readonly qr = computed(() => {
    const c=this.red.conexion(); if(!c) return null;
    const m=QRCode.create(c.url,{errorCorrectionLevel:'M'}).modules;
    let d=''; for(let y=0;y<m.size;y++) for(let x=0;x<m.size;x++) if(m.get(y,x)) d+=`M${x+4} ${y+4}h1v1h-1z`;
    return { d, size:m.size+8 };
  });
  private timer = window.setInterval(()=>{if(this.pestana()==='copias'&&!this.guardando()) void this.actualizarCopias();},30000);
  ngOnDestroy():void { window.clearInterval(this.timer);window.clearInterval(this.timerConexiones); }
  async cambiarPreferencias(cambio:Partial<Preferencias>):Promise<void> {
    if(this.guardando()) return; this.guardando.set(true); this.error='';
    try { await this.servicio.guardarPreferencias(cambio); } catch(e) { this.error=String(e); } finally { this.guardando.set(false); }
  }
  async actualizarCopias():Promise<void> { this.copiasCargando.update(n=>n+1); try { this.copias.set(await this.servicio.infoCopias()); } catch(e) { this.error=String(e); } finally { this.copiasCargando.update(n=>n-1); } }
  async crearCopia():Promise<void> {
    if(this.guardando()) return; this.guardando.set(true); this.error=''; this.mensaje='';
    try { this.copias.set(await this.servicio.crearCopia()); this.mensaje='Copia guardada.'; } catch(e) { this.error=String(e); } finally { this.guardando.set(false); }
  }
  async restaurar():Promise<void> {
    const id=this.restaurarId(); if(!id||this.guardando()) return; this.guardando.set(true); this.error=''; this.mensaje='';
    try { await this.servicio.restaurarCopia(id); this.restaurarId.set(null); await this.actualizarCopias(); this.mensaje='Copia restaurada. El inventario se actualizó con los datos seleccionados.'; } catch(e) { this.error=String(e); } finally { this.guardando.set(false); }
  }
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
  cambiarPestana(id: Pestana): void { if (this.pestana() === id || !this.menu().some(m=>m.id===id)) return; this.pestana.set(id); if (id === 'red') void this.red.refrescar(); this.busqueda.set(''); this.pagina.set(1); this.error = this.servicio.errorCarga; this.mensaje = ''; if(id === 'copias') void this.actualizarCopias(); }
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
  formulario = { clave:'', nombre: '', rol: 'Cajero' as RolUsuario, descripcion: '', activo: true };
  eliminarFila: Fila | null = null;
  errorModal = '';
  get modalSingular(): string { return this.modalCatalogo === 'usuarios' ? 'usuario' : this.modalCatalogo === 'categorias' ? 'categoría' : 'ubicación'; }
  get modalTitulo(): string { return this.editandoId ? `Editar ${this.modalSingular}` : this.modalCatalogo === 'usuarios' ? 'Nuevo usuario' : `Nueva ${this.modalSingular}`; }
  abrirFormulario(fila?: Fila): void {
    this.modalCatalogo = this.catalogo; this.editandoId = fila?.id;
    this.formulario = { clave:'', nombre: fila?.nombre ?? '', rol: this.catalogo === 'usuarios' && fila ? (fila.registro as UsuarioLocal).rol : 'Cajero', descripcion: this.catalogo === 'ubicaciones' ? fila?.detalle ?? '' : '', activo: fila?.activo ?? true };
    this.errorModal = ''; this.modal = 'editar'; this.mensaje = '';
  }
  cerrarModal(): void { this.modal = null; this.errorModal = ''; this.eliminarFila = null; }
  async guardar(): Promise<void> {
    if(this.guardando()) return;
    this.guardando.set(true); this.errorModal = '';
    try {
      const f = this.formulario;
      switch (this.modalCatalogo) {
        case 'usuarios': await this.servicio.guardarUsuario({ nombre: f.nombre, rol: f.rol, activo: f.activo }, this.editandoId, f.clave); break;
        case 'categorias': await this.servicio.guardarCategoria(f.nombre, this.editandoId); break;
        case 'ubicaciones': await this.servicio.guardarUbicacion({ nombre: f.nombre, descripcion: f.descripcion, activo: f.activo }, this.editandoId); break;
      }
      this.mensaje = this.editandoId ? 'Cambios guardados correctamente.' : 'Registro creado correctamente.';
      this.pagina.set(this.paginaActual()); this.cerrarModal();
    } catch (e) { this.errorModal = e instanceof Error ? e.message : String(e); } finally { this.guardando.set(false); }
  }
  pedirEliminar(f: Fila): void { this.modalCatalogo = this.catalogo; this.eliminarFila = f; this.errorModal = ''; this.modal = 'eliminar'; this.mensaje = ''; }
  async confirmarEliminar(): Promise<void> {
    if (!this.eliminarFila || this.guardando()) return;
    this.guardando.set(true);
    try {
      const id = this.eliminarFila.id;
      switch (this.modalCatalogo) {
        case 'usuarios': await this.servicio.eliminarUsuario(id); break;
        case 'categorias': await this.servicio.eliminarCategoria(id); break;
        case 'ubicaciones': await this.servicio.eliminarUbicacion(id); break;
      }
      this.pagina.set(this.paginaActual()); this.cerrarModal(); this.mensaje = 'Registro eliminado correctamente.';
    } catch (e) { this.errorModal = e instanceof Error ? e.message : String(e); } finally { this.guardando.set(false); }
  }
  @HostListener('document:keydown.escape') escape(): void { if (this.confirmarDemo) this.confirmarDemo = false; else if (this.modal) this.cerrarModal(); }
  readonly demoCargada = this.servicio.demoCargada;
  confirmarDemo = false;
  async cargarDemo(): Promise<void> {
    if(this.guardando()) return; this.guardando.set(true);
    this.error = ''; this.mensaje = '';
    try {
      const resultado = await this.servicio.cargarDemo();
      this.confirmarDemo = false;
      this.mensaje = `Demo cargada: ${resultado.productos} productos y ${resultado.movimientos} movimientos.`;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.confirmarDemo = false;
    } finally { this.guardando.set(false); }
  }
  version = 'Desarrollo';
  async ngOnInit(): Promise<void> { if (isTauri()) { try { this.version = 'v' + await getVersion(); } catch { this.version = 'No disponible'; } this.cd.markForCheck(); } else if(this.enNavegador){this.version='Versión web';} }
  async abrirDocumentacion(): Promise<void> {
    const url = 'https://github.com/CrissMzs';
    try { if (isTauri()) await openUrl(url); else window.open(url, '_blank', 'noopener,noreferrer'); }
    catch (e) { this.error = 'No se pudo abrir GitHub: ' + String(e); this.cd.markForCheck(); }
  }
}
