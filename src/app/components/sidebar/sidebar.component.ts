import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideBox, LucideHouse, LucideLayers, LucideArrowLeftRight, LucideChartColumn, LucideSettings, LucideChevronsLeft, LucideChevronsRight, LucideUserRound, LucideChevronDown, LucideCheck, LucideX, LucideUsers } from '@lucide/angular';
import { ProductosService } from '../../services/productos.service';
@Component({selector:'app-sidebar',standalone:true,imports:[RouterLink,RouterLinkActive,LucideBox,LucideHouse,LucideLayers,LucideArrowLeftRight,LucideChartColumn,LucideSettings,LucideChevronsLeft,LucideChevronsRight,LucideUserRound,LucideChevronDown,LucideCheck,LucideX,LucideUsers],templateUrl:'./sidebar.component.html',styleUrl:'./sidebar.component.css'})
export class SidebarComponent {
  private readonly servicio = inject(ProductosService);
  readonly usuario = this.servicio.usuarioActual;
  readonly usuariosActivos = computed(() => this.servicio.usuarios().filter(u => u.activo));
  readonly selectorAbierto = signal(false);
  get collapsed():boolean { return this.servicio.preferencias().sidebar; }
  error = '';
  menu = [
    {name:'Inicio',route:'/dashboard',icon:'home'}, {name:'Productos',route:'/productos',icon:'box'},
    {name:'Inventario',route:'/inventario',icon:'layers'}, {name:'Movimientos',route:'/movimientos',icon:'movements'},
    {name:'Reportes',route:'/reportes',icon:'reports'}, {name:'Configuración',route:'/configuracion',icon:'settings'}
  ];
  async toggleSidebar():Promise<void> { try { await this.servicio.guardarPreferencias({sidebar:!this.collapsed}); } catch(e) { this.error=String(e); } }
  abrirUsuarios(): void { this.error=''; this.selectorAbierto.set(true); }
  cerrarUsuarios(): void { this.selectorAbierto.set(false); this.error=''; }
  async cambiarUsuario(id:string):Promise<void> { try { await this.servicio.cambiarUsuario(id); this.cerrarUsuarios(); } catch(e) { this.error=e instanceof Error?e.message:String(e); } }
  @HostListener('document:keydown.escape') escape():void { if(this.selectorAbierto()) this.cerrarUsuarios(); }
}
