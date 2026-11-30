import { Injectable, signal } from '@angular/core';

export interface SolicitudConfirmacion {
  titulo: string;
  descripcion: string;
  aceptar: string;
  subtitulo?: string;
}

/** No ejecuta nada al abrir o cancelar. Una sola operación por confirmación. */
@Injectable({ providedIn: 'root' })
export class ConfirmacionService {
  readonly solicitud = signal<SolicitudConfirmacion | null>(null);
  readonly ocupada = signal(false);
  readonly error = signal('');
  private accion: (() => Promise<unknown>) | null = null;

  pedir(solicitud: SolicitudConfirmacion, accion: () => Promise<unknown>): void {
    if (this.solicitud() || this.ocupada()) return;
    this.accion = accion;
    this.error.set('');
    this.solicitud.set(solicitud);
  }

  cancelar(): void {
    if (this.ocupada()) return;
    this.accion = null;
    this.solicitud.set(null);
    this.error.set('');
  }

  async confirmar(): Promise<void> {
    const accion = this.accion;
    if (!this.solicitud() || !accion || this.ocupada()) return;
    this.accion = null;
    this.ocupada.set(true);
    try {
      await accion();
      this.solicitud.set(null);
    } catch (e) {
      // No reintentar automáticamente: la acción podría haber llegado al disco.
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.ocupada.set(false);
    }
  }
}
