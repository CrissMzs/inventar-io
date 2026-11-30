import { CommonModule } from '@angular/common';
import { Component, HostListener, Injector, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideBox, LucideLayers, LucideTriangleAlert, LucideArrowLeftRight,
  LucideSearch, LucideBell, LucideArrowRight, LucideArrowLeft,
  LucideMonitor, LucideKeyboard, LucideMouse, LucideHeadphones,
  LucideLaptop, LucideX, LucideCheck, LucideMapPin, LucideTag
} from '@lucide/angular';
import { ProductosService } from '../../services/productos.service';
import { Producto } from '../../models/producto';
import { Movimiento, TipoMovimiento } from '../../models/movimiento';
import { ContadorDirective } from '../../directives/contador.directive';

type IconoProducto = 'monitor' | 'keyboard' | 'mouse' | 'headphones' | 'laptop' | 'box';
type Segmento = { nombre: string; unidades: number; porcentaje: number; offset: number; color: string; dash: string; duracion: string; retraso: string };

const normalizar = (texto: string): string => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const colores = ['var(--io-48-1000-fg, #303030)', 'var(--io-101-1000-fg, #656565)', 'var(--io-147-1000-fg, #939393)', 'var(--io-189-1000-fg, #bdbdbd)', 'var(--io-222-1000-fg, #dedede)'];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, ContadorDirective, LucideBox, LucideLayers,
    LucideTriangleAlert, LucideArrowLeftRight, LucideSearch, LucideBell,
    LucideArrowRight, LucideArrowLeft, LucideMonitor, LucideKeyboard, LucideMouse,
    LucideHeadphones, LucideLaptop, LucideX, LucideCheck, LucideMapPin, LucideTag],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnDestroy {
  private readonly servicio = inject(ProductosService);
  private readonly injector = inject(Injector);
  readonly alertasActivas = computed(()=>this.servicio.preferencias().alertas);
  readonly productos = this.servicio.productos;
  readonly movimientos = this.servicio.movimientos;
  readonly errorCarga = this.servicio.errorCarga;
  private readonly reloj = signal(new Date());
  private readonly temporizador = window.setInterval(() => this.reloj.set(new Date()), 60000);

  readonly totalProductos = computed(() => this.productos().length);
  readonly unidadesTotales = computed(() => this.productos().reduce((total, p) => total + p.stock, 0));
  readonly productosBajos = computed(() => this.productos()
    .filter(p => p.activo && (p.stock === 0 || p.stock <= p.stockMinimo))
    .sort((a, b) => (a.stock === 0 ? 0 : 1) - (b.stock === 0 ? 0 : 1)
      || (b.stockMinimo - b.stock) - (a.stockMinimo - a.stock)
      || a.nombre.localeCompare(b.nombre, 'es-MX')));
  readonly totalBajos = computed(() => this.productosBajos().length);
  readonly movimientosHoy = computed(() => {
    const hoy = this.reloj();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
    const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1).getTime();
    return this.movimientos().filter(m => {
      const fecha = new Date(m.fecha).getTime();
      return fecha >= inicio && fecha < fin;
    }).length;
  });
  readonly recientes = computed(() => [...this.movimientos()]
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()).slice(0, 3));

  readonly segmentos = computed<Segmento[]>(() => {
    const mapa = new Map<string, number>();
    for (const p of this.productos()) {
      if (p.stock <= 0) continue;
      const categoria = p.categoria.trim() || 'Sin categoría';
      mapa.set(categoria, (mapa.get(categoria) ?? 0) + p.stock);
    }
    const lista = [...mapa].map(([nombre, unidades]) => ({ nombre, unidades }))
      .sort((a, b) => b.unidades - a.unidades || a.nombre.localeCompare(b.nombre, 'es-MX'));
    const visibles = lista.length > 5 ? [...lista.slice(0, 4), {
      nombre: 'Otras categorías', unidades: lista.slice(4).reduce((s, c) => s + c.unidades, 0)
    }] : lista;
    const total = this.unidadesTotales();
    if (total <= 0) return [];
    let offset = 0;
    return visibles.map((c, i) => {
      const porcentaje = i === visibles.length - 1 ? Math.max(0, 100 - offset) : c.unidades / total * 100;
      const segmento: Segmento = { ...c, porcentaje, offset, color: colores[i],
        dash: `${porcentaje} ${Math.max(0, 100 - porcentaje)}`,
        duracion: `${porcentaje * 6.5}ms`, retraso: `${offset * 6.5}ms` };
      offset += porcentaje;
      return segmento;
    });
  });

  readonly mostrarTodos = signal(false);
  readonly bajosVisibles = computed(() => this.mostrarTodos() ? this.productosBajos() : this.productosBajos().slice(0, 3));
  alternarTodos(): void { this.mostrarTodos.update(v => !v); }
  irABajos(tabla: HTMLElement): void {
    this.mostrarTodos.set(true);
    tabla.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  readonly busqueda = signal('');
  readonly buscadorAbierto = signal(false);
  readonly notificacionesAbiertas = signal(false);
  readonly coincidencias = computed(() => {
    const texto = normalizar(this.busqueda());
    if (!texto) return [];
    return this.productos().filter(p => [p.nombre, p.sku, p.categoria, p.ubicacion]
      .some(v => normalizar(v).includes(texto)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX'));
  });
  abrirBuscador(): void {
    this.buscadorAbierto.set(true);
    this.notificacionesAbiertas.set(false);
  }
  cambiarBusqueda(valor: string): void { this.busqueda.set(valor); this.abrirBuscador(); }
  limpiarBusqueda(): void { this.busqueda.set(''); this.buscadorAbierto.set(false); }
  alternarNotificaciones(): void {
    this.notificacionesAbiertas.update(v => !v);
    this.buscadorAbierto.set(false);
  }
  cerrarPaneles(): void { this.buscadorAbierto.set(false); this.notificacionesAbiertas.set(false); }
  @HostListener('document:click', ['$event'])
  cerrarFuera(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('.dashboard-popover-root')) this.cerrarPaneles();
  }
  @HostListener('document:keydown.escape')
  cerrarConEscape(): void { this.cerrarPaneles(); }

  readonly detalle = signal<Producto | null>(null);
  abrirDetalle(p: Producto, dialogo: HTMLDialogElement): void {
    this.detalle.set(p);
    this.cerrarPaneles();
    afterNextRender(() => {
      if (dialogo.isConnected && !dialogo.open && this.detalle()?.id === p.id) dialogo.showModal();
    }, { injector: this.injector });
  }
  cerrarDetalle(dialogo: HTMLDialogElement): void { dialogo.close(); }
  limpiarDetalle(): void { this.detalle.set(null); }
  cerrarFondo(event: MouseEvent, dialogo: HTMLDialogElement): void {
    if (event.target === dialogo) dialogo.close();
  }

  estado(p: Producto): string {
    if (!p.activo) return 'Inactivo';
    if (p.stock === 0) return 'Sin stock';
    return p.stock <= p.stockMinimo ? 'Bajo' : 'Disponible';
  }
  nombreTipo(tipo: TipoMovimiento): string { return { entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste' }[tipo]; }
  signo(cantidad: number): string { return cantidad > 0 ? `+${cantidad}` : String(cantidad); }
  fechaMovimiento(m: Movimiento): string {
    const fecha = new Date(m.fecha), hoy = this.reloj();
    if (!Number.isFinite(fecha.getTime())) return '—';
    const hora = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(fecha);
    return fecha.toDateString() === hoy.toDateString() ? hora : `${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', ...(fecha.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' as const } : {}) }).format(fecha)}, ${hora}`;
  }
  iconoProducto(nombre: string): IconoProducto {
    const texto = normalizar(nombre);
    if (texto.includes('monitor')) return 'monitor';
    if (texto.includes('teclado')) return 'keyboard';
    if (texto.includes('mouse') || texto.includes('raton')) return 'mouse';
    if (texto.includes('audifono') || texto.includes('auricular')) return 'headphones';
    if (texto.includes('laptop') || texto.includes('portatil')) return 'laptop';
    return 'box';
  }
  ngOnDestroy(): void { window.clearInterval(this.temporizador); }
}
