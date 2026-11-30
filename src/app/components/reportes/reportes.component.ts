import { CommonModule } from '@angular/common';
import { Component, HostListener, inject, signal, computed, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideChartColumn, LucideArrowLeftRight, LucideBox, LucideTriangleAlert,
  LucideTrendingUp, LucideCalendar, LucideChevronDown, LucideDownload,
  LucideLayers, LucideDollarSign, LucideArrowRight, LucideArrowLeft,
  LucideBan, LucideMapPin, LucideUserRound, LucideEllipsisVertical,
  LucideChevronLeft, LucideChevronRight, LucideX, LucideCheck, LucideFileText,
  LucideMonitor, LucideKeyboard, LucideMouse, LucideHeadphones, LucideLaptop
} from '@lucide/angular';
import { isTauri } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';
import { ProductosService } from '../../services/productos.service';
import { Producto } from '../../models/producto';
import { Movimiento, TipoMovimiento } from '../../models/movimiento';
import { ContadorDirective } from '../../directives/contador.directive';

type Pestana = 'resumen' | 'movimientos' | 'valorizacion' | 'bajo-stock' | 'mas-movidos';
type Icono = 'chart' | 'movements' | 'box' | 'warning' | 'trend' | 'layers' | 'money' | 'entry' | 'exit' | 'ban' | 'monitor' | 'keyboard' | 'mouse' | 'headphones' | 'laptop';
type Indicador = { icono: Icono; nombre: string; valor: number; prefijo?: string; sufijo?: string; decimales?: number };
type Rango = { desde: string; hasta: string };
type FilaCSV = (string | number)[];

// Fechas de calendario local: no se utiliza toISOString para los filtros.
function fechaLocal(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}
function diaLocal(texto: string): Date {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a, m - 1, d);
}
function sumarDias(fecha: Date, dias: number): Date {
  const copia = new Date(fecha); copia.setDate(copia.getDate() + dias); return copia;
}
function ordinal(fecha: Date): number {
  return Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / 86400000;
}
function rangoMes(): Rango {
  const hoy = new Date();
  return { desde: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: fechaLocal(hoy) };
}

@Component({
  selector: 'app-reportes', standalone: true,
  imports: [CommonModule, FormsModule, ContadorDirective, LucideChartColumn,
    LucideArrowLeftRight, LucideBox, LucideTriangleAlert, LucideTrendingUp,
    LucideCalendar, LucideChevronDown, LucideDownload, LucideLayers,
    LucideDollarSign, LucideArrowRight, LucideArrowLeft, LucideBan, LucideMapPin,
    LucideUserRound, LucideEllipsisVertical, LucideChevronLeft, LucideChevronRight,
    LucideX, LucideCheck, LucideFileText, LucideMonitor, LucideKeyboard, LucideMouse, LucideHeadphones, LucideLaptop],
  templateUrl: './reportes.component.html', styleUrl: './reportes.component.css'
})
export class ReportesComponent {
  private readonly servicio = inject(ProductosService);
  private readonly cd = inject(ChangeDetectorRef);
  readonly productos = this.servicio.productos;
  readonly movimientos = this.servicio.movimientos;
  readonly errorCarga = this.servicio.errorCarga;
  readonly pestana = signal<Pestana>('resumen');
  readonly pestanas: { id: Pestana; icono: Icono; linea1: string; linea2: string; titulo: string; descripcion: string }[] = [
    { id: 'resumen', icono: 'chart', linea1: 'Resumen', linea2: 'del inventario', titulo: 'Resumen del inventario', descripcion: '' },
    { id: 'movimientos', icono: 'movements', linea1: 'Movimientos', linea2: '(entradas y salidas)', titulo: 'Reporte de movimientos', descripcion: 'Detalle de entradas, salidas y ajustes del periodo' },
    { id: 'valorizacion', icono: 'box', linea1: 'Valorización', linea2: 'del inventario', titulo: 'Valorización del inventario', descripcion: 'Valor actual del inventario por categoría y producto' },
    { id: 'bajo-stock', icono: 'warning', linea1: 'Productos con', linea2: 'bajo stock', titulo: 'Productos con bajo stock', descripcion: 'Productos activos en o por debajo del stock mínimo' },
    { id: 'mas-movidos', icono: 'trend', linea1: 'Productos más', linea2: 'movidos', titulo: 'Productos más movidos', descripcion: 'Productos con mayor número de entradas y salidas del periodo' }
  ];
  readonly vista = computed(() => this.pestanas.find(p => p.id === this.pestana())!);
  cambiarPestana(id: Pestana): void {
    if (id === this.pestana()) return;
    this.pestana.set(id); this.pagina.set(1); this.mensaje = ''; this.error = '';
  }

  // Selector de periodo compartido. Ambos extremos son inclusivos.
  readonly rango = signal<Rango>(rangoMes());
  readonly hoy = fechaLocal(new Date());
  fechasAbiertas = false;
  desdeBorrador = this.rango().desde;
  hastaBorrador = this.rango().hasta;
  errorFecha = '';
  get etiquetaRango(): string {
    return `${this.fechaCorta(diaLocal(this.rango().desde), true)} – ${this.fechaCorta(diaLocal(this.rango().hasta), true)}`;
  }
  abrirFechas(): void {
    this.fechasAbiertas = !this.fechasAbiertas;
    this.desdeBorrador = this.rango().desde; this.hastaBorrador = this.rango().hasta; this.errorFecha = '';
  }
  preseleccionar(periodo: 'mes' | '7' | '30' | 'anio'): void {
    const ahora = new Date(); this.hastaBorrador = fechaLocal(ahora);
    this.desdeBorrador = periodo === 'mes' ? rangoMes().desde : periodo === 'anio'
      ? fechaLocal(new Date(ahora.getFullYear(), 0, 1)) : fechaLocal(sumarDias(ahora, 1 - Number(periodo)));
    this.aplicarFechas();
  }
  aplicarFechas(): void {
    const a = this.desdeBorrador, b = this.hastaBorrador;
    const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && fechaLocal(diaLocal(s)) === s;
    if (!valid(a) || !valid(b) || a > b || b > fechaLocal(new Date())) {
      this.errorFecha = 'Selecciona un periodo válido, sin fechas futuras.'; return;
    }
    this.rango.set({ desde: a, hasta: b });
    if (this.filtroUsuario() && !this.usuarios().includes(this.filtroUsuario())) this.filtroUsuario.set('');
    this.pagina.set(1); this.fechasAbiertas = false; this.errorFecha = '';
  }
  readonly movimientosPeriodo = computed(() => {
    const { desde, hasta } = this.rango();
    const inicio = diaLocal(desde).getTime(), fin = sumarDias(diaLocal(hasta), 1).getTime();
    return this.movimientos().filter(m => { const t = new Date(m.fecha).getTime(); return t >= inicio && t < fin; })
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  });
  readonly unidades = computed(() => this.productos().reduce((s, p) => s + p.stock, 0));
  valorProducto(p: Producto): number { return Math.round(p.precio * 100) * p.stock / 100; }
  readonly valorTotal = computed(() => this.productos().reduce((s, p) => s + Math.round(p.precio * 100) * p.stock, 0) / 100);
  readonly bajos = computed(() => this.productos().filter(p => p.activo && (p.stock === 0 || p.stock <= p.stockMinimo)));
  readonly agotados = computed(() => this.bajos().filter(p => p.stock === 0).length);
  readonly bajoConStock = computed(() => this.bajos().filter(p => p.stock > 0).length);
  readonly categorias = computed(() => [...new Set(this.productos().map(p => p.categoria).filter(Boolean))].sort());
  readonly ubicaciones = computed(() => [...new Set(this.productos().map(p => p.ubicacion).filter(Boolean))].sort());

  // Reporte de movimientos: filtros y estadísticas del periodo filtrado.
  readonly filtroProducto = signal('');
  readonly filtroTipo = signal('');
  readonly filtroUsuario = signal('');
  readonly productosHistoricos = computed(() => {
    const mapa = new Map<string, { id: string; nombre: string; sku: string }>();
    for (const m of this.movimientos()) if (!mapa.has(m.productoId)) mapa.set(m.productoId, { id: m.productoId, nombre: m.productoNombre, sku: m.sku });
    for (const p of this.productos()) mapa.set(p.id, { id: p.id, nombre: p.nombre, sku: p.sku });
    return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  });
  readonly usuarios = computed(() => [...new Set(this.movimientosPeriodo().map(m => m.usuario).filter(Boolean))].sort());
  readonly movimientosFiltrados = computed(() => this.movimientosPeriodo().filter(m =>
    (!this.filtroProducto() || m.productoId === this.filtroProducto()) &&
    (!this.filtroTipo() || m.tipo === this.filtroTipo()) &&
    (!this.filtroUsuario() || m.usuario === this.filtroUsuario())));
  cambiarFiltro(filtro: 'producto' | 'tipo' | 'usuario' | 'categoria' | 'ubicacion', valor: string): void {
    const campos = { producto: this.filtroProducto, tipo: this.filtroTipo, usuario: this.filtroUsuario, categoria: this.filtroCategoria, ubicacion: this.filtroUbicacion };
    campos[filtro].set(valor); this.pagina.set(1); this.seleccion.set(new Set());
  }
  nombreTipo(tipo: TipoMovimiento): string { return { entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste' }[tipo]; }
  iconoProducto(nombre: string): Icono {
    const texto = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (texto.includes('monitor')) return 'monitor';
    if (texto.includes('teclado')) return 'keyboard';
    if (texto.includes('mouse') || texto.includes('raton')) return 'mouse';
    if (texto.includes('audifono') || texto.includes('auricular')) return 'headphones';
    if (texto.includes('laptop') || texto.includes('portatil')) return 'laptop';
    return 'box';
  }
  signo(n: number): string { return n > 0 ? `+${n}` : String(n); }

  // Valorización: fotografía actual, no saldo reconstruido al final del periodo.
  readonly colores = ['var(--io-39-1000-fg, #272727)', 'var(--io-87-1000-fg, #575757)', 'var(--io-129-1000-fg, #818181)', 'var(--io-171-1000-fg, #ababab)', 'var(--io-208-1000-fg, #d0d0d0)', 'var(--io-228-1000-fg, #e4e4e4)'];
  readonly valorPorCategoria = computed(() => {
    const mapa = new Map<string, number>();
    for (const p of this.productos()) {
      const nombre = p.categoria || 'Sin categoría';
      mapa.set(nombre, (mapa.get(nombre) ?? 0) + Math.round(p.precio * 100) * p.stock);
    }
    const lista = [...mapa].map(([nombre, centavos]) => ({ nombre, valor: centavos / 100 })).sort((a, b) => b.valor - a.valor);
    // Mostrar hasta cinco categorías y agrupar el resto para que la leyenda sea legible.
    const visibles = lista.length > 6 ? [...lista.slice(0, 5), { nombre: 'Otras categorías', valor: lista.slice(5).reduce((s, c) => s + c.valor, 0) }] : lista;
    const total = this.valorTotal(); let offset = 0;
    return visibles.map((c, i) => {
      const porcentaje = total > 0 ? c.valor / total * 100 : 0;
      const segmento = { ...c, porcentaje, offset, color: this.colores[i], dash: `${porcentaje} ${Math.max(0, 100 - porcentaje)}`, delay: `${offset * 6.5}ms`, duration: `${porcentaje * 6.5}ms` };
      offset += porcentaje; return segmento;
    });
  });
  readonly topValor = computed(() => [...this.productos()].sort((a, b) => this.valorProducto(b) - this.valorProducto(a) || a.nombre.localeCompare(b.nombre)).slice(0, 5));

  // Bajo stock: filtros independientes y selección opcional para exportar.
  readonly filtroCategoria = signal('');
  readonly filtroUbicacion = signal('');
  readonly bajosFiltrados = computed(() => this.bajos().filter(p =>
    (!this.filtroCategoria() || p.categoria === this.filtroCategoria()) &&
    (!this.filtroUbicacion() || p.ubicacion === this.filtroUbicacion())));
  estadoBajo(p: Producto): string { return p.stock === 0 ? 'Sin stock' : 'Bajo'; }
  readonly seleccion = signal<Set<string>>(new Set());
  readonly todosSeleccionados = computed(() => this.bajosPagina().length > 0 && this.bajosPagina().every(p => this.seleccion().has(p.id)));
  readonly seleccionParcial = computed(() => !this.todosSeleccionados() && this.bajosPagina().some(p => this.seleccion().has(p.id)));
  limpiarSeleccion(): void { this.seleccion.set(new Set()); }
  seleccionar(id: string): void { this.seleccion.update(actual => { const s = new Set(actual); if (s.has(id)) s.delete(id); else s.add(id); return s; }); }
  seleccionarTodos(): void {
    const marcar = !this.todosSeleccionados();
    this.seleccion.update(actual => { const s = new Set(actual); for (const p of this.bajosPagina()) { if (marcar) s.add(p.id); else s.delete(p.id); } return s; });
  }

  // Ranking por número de operaciones, no por número de unidades.
  // Los ajustes quedan excluidos de esta pestaña, tal como indica la referencia.
  readonly ranking = computed(() => {
    const mapa = new Map<string, { id: string; nombre: string; sku: string; entradas: number; salidas: number; total: number }>();
    for (const m of this.movimientosPeriodo()) {
      if (m.tipo === 'ajuste') continue;
      const item = mapa.get(m.productoId) ?? { id: m.productoId, nombre: m.productoNombre, sku: m.sku, entradas: 0, salidas: 0, total: 0 };
      if (m.tipo === 'entrada') item.entradas++; else item.salidas++;
      item.total++; mapa.set(m.productoId, item);
    }
    return [...mapa.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
  });
  readonly topMovidos = computed(() => this.ranking().slice(0, 5));
  readonly totalEntradasSalidas = computed(() => this.ranking().reduce((s, r) => s + r.total, 0));
  readonly porcentajeTop = computed(() => this.totalEntradasSalidas() ? this.topMovidos().reduce((s, r) => s + r.total, 0) / this.totalEntradasSalidas() * 100 : 0);
  readonly maxRanking = computed(() => Math.max(1, ...this.topMovidos().map(r => r.total)));

  // Gráfica de líneas. Para periodos largos agrupa días en hasta 30 intervalos.
  readonly serie = computed(() => {
    const inicio = diaLocal(this.rango().desde), fin = diaLocal(this.rango().hasta);
    const dias = ordinal(fin) - ordinal(inicio) + 1;
    const paso = Math.max(1, Math.ceil(dias / 30));
    const puntos = Array.from({ length: Math.ceil(dias / paso) }, (_, i) => {
      const a = sumarDias(inicio, i * paso), b = sumarDias(inicio, Math.min(dias - 1, (i + 1) * paso - 1));
      return { fecha: fechaLocal(a), hasta: fechaLocal(b), etiqueta: this.fechaCorta(a), entradas: 0, salidas: 0 };
    });
    for (const m of this.movimientosPeriodo()) {
      if (m.tipo === 'ajuste') continue;
      const indice = Math.floor((ordinal(new Date(m.fecha)) - ordinal(inicio)) / paso);
      const punto = puntos[indice]; if (!punto) continue;
      if (m.tipo === 'entrada') punto.entradas++; else punto.salidas++;
    }
    return { puntos, paso };
  });
  readonly grafica = computed(() => {
    const { puntos, paso } = this.serie();
    const max = Math.max(0, ...puntos.flatMap(p => [p.entradas, p.salidas]));
    const salto = Math.max(1, Math.ceil(max / 5)); const techo = salto * 5;
    const x0 = 46, x1 = 696, y0 = 20, y1 = 215;
    const pos = puntos.map((p, i) => ({ ...p,
      x: puntos.length === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (puntos.length - 1),
      ye: y1 - p.entradas / techo * (y1 - y0), ys: y1 - p.salidas / techo * (y1 - y0) }));
    const ticks = Array.from({ length: 6 }, (_, i) => ({ valor: techo - salto * i, y: y0 + (y1 - y0) * i / 5 }));
    const intervalo = Math.max(1, Math.ceil((pos.length - 1) / 6));
    const etiquetas = pos.filter((_, i) => i === 0 || i === pos.length - 1 || (i % intervalo === 0 && pos.length - 1 - i >= intervalo / 2));
    const linea = (k: 'ye' | 'ys') => pos.map(p => `${p.x},${p[k]}`).join(' ');
    const area = (k: 'ye' | 'ys') => pos.length > 1 ? `${pos[0].x},${y1} ${linea(k)} ${pos[pos.length - 1].x},${y1}` : '';
    return { puntos: pos, ticks, etiquetas, entradas: linea('ye'), salidas: linea('ys'), areaEntradas: area('ye'), areaSalidas: area('ys'), paso };
  });

  // Indicadores de cada pestaña. El track incluye la pestaña para reiniciar la animación.
  readonly indicadores = computed<Indicador[]>(() => {
    const item = (icono: Icono, nombre: string, valor: number, extra: Partial<Indicador> = {}): Indicador => ({ icono, nombre, valor, ...extra });
    switch (this.pestana()) {
      case 'resumen': return [item('box', 'Productos', this.productos().length), item('layers', 'Unidades totales', this.unidades()), item('money', 'Valor del inventario', this.valorTotal(), { prefijo: '$', decimales: 2 }), item('warning', 'Productos con bajo stock', this.bajos().length)];
      case 'movimientos': { const m = this.movimientosFiltrados(); return [item('entry', 'Entradas', m.filter(x => x.tipo === 'entrada').length), item('exit', 'Salidas', m.filter(x => x.tipo === 'salida').length), item('movements', 'Ajustes', m.filter(x => x.tipo === 'ajuste').length), item('layers', 'Movimientos totales', m.length)]; }
      case 'valorizacion': return [item('layers', 'Unidades totales', this.unidades()), item('money', 'Valor total del inventario', this.valorTotal(), { prefijo: '$', decimales: 2 }), item('box', 'Productos', this.productos().length), item('layers', 'Categorías', this.categorias().length)];
      case 'bajo-stock': return [item('warning', 'Productos con bajo stock', this.bajos().length), item('box', 'En o bajo el mínimo (con stock)', this.bajoConStock()), item('ban', 'Sin stock', this.agotados())];
      case 'mas-movidos': return [item('movements', 'Movimientos totales (E/S)', this.totalEntradasSalidas()), item('box', 'Productos principales', this.topMovidos().length), item('trend', 'Del total de entradas y salidas', this.porcentajeTop(), { decimales: 1, sufijo: '%' })];
    }
  });

  // Paginación de ambas tablas grandes.
  readonly pagina = signal(1);
  readonly porPagina = 5;
  readonly cantidadFilas = computed(() => this.pestana() === 'bajo-stock' ? this.bajosFiltrados().length : this.movimientosFiltrados().length);
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.cantidadFilas() / this.porPagina)));
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.totalPaginas()));
  readonly inicioFila = computed(() => (this.paginaActual() - 1) * this.porPagina);
  readonly finFila = computed(() => Math.min(this.inicioFila() + this.porPagina, this.cantidadFilas()));
  readonly movimientosPagina = computed(() => this.movimientosFiltrados().slice(this.inicioFila(), this.inicioFila() + this.porPagina));
  readonly bajosPagina = computed(() => this.bajosFiltrados().slice(this.inicioFila(), this.inicioFila() + this.porPagina));
  readonly paginas = computed(() => { const inicio = Math.max(1, Math.min(this.paginaActual() - 2, this.totalPaginas() - 4)); return Array.from({ length: Math.min(5, this.totalPaginas() - inicio + 1) }, (_, i) => inicio + i); });
  cambiarPagina(n: number): void { if (n >= 1 && n <= this.totalPaginas()) this.pagina.set(n); }

  fechaCorta(d: Date, anio = false): string { return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', ...(anio ? { year: 'numeric' } : {}) }).format(d); }
  fechaCompleta(iso: string): string { return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)); }
  moneda(n: number): string { return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n); }
  movimientoDetalle: Movimiento | null = null;
  productoDetalle: Producto | null = null;
  cerrarDetalle(): void { this.movimientoDetalle = null; this.productoDetalle = null; }
  @HostListener('document:keydown.escape') escape(): void { this.cerrarDetalle(); this.fechasAbiertas = false; }

  // Exportación de la pestaña activa a CSV. Utiliza los plugins ya instalados.
  exportando = false;
  mensaje = '';
  error = '';
  private filasReporte(): FilaCSV[] {
    const meta: FilaCSV[] = [[this.vista().titulo], ['Desde', this.rango().desde, 'Hasta', this.rango().hasta]];
    const metricas: FilaCSV[] = [['Indicador', 'Valor'], ...this.indicadores().map(i => [i.nombre, i.valor])];
    switch (this.pestana()) {
      case 'resumen': return [...meta, ['Indicadores de inventario actual'], ...metricas, [], ['Desde', 'Hasta', 'Entradas', 'Salidas'], ...this.serie().puntos.map(p => [p.fecha, p.hasta, p.entradas, p.salidas]), [], ['Producto', 'SKU', 'Entradas', 'Salidas', 'Total'], ...this.topMovidos().map(p => [p.nombre, p.sku, p.entradas, p.salidas, p.total])];
      case 'movimientos': return [...meta, ...metricas, [], ['Fecha ISO', 'Tipo', 'Producto', 'SKU', 'Cantidad', 'Stock anterior', 'Stock resultante', 'Ubicación', 'Referencia', 'Usuario', 'Nota'], ...this.movimientosFiltrados().map(m => [m.fecha, this.nombreTipo(m.tipo), m.productoNombre, m.sku, m.cantidad, m.stockAnterior, m.stockResultante, m.ubicacion, m.referencia, m.usuario, m.nota])];
      case 'valorizacion': return [[this.vista().titulo], ['Inventario actual al', fechaLocal(new Date())], ...metricas, [], ['Categoría', 'Valor MXN', 'Porcentaje'], ...this.valorPorCategoria().map(c => [c.nombre, c.valor, c.porcentaje]), [], ['Producto', 'SKU', 'Categoría', 'Stock', 'Precio MXN', 'Valor MXN'], ...[...this.productos()].sort((a, b) => this.valorProducto(b) - this.valorProducto(a)).map(p => [p.nombre, p.sku, p.categoria, p.stock, p.precio, this.valorProducto(p)])];
      case 'bajo-stock': { const filas = this.bajosFiltrados().filter(p => !this.seleccion().size || this.seleccion().has(p.id)); return [[this.vista().titulo], ['Inventario actual al', fechaLocal(new Date())], ...metricas, [], ['Producto', 'SKU', 'Categoría', 'Ubicación', 'Stock', 'Stock mínimo', 'Estado'], ...filas.map(p => [p.nombre, p.sku, p.categoria, p.ubicacion, p.stock, p.stockMinimo, this.estadoBajo(p)])]; }
      case 'mas-movidos': return [...meta, ...metricas, [], ['Producto', 'SKU', 'Entradas', 'Salidas', 'Total'], ...this.ranking().map(p => [p.nombre, p.sku, p.entradas, p.salidas, p.total])];
    }
  }
  private csvCelda(valor: string | number): string {
    let texto = String(valor);
    if (typeof valor === 'string' && /^[\s]*[=+\-@]/.test(texto)) texto = "'" + texto;
    return `"${texto.replace(/"/g, '""')}"`;
  }
  async exportar(): Promise<void> {
    if (this.exportando || this.errorCarga) return;
    this.exportando = true; this.error = ''; this.mensaje = '';
    try {
      const filas = this.filasReporte(); const ancho = Math.max(...filas.map(f => f.length));
      const contenido = '\uFEFF' + filas.map(f => Array.from({ length: ancho }, (_, i) => this.csvCelda(f[i] ?? '')).join(',')).join('\r\n');
      const nombre = `reporte-${this.pestana()}-${fechaLocal(new Date())}.csv`;
      if (isTauri()) {
        const ruta = await save({ defaultPath: nombre, filters: [{ name: 'CSV', extensions: ['csv'] }] });
        if (!ruta) return;
        await writeTextFile(ruta, contenido);
      } else {
        const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8;' }));
        const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      this.mensaje = 'Reporte exportado correctamente.';
    } catch (e) { this.error = e instanceof Error ? e.message : String(e); }
    finally { this.exportando = false; this.cd.markForCheck(); }
  }
}
