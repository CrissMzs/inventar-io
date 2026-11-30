import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideClipboardCheck, LucideClock, LucideCheck, LucideX, LucideMapPin, LucideChevronRight } from '@lucide/angular';
import { Conteo, ProductosService } from '../../services/productos.service';
import { ConfirmacionService } from '../../services/confirmacion.service';
import { ContadorDirective } from '../../directives/contador.directive';

type Filtro = 'pendiente' | 'aprobado' | 'rechazado' | 'todos';
@Component({selector:'app-aprobaciones',standalone:true,imports:[RouterLink,ContadorDirective,LucideClipboardCheck,LucideClock,LucideCheck,LucideX,LucideMapPin,LucideChevronRight],templateUrl:'./aprobaciones.component.html',styleUrl:'./aprobaciones.component.css'})
export class AprobacionesComponent {
  readonly servicio=inject(ProductosService);
  private readonly confirmacion=inject(ConfirmacionService);
  readonly filtro=signal<Filtro>('pendiente');
  readonly seleccionadoId=signal('');
  readonly mensaje=signal('');
  readonly conteos=computed(()=>this.servicio.admin()?this.servicio.conteos():[]);
  readonly pendientes=computed(()=>this.conteos().filter(c=>c.estado==='pendiente').length);
  readonly aprobados=computed(()=>this.conteos().filter(c=>c.estado==='aprobado').length);
  readonly rechazados=computed(()=>this.conteos().filter(c=>c.estado==='rechazado').length);
  readonly visibles=computed(()=>[...this.conteos()].reverse().filter(c=>this.filtro()==='todos'||c.estado===this.filtro()));
  readonly seleccionado=computed(()=>this.visibles().find(c=>c.id===this.seleccionadoId()));
  cambiarFiltro(f:Filtro):void{this.filtro.set(f);this.seleccionadoId.set('');}
  seleccionar(c:Conteo):void{this.seleccionadoId.set(c.id===this.seleccionadoId()?'':c.id);}
  diferencias(c:Conteo):number{return c.filas.filter(f=>f.cantidad!==f.stock).length;}
  diferencia(n:number):string{return n>0?'+'+n:String(n);}
  estado(c:Conteo):string{return {pendiente:'Pendiente',aprobado:'Aprobado',rechazado:'Rechazado'}[c.estado];}
  resolver(c:Conteo,aprobar:boolean):void {
    if(!this.servicio.admin()||c.estado!=='pendiente')return;
    this.confirmacion.pedir({titulo:aprobar?'Aprobar conteo físico':'Rechazar conteo físico',subtitulo:c.ubicacion,descripcion:aprobar?'Se aplicarán las diferencias del conteo de '+c.usuario+' a las existencias y se registrarán los ajustes en el historial. Si el inventario cambió, la operación será rechazada.':'Se rechazará el conteo de '+c.usuario+' sin modificar las existencias.',aceptar:aprobar?'Aprobar y ajustar':'Rechazar conteo'},async()=>{
      await this.servicio.resolverConteo(c.id,aprobar);
      this.mensaje.set(aprobar?'Conteo aprobado correctamente.':'Conteo rechazado.');
      this.seleccionadoId.set('');
    });
  }
}
