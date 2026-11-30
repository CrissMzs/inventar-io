import { ConfirmacionService } from '../../services/confirmacion.service';
import { Component, HostListener, inject, signal } from '@angular/core';
import { ConteoComponent } from './conteo.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucideBox, LucideLayers, LucideTriangleAlert, LucideBan, LucideSearch,
  LucideRefreshCw, LucideList, LucideChartColumn, LucideMapPin,
  LucideEllipsisVertical, LucideChevronLeft, LucideChevronRight, LucideX,
  LucideCheck, LucideMonitor, LucideMouse, LucideHeadphones, LucideKeyboard,
  LucideLaptop, LucidePlus, LucideMinus
} from '@lucide/angular';
import { Producto, obtenerEstado } from '../../models/producto';
import { ProductosService } from '../../services/productos.service';
import { ContadorDirective } from '../../directives/contador.directive';

type TipoAjuste = 'entrada' | 'salida' | 'ajuste';
type EstadoInventario = 'Disponible' | 'Bajo' | 'Sin stock' | 'Inactivo';

@Component({
  selector: 'app-inventario', standalone: true,
  imports: [ConteoComponent, CommonModule, FormsModule, ContadorDirective, LucideBox, LucideLayers,
    LucideTriangleAlert, LucideBan, LucideSearch, LucideRefreshCw, LucideList,
    LucideChartColumn, LucideMapPin, LucideEllipsisVertical, LucideChevronLeft,
    LucideChevronRight, LucideX, LucideCheck, LucideMonitor, LucideMouse,
    LucideHeadphones, LucideKeyboard, LucideLaptop, LucidePlus, LucideMinus],
  templateUrl: './inventario.component.html', styleUrl: './inventario.component.css'
})
export class InventarioComponent {
  private readonly servicio = inject(ProductosService);
  readonly admin=this.servicio.admin;
  readonly conteoAbierto=signal(false);
  abrirConteo():void { if(this.servicio.sesion()) this.conteoAbierto.set(true); }
  private readonly confirmacion=inject(ConfirmacionService);
  vaciar():void {
    if(!this.admin()) return;
    this.confirmacion.pedir({titulo:'Vaciar existencias',descripcion:'Todas las existencias se pondrán a cero. Se conservarán los productos y se registrarán ajustes en el historial. Esta acción afecta a todo el inventario.',aceptar:'Vaciar existencias'},async()=>{
      await this.servicio.vaciarInventario(); this.seleccionados.clear(); this.errorGeneral=''; this.mensaje='Existencias vaciadas correctamente. Los productos se conservaron.';
    });
  }
  readonly productos = this.servicio.productos;
  busqueda = '';
  categoriaSeleccionada = '';
  ubicacionSeleccionada = '';
  estadoSeleccionado = '';
  readonly estados: EstadoInventario[] = ['Disponible', 'Bajo', 'Sin stock', 'Inactivo'];
  vista: 'lista' | 'grafica' = 'lista';
  paginaActual = 1;
  productosPorPagina = 5;
  seleccionados = new Set<string>();
  modalAbierto = false;
  productoSeleccionadoId = '';
  tipoAjuste: TipoAjuste = 'entrada';
  cantidad: number | null = 1;
  error = '';
  errorGeneral = this.servicio.errorCarga;
  mensaje = '';

  get categorias(): string[] {
    return [...new Set(this.productos().map(p => p.categoria).filter(Boolean))].sort();
  }
  get ubicaciones(): string[] {
    return [...new Set(this.productos().map(p => p.ubicacion).filter(Boolean))].sort();
  }
  estadoProducto(p: Producto): EstadoInventario {
    if (!p.activo) return 'Inactivo';
    if (p.stock === 0) return 'Sin stock';
    return obtenerEstado(p);
  }
  get unidadesTotales(): number { return this.productos().reduce((s,p) => s+p.stock,0); }
  get totalProductos(): number { return this.productos().length; }
  get productosStockBajo(): number { return this.productos().filter(p => this.estadoProducto(p)==='Bajo').length; }
  get productosSinStock(): number { return this.productos().filter(p => this.estadoProducto(p)==='Sin stock').length; }
  valorProducto(p: Producto): number { return Math.round(p.precio*100)*p.stock/100; }
  get valorTotalInventario(): number { return this.productos().reduce((s,p)=>s+this.valorProducto(p),0); }
  get valorInventarioFiltrado(): number { return this.productosFiltrados.reduce((s,p)=>s+this.valorProducto(p),0); }
  private normalizar(v: string): string { return v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(); }
  get productosFiltrados(): Producto[] {
    const texto = this.normalizar(this.busqueda);
    return this.productos().filter(p => [p.nombre,p.sku,p.categoria,p.ubicacion].some(v=>this.normalizar(v).includes(texto))
      && (!this.categoriaSeleccionada || p.categoria===this.categoriaSeleccionada)
      && (!this.ubicacionSeleccionada || p.ubicacion===this.ubicacionSeleccionada)
      && (!this.estadoSeleccionado || this.estadoProducto(p)===this.estadoSeleccionado));
  }
  cambiarFiltros(): void { this.paginaActual=1; this.seleccionados.clear(); }
  limpiarFiltros(): void {
    this.busqueda=this.categoriaSeleccionada=this.ubicacionSeleccionada=this.estadoSeleccionado='';
    this.cambiarFiltros();
  }
  get filtrosActivos(): boolean { return !!(this.busqueda||this.categoriaSeleccionada||this.ubicacionSeleccionada||this.estadoSeleccionado); }
  cambiarVista(vista: 'lista'|'grafica'): void { this.vista=vista; }
  get totalPaginas(): number { return Math.max(1,Math.ceil(this.productosFiltrados.length/this.productosPorPagina)); }
  get productosPaginados(): Producto[] {
    const inicio=(this.paginaActual-1)*this.productosPorPagina;
    return this.productosFiltrados.slice(inicio,inicio+this.productosPorPagina);
  }
  get paginas(): number[] {
    const inicio=Math.max(1,Math.min(this.paginaActual-2,this.totalPaginas-4));
    const fin=Math.min(this.totalPaginas,inicio+4);
    return Array.from({length:fin-inicio+1},(_,i)=>inicio+i);
  }
  cambiarPagina(p: number): void { if(p>=1&&p<=this.totalPaginas) this.paginaActual=p; }
  get todosSeleccionados(): boolean { return this.productosPaginados.length>0&&this.productosPaginados.every(p=>this.seleccionados.has(p.id)); }
  get seleccionParcial(): boolean { return !this.todosSeleccionados&&this.productosPaginados.some(p=>this.seleccionados.has(p.id)); }
  seleccionarProducto(id:string): void { if(this.seleccionados.has(id)) this.seleccionados.delete(id); else this.seleccionados.add(id); }
  seleccionarTodos(): void {
    const seleccionar=!this.todosSeleccionados;
    this.productosPaginados.forEach(p=>{ if(seleccionar) this.seleccionados.add(p.id); else this.seleccionados.delete(p.id); });
  }
  iconoProducto(p: Producto): string {
    const n=this.normalizar(p.nombre);
    if(n.includes('teclado')) return 'keyboard';
    if(n.includes('laptop')||n.includes('portatil')) return 'laptop';
    if(n.includes('mouse')||n.includes('raton')) return 'mouse';
    if(n.includes('monitor')) return 'monitor';
    if(n.includes('audifono')||n.includes('auricular')) return 'headphones';
    return 'box';
  }
  get stockPorCategoria(): {nombre:string;unidades:number;valor:number}[] {
    const mapa=new Map<string,{nombre:string;unidades:number;valor:number}>();
    for(const p of this.productosFiltrados){
      const c=mapa.get(p.categoria)??{nombre:p.categoria,unidades:0,valor:0};
      c.unidades+=p.stock; c.valor+=this.valorProducto(p); mapa.set(p.categoria,c);
    }
    return [...mapa.values()].sort((a,b)=>b.unidades-a.unidades);
  }
  get maximoUnidadesCategoria(): number { return Math.max(1,...this.stockPorCategoria.map(c=>c.unidades)); }
  get maximoValorCategoria(): number { return Math.max(1,...this.stockPorCategoria.map(c=>c.valor)); }
  porcentajeUnidades(n:number):number { return n/this.maximoUnidadesCategoria*100; }
  porcentajeValor(n:number):number { return n/this.maximoValorCategoria*100; }
  get productosAjustables(): Producto[] { return this.productos().filter(p=>p.activo); }
  get productoSeleccionado(): Producto|undefined { return this.productos().find(p=>p.id===this.productoSeleccionadoId); }
  abrirAjuste(p?:Producto):void {
    if(!this.admin())return;
    const seleccion=this.productosAjustables.filter(p=>this.seleccionados.has(p.id));
    this.productoSeleccionadoId=p?.id??(seleccion.length===1?seleccion[0].id:'');
    this.tipoAjuste='entrada'; this.cantidad=1; this.error=''; this.modalAbierto=true;
  }
  cerrarModal():void { this.modalAbierto=false; this.error=''; }
  cambiarProducto():void { this.error=''; this.cantidad=this.tipoAjuste==='ajuste'?(this.productoSeleccionado?.stock??0):1; }
  cambiarTipo(tipo:TipoAjuste):void { this.tipoAjuste=tipo; this.cambiarProducto(); }
  get stockResultante():number|null {
    const p=this.productoSeleccionado, n=this.cantidad;
    if(!p||n===null||!Number.isSafeInteger(n)||n<0) return null;
    return this.tipoAjuste==='entrada'?p.stock+n:this.tipoAjuste==='salida'?p.stock-n:n;
  }
  get ajusteValido():boolean {
    const p=this.productoSeleccionado, n=this.cantidad, r=this.stockResultante;
    return !!(p?.activo&&n!==null&&r!==null&&Number.isSafeInteger(r)&&r>=0&&r!==p.stock&&(this.tipoAjuste==='ajuste'||n>0));
  }
  guardandoAjuste=false;
  async guardarAjuste():Promise<void> {
    if(this.guardandoAjuste) return;
    this.error='';
    const p=this.productoSeleccionado, n=this.cantidad;
    if(!p||n===null||!this.ajusteValido){this.error='Introduce un ajuste de stock válido.';return;}
    this.guardandoAjuste=true;
    try {
      await this.servicio.registrarMovimiento({productoId:p.id,tipo:this.tipoAjuste,cantidad:n,referencia:'',nota:'Movimiento realizado desde Inventario.'});
      this.seleccionados.clear(); this.paginaActual=Math.min(this.paginaActual,this.totalPaginas); this.cerrarModal();
    } catch(e) { this.error=e instanceof Error?e.message:String(e); } finally { this.guardandoAjuste=false; }
  }
  @HostListener('document:keydown.escape') cerrarConEscape():void { if(this.modalAbierto) this.cerrarModal(); }
}
