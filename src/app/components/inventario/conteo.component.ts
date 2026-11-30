import { CargaComponent } from '../carga/carga.component';
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, inject, output, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCheck, LucideClipboardCheck, LucideMapPin, LucideSearch, LucideX } from '@lucide/angular';
import { ProductosService, FilaConteo } from '../../services/productos.service';

@Component({
  selector:'app-conteo',standalone:true,
  imports:[CargaComponent,FormsModule,LucideCheck,LucideClipboardCheck,LucideMapPin,LucideSearch,LucideX],
  templateUrl:'./conteo.component.html',styleUrl:'./conteo.component.css'
})
export class ConteoComponent implements AfterViewInit {
  readonly servicio=inject(ProductosService);
  private readonly cd=inject(ChangeDetectorRef);
  private readonly dialogo=viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  readonly cerrado=output<void>();
  readonly mensajesGuardado=['Guardando conteo físico…','Registrando la solicitud de aprobación…','Confirmando la escritura en disco…'];
  ubicacion=''; filas:FilaConteo[]=[]; filtro=''; ocupado=false; error=''; mensaje='';
  ngAfterViewInit():void { this.dialogo().nativeElement.showModal(); }
  cerrar():void { if(this.ocupado)return; this.dialogo().nativeElement.close(); this.cerrado.emit(); }
  cancelar(e:Event):void { e.preventDefault(); this.cerrar(); }
  cambiarUbicacion():void { this.filas=[];this.filtro='';this.error='';this.mensaje=''; }
  get visibles(){const q=this.filtro.trim().toLowerCase();return this.filas.filter(f=>`${f.nombre} ${f.sku} ${f.codigoBarras}`.toLowerCase().includes(q));}
  get completadas(){return this.filas.filter(f=>f.cantidad!==null&&Number.isSafeInteger(f.cantidad)&&f.cantidad>=0&&f.cantidad<=1000000000).length;}
  get conteos(){const id=this.servicio.sesion()?.id;return [...this.servicio.conteos()].reverse().filter(c=>c.usuarioId===id);}
  iniciar():void { this.error='';this.mensaje='';try{this.filas=this.servicio.filasConteo(this.ubicacion);this.filtro='';if(!this.filas.length)this.error='No hay productos activos en esta ubicación.';}catch(e){this.error=e instanceof Error?e.message:String(e);} }
  async enviar():Promise<void> {
    if(this.ocupado||!this.filas.length||this.completadas!==this.filas.length)return;
    this.ocupado=true;this.error='';this.mensaje='';
    try{await this.servicio.enviarConteo(this.ubicacion,this.filas);this.filas=[];this.mensaje='Conteo enviado. El administrador podrá revisarlo en Aprobaciones.';}
    catch(e){this.error=e instanceof Error?e.message:String(e);}
    finally{this.ocupado=false;this.cd.markForCheck();}
  }
}
