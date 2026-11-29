import {
  Directive,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  Renderer2,
  inject
} from '@angular/core';

@Directive({
  selector: '[appContador]',
  standalone: true
})
export class ContadorDirective
  implements OnChanges, OnDestroy {

  private readonly elemento = inject(ElementRef<HTMLElement>);

  private readonly renderer = inject(Renderer2);

  @Input('appContador')
  valor = 0;

  @Input()
  duracion = 300;

  @Input()
  decimales = 0;

  @Input()
  prefijo = '';

  @Input()
  sufijo = '';

  private frame: number | null = null;

  private valorActual = 0;

  ngOnChanges(): void {

    this.animar();

  }

  private mostrar(valor: number): void {

    this.valorActual = valor;

    const texto = new Intl.NumberFormat('es-MX', {

      minimumFractionDigits: this.decimales,

      maximumFractionDigits: this.decimales

    }).format(valor);

    this.renderer.setProperty(

      this.elemento.nativeElement,

      'textContent',

      `${this.prefijo}${texto}${this.sufijo}`

    );

  }

  private animar(): void {

    if (this.frame !== null) {

      cancelAnimationFrame(this.frame);

      this.frame = null;

    }

    const inicio = this.valorActual;

    const objetivo = Number.isFinite(this.valor)
      ? this.valor
      : 0;

    const duracion = Math.max(0, this.duracion);

    const reducirMovimiento = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    this.mostrar(inicio);

    if (
      reducirMovimiento ||
      duracion === 0 ||
      inicio === objetivo
    ) {

      this.mostrar(objetivo);
      return;

    }

    let tiempoInicial: number | null = null;

    const actualizar = (tiempo: number): void => {

      tiempoInicial ??= tiempo;

      const progreso = Math.min(
        (tiempo - tiempoInicial) / duracion,
        1
      );

      // Ease out cubic: rápido al comenzar,
      // más suave al llegar al valor final.

      const suavizado = 1 - Math.pow(
        1 - progreso,
        3
      );

      const valor = inicio +
        (objetivo - inicio) * suavizado;

      this.mostrar(valor);

      if (progreso < 1) {

        this.frame = requestAnimationFrame(actualizar);

      } else {

        this.mostrar(objetivo);

        this.frame = null;

      }

    };

    this.frame = requestAnimationFrame(actualizar);

  }

  ngOnDestroy(): void {

    if (this.frame !== null) {

      cancelAnimationFrame(this.frame);

    }

  }

}