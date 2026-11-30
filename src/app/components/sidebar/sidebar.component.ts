import { ConfirmacionService } from '../../services/confirmacion.service';
import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideBox, LucideHouse, LucideLayers, LucideArrowLeftRight, LucideChartColumn, LucideSettings, LucideChevronsLeft, LucideChevronsRight, LucideUserRound, LucideChevronDown, LucideClipboardCheck, LucideSearch } from '@lucide/angular';
import { ProductosService } from '../../services/productos.service';
@Component({selector:'app-sidebar',standalone:true,imports:[RouterLink,RouterLinkActive,LucideBox,LucideHouse,LucideLayers,LucideArrowLeftRight,LucideChartColumn,LucideSettings,LucideChevronsLeft,LucideChevronsRight,LucideUserRound,LucideChevronDown,LucideClipboardCheck,LucideSearch],templateUrl:'./sidebar.component.html',styleUrl:'./sidebar.component.css'})
export class SidebarComponent {
  private readonly servicio = inject(ProductosService);
  readonly preferencias=this.servicio.preferencias;
  get enlaceLector():string{return this.servicio.sesion()?this.servicio.enlaceLectorWeb():'';}
  readonly usuario = this.servicio.usuarioActual;
  get collapsed():boolean { return this.servicio.preferencias().sidebar; }
  error = '';
  readonly pendientes=computed(()=>this.servicio.admin()?this.servicio.conteos().filter(c=>c.estado==='pendiente').length:0);
  readonly menu=computed(()=>[
    {name:'Inicio',route:'/dashboard',icon:'home'}, {name:'Productos',route:'/productos',icon:'box'},
    {name:'Inventario',route:'/inventario',icon:'layers'}, {name:'Movimientos',route:'/movimientos',icon:'movements'},
    {name:'Reportes',route:'/reportes',icon:'reports'}, ...(this.servicio.admin()?[{name:'Aprobaciones',route:'/aprobaciones',icon:'approvals'}]:[]), {name:'Configuración',route:'/configuracion',icon:'settings'}
  ]);
  async toggleSidebar():Promise<void> { try { await this.servicio.guardarPreferencias({sidebar:!this.collapsed}); } catch(e) { this.error=String(e); } }
  private readonly confirmacion=inject(ConfirmacionService);
  abrirUsuarios():void {
    if(!this.servicio.sesion())return;
    this.confirmacion.pedir({titulo:'Cerrar sesión',subtitulo:'Cambiar de usuario',descripcion:'Se cerrará tu sesión actual. Podrás seleccionar otro usuario e iniciar sesión con su contraseña.',aceptar:'Cerrar sesión'},()=>this.servicio.logout());
  }
}
