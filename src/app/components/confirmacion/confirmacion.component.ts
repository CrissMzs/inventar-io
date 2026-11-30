import { Component, ElementRef, Injector, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { LucideTriangleAlert, LucideX } from '@lucide/angular';
import { ConfirmacionService } from '../../services/confirmacion.service';

@Component({
  selector: 'app-confirmacion', standalone: true,
  imports: [LucideTriangleAlert, LucideX],
  templateUrl: './confirmacion.component.html', styleUrl: './confirmacion.component.css'
})
export class ConfirmacionComponent {
  readonly servicio = inject(ConfirmacionService);
  private readonly injector = inject(Injector);
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');
  constructor() {
    effect(() => {
      const d = this.dialogo()?.nativeElement;
      const solicitud = this.servicio.solicitud();
      if (!d) return;
      if (solicitud && !d.open) {
        afterNextRender(() => {
          if (d.isConnected && !d.open && this.servicio.solicitud() === solicitud) {
            d.showModal();
            d.querySelector<HTMLButtonElement>('.secondary-button')?.focus();
          }
        }, { injector: this.injector });
      } else if (!solicitud && d.open) d.close();
    });
  }
  cancelarEvento(evento: Event): void {
    evento.preventDefault();
    this.servicio.cancelar();
  }
  teclado(evento: KeyboardEvent): void {
    // Impide que Escape cierre también un modal de detalle situado debajo.
    if (evento.key === 'Escape') { evento.stopPropagation(); this.cancelarEvento(evento); }
  }
}
