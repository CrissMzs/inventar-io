import { Component, computed, effect, input, signal } from '@angular/core';

/** Gira los textos solamente mientras el indicador está montado. */
@Component({selector:'app-carga',standalone:true,template:`
  <div class="io-carga" role="status" aria-live="polite">
    <span class="io-spinner" aria-hidden="true"></span>
    <span class="io-carga-texto">{{texto()}}</span>
  </div>
`})
export class CargaComponent {
  readonly mensajes=input<readonly string[]>(['Cargando…','Preparando la información…','Organizando la pantalla…']);
  private readonly indice=signal(0);
  readonly texto=computed(()=>{const lista=this.mensajes();return lista[this.indice()%Math.max(1,lista.length)]||'Cargando…';});
  constructor(){
    effect(limpiar=>{
      const lista=this.mensajes();this.indice.set(0);
      if(lista.length<2)return;
      const timer=setInterval(()=>this.indice.update(i=>(i+1)%lista.length),950);
      limpiar(()=>clearInterval(timer));
    });
  }
}
