import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { LucideBox, LucideUserRound, LucideChevronDown, LucideSearch, LucideCheck, LucideLock } from '@lucide/angular';
import { CargaComponent } from './components/carga/carga.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { ConfirmacionComponent } from './components/confirmacion/confirmacion.component';
import { ProductosService } from './services/productos.service';

@Component({selector:'app-root',standalone:true,imports:[RouterOutlet,SidebarComponent,CargaComponent,ConfirmacionComponent,FormsModule,LucideBox,LucideUserRound,LucideChevronDown,LucideSearch,LucideCheck,LucideLock],templateUrl:'./app.component.html',styleUrl:'./app.component.css'})
export class AppComponent {
  readonly servicio=inject(ProductosService);
  private readonly router=inject(Router);
  readonly contenidoActivo=signal(false);
  readonly errorNavegacion=signal('');
  readonly destinoCarga=signal('/dashboard');
  readonly mensajesCarga=computed(()=>{
    const destino=this.destinoCarga().split('?')[0];
    const mensajes=['Cargando pantalla…'];
    // No exponer nombres del inventario antes de identificar al usuario.
    if(this.servicio.sesion()&&['/dashboard','/productos','/inventario','/reportes','/movimientos'].includes(destino)){
      const productos=this.servicio.productos();
      if(productos.length)mensajes.push('Cargando '+productos[0].nombre+'…');
      if(destino==='/dashboard'||destino==='/reportes')mensajes.push('Ajustando reportes en tiempo real…');
      mensajes.push('Organizando las existencias…');
      for(const p of productos.slice(1,8))mensajes.push('Cargando '+p.nombre+'…');
    }else mensajes.push(destino==='/aprobaciones'?'Revisando solicitudes pendientes…':'Preparando la interfaz…');
    return mensajes;
  });
  readonly filtro=signal('');
  readonly desplegado=signal(false);
  readonly id=signal('');
  clave=''; error=''; ocupado=false;
  claveRed=''; readonly mensajesRed=['Conectando con Inventar-IO…','Verificando la red local…','Preparando el inicio de sesión…'];
  async conectarRed():Promise<void>{const clave=this.claveRed;this.claveRed='';this.error='';await this.servicio.conectarWeb(clave);}
  cambiarRed():void{this.id.set('');this.clave='';this.error='';this.servicio.cambiarClaveWeb();}
  private readonly combo=viewChild<ElementRef<HTMLElement>>('combo');
  private readonly buscador=viewChild<ElementRef<HTMLInputElement>>('buscador');
  private readonly botonCombo=viewChild<ElementRef<HTMLButtonElement>>('botonCombo');
  private readonly campoClave=viewChild<ElementRef<HTMLInputElement>>('campoClave');
  readonly disponibles=computed(()=>this.servicio.usuarios().filter(u=>u.activo&&u.claveConfigurada));
  readonly seleccionado=computed(()=>this.disponibles().find(u=>u.id===this.id()));
  readonly usuarios=computed(()=>{const q=this.normalizar(this.filtro());return this.disponibles().filter(u=>this.normalizar(u.nombre+' '+u.rol).includes(q));});
  constructor(){
    // Cache del tema para el próximo arranque; nunca guarda datos de inventario.
    effect(()=>{if(this.servicio.listo()){try{localStorage.setItem('inventar-io.tema-visual',this.servicio.preferencias().tema);}catch{}}});
    this.router.events.pipe(takeUntilDestroyed()).subscribe(evento=>{
      if(evento instanceof NavigationStart){this.errorNavegacion.set('');this.destinoCarga.set(evento.url);}
      if(evento instanceof NavigationError)this.errorNavegacion.set('No fue posible abrir esta pantalla.');
    });
    // La interfaz real continúa montada; al bloquear, se muestra siempre el Dashboard.
    effect(()=>{if(!this.servicio.sesion()&&this.router.url!=='/dashboard')void this.router.navigateByUrl('/dashboard',{replaceUrl:true});});
    effect(()=>{if(this.desplegado())this.buscador()?.nativeElement.focus();});
  }
  reintentarNavegacion():void{this.errorNavegacion.set('');void this.router.navigateByUrl('/dashboard').catch(()=>this.errorNavegacion.set('No fue posible abrir el Dashboard.'));}
  private normalizar(v:string):string{return v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
  alternarUsuarios():void{if(this.ocupado)return;if(this.desplegado())this.cerrarUsuarios(true);else{this.filtro.set('');this.desplegado.set(true);}}
  cerrarUsuarios(enfocar=false):void{this.desplegado.set(false);this.filtro.set('');if(enfocar)this.botonCombo()?.nativeElement.focus();}
  elegirUsuario(id:string):void{this.id.set(id);this.error='';this.clave='';this.cerrarUsuarios();this.campoClave()?.nativeElement.focus();}
  @HostListener('document:click',['$event']) fuera(e:MouseEvent):void{if(this.desplegado()&&!this.combo()?.nativeElement.contains(e.target as Node))this.cerrarUsuarios();}
  tecladoCombo(e:KeyboardEvent):void{
    if(e.key==='Escape'&&this.desplegado()){e.preventDefault();e.stopPropagation();this.cerrarUsuarios(true);return;}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    e.preventDefault();if(!this.desplegado()){this.alternarUsuarios();return;}
    const opciones=Array.from(this.combo()?.nativeElement.querySelectorAll<HTMLButtonElement>('.user-option')??[]);
    if(!opciones.length)return;
    const i=opciones.indexOf(document.activeElement as HTMLButtonElement);
    if(e.key==='ArrowUp'&&i<=0){this.buscador()?.nativeElement.focus();return;}
    opciones[Math.min(opciones.length-1,Math.max(0,i+(e.key==='ArrowDown'?1:-1)))].focus();
  }
  async entrar():Promise<void>{
    if(this.ocupado||!this.seleccionado()||!this.clave)return;
    this.cerrarUsuarios();this.ocupado=true;this.error='';
    try{await this.servicio.login(this.id(),this.clave);this.id.set('');}
    catch(e){this.error=e instanceof Error?e.message:String(e);}
    finally{this.clave='';this.ocupado=false;if(this.error)this.campoClave()?.nativeElement.focus();}
  }
}
