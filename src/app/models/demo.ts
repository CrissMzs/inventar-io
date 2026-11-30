import { idSeguro } from './id-seguro';
import type { Producto } from './producto';
import type { Movimiento, TipoMovimiento } from './movimiento';
import type { ConfiguracionLocal } from './configuracion';

type Item = [nombre: string, categoria: string, precio: number];
const catalogo: Item[] = [
  ['NVIDIA GeForce RTX 5060 8 GB', 'Tarjetas gráficas', 7299],
  ['NVIDIA GeForce RTX 5070 12 GB', 'Tarjetas gráficas', 13499],
  ['AMD Radeon RX 9060 XT 16 GB', 'Tarjetas gráficas', 8799],
  ['AMD Radeon RX 9070 XT 16 GB', 'Tarjetas gráficas', 15999],
  ['Monitor LG UltraGear 24" 144 Hz', 'Monitores', 2999],
  ['Monitor ASUS TUF 27" 180 Hz', 'Monitores', 4799],
  ['Monitor Samsung Odyssey G5 27"', 'Monitores', 5499],
  ['Monitor Dell 24" IPS', 'Monitores', 3199],
  ['Teclado Keychron K2', 'Teclados', 1599],
  ['Teclado Logitech G413', 'Teclados', 1399],
  ['Teclado HyperX Alloy Origins', 'Teclados', 1899],
  ['Teclado Redragon K552', 'Teclados', 749],
  ['Kingston Fury Beast DDR4 16 GB', 'Memorias RAM', 899],
  ['Corsair Vengeance DDR5 32 GB', 'Memorias RAM', 2399],
  ['G.Skill Trident Z5 DDR5 32 GB', 'Memorias RAM', 2899],
  ['Crucial DDR4 8 GB', 'Memorias RAM', 399],
  ['AMD Ryzen 5 7600', 'Procesadores', 3699],
  ['AMD Ryzen 7 7700X', 'Procesadores', 5999],
  ['Intel Core i5-14400F', 'Procesadores', 3299],
  ['AMD Ryzen 7 5700X', 'Procesadores', 2899],
  ['Samsung 990 PRO NVMe 1 TB', 'Unidades SSD', 1999],
  ['Kingston NV3 NVMe 1 TB', 'Unidades SSD', 1099],
  ['WD Black SN850X NVMe 2 TB', 'Unidades SSD', 2999],
  ['Crucial MX500 SATA 500 GB', 'Unidades SSD', 799]
];
const normalizar = (v: string) => v.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const entero = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

export function generarDemo(productosExistentes: Producto[], configuracion: ConfiguracionLocal, ahora = new Date()) {
  const inicio = new Date(2026, 10, 25, 0, 0, 0, 0).getTime();
  const fin = ahora.getTime();
  if (!Number.isFinite(fin) || fin < inicio) throw new Error('La fecha del sistema es anterior al 25 de noviembre de 2026.');
  const categorias = [...configuracion.categorias];
  const ubicaciones = [...configuracion.ubicaciones];
  const productos: Producto[] = [];
  const movimientos: Movimiento[] = [];
  const skus = new Set(productosExistentes.map(p => normalizar(p.sku)));
  let siguienteSku = 1;
  function categoria(nombre: string): string {
    const existente = categorias.find(c => normalizar(c.nombre) === normalizar(nombre));
    if (existente) return existente.nombre;
    categorias.push({ id: idSeguro(), nombre });
    return nombre;
  }
  // Preferir almacenes activos existentes. Crear los que falten sin reactivar ni modificar otros.
  const almacenes = ubicaciones.filter(u => u.activo).slice(0, 3);
  while (almacenes.length < 3) {
    const base = ['Almacén demo A', 'Almacén demo B', 'Almacén demo C'][almacenes.length];
    let nombre = base;
    let sufijo = 2;
    while (ubicaciones.some(u => normalizar(u.nombre) === normalizar(nombre))) nombre = `${base} ${sufijo++}`;
    const ubicacion = { id: idSeguro(), nombre, descripcion: 'Ubicación de demostración', activo: true };
    ubicaciones.push(ubicacion); almacenes.push(ubicacion);
  }
  function registrar(p: Producto, tipo: TipoMovimiento, resultado: number, fechaMs: number, nota: string) {
    if (resultado === p.stock) return;
    const fecha = new Date(fechaMs).toISOString();
    movimientos.push({ id: idSeguro(), productoId: p.id, productoNombre: p.nombre, sku: p.sku,
      tipo, cantidad: resultado - p.stock, stockAnterior: p.stock, stockResultante: resultado,
      ubicacion: p.ubicacion, referencia: `DEMO-${tipo === 'entrada' ? 'ENT' : tipo === 'salida' ? 'SAL' : 'AJU'}-${String(movimientos.length + 1).padStart(3, '0')}`,
      nota: `DEMO: ${nota}`, usuario: 'Demo', fecha });
    p.stock = resultado;
    p.fechaActualizacion = fecha;
  }
  for (const [nombre, grupo, precio] of catalogo) {
    let sku: string;
    do { sku = `DEMO-${String(siguienteSku++).padStart(3, '0')}`; } while (skus.has(normalizar(sku)));
    skus.add(normalizar(sku));
    const fecha = new Date(inicio).toISOString();
    const p: Producto = { id: idSeguro(), nombre, sku, categoria: categoria(grupo), precio, stock: 0,
      stockMinimo: entero(4, 10), ubicacion: almacenes[productos.length % almacenes.length].nombre, activo: true,
      descripcion: 'Producto de demostración. Precio simulado en MXN.', fechaCreacion: fecha, fechaActualizacion: fecha };
    productos.push(p);
    registrar(p, 'entrada', entero(12, 65), inicio, 'Existencias iniciales de demostración.');
  }
  // Distribución temporal estratificada: 84 operaciones aleatorias en orden cronológico.
  for (let i = 0; i < 84; i++) {
    const fecha = Math.floor(inicio + (fin - inicio) * (i + Math.random()) / 84);
    const p = productos[entero(0, productos.length - 1)];
    const r = Math.random();
    if (p.stock === 0 || r < 0.40) {
      registrar(p, 'entrada', p.stock + entero(1, 16), fecha, 'Recepción de mercancía simulada.');
    } else if (r < 0.88) {
      registrar(p, 'salida', p.stock - entero(1, Math.min(14, p.stock)), fecha, 'Venta simulada.');
    } else {
      let resultado = Math.max(0, p.stock + entero(-5, 5));
      if (resultado === p.stock) resultado = p.stock + 1;
      registrar(p, 'ajuste', resultado, fecha, 'Corrección de conteo físico simulada.');
    }
  }
  // Garantizar alertas visibles: 3 agotados y 3 con stock bajo positivo.
  productos.slice(0, 6).forEach((p, i) => registrar(p, 'ajuste', i < 3 ? 0 : entero(1, p.stockMinimo), fin, 'Conteo final de demostración.'));
  return { productos, movimientos, configuracion: { ...configuracion, categorias, ubicaciones } };
}
