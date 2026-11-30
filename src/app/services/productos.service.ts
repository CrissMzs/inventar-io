import { Injectable, computed, signal, inject, effect } from '@angular/core';
import { Producto } from '../models/producto';
import { Movimiento, TipoMovimiento, FormularioMovimiento, EstadoAlmacenamiento } from '../models/movimiento';
import { ConfiguracionLocal, UsuarioLocal, RolUsuario, CategoriaLocal, UbicacionLocal } from '../models/configuracion';

import { generarDemo } from '../models/demo';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { RedService, PreferenciaRed }  from './red.service';

export interface Preferencias { alertas: boolean; tema: 'claro' | 'oscuro'; sidebar: boolean; red?: PreferenciaRed; }
export interface InfoCopias { ruta: string; copias: { id: string; fecha: number; bytes: number }[]; proxima: number | null; aviso: string | null; }
type MovimientoRed = Movimiento & { redDispositivo?: string; origen?: string; destino?: string };
type Estado = EstadoAlmacenamiento & { configuracion: ConfiguracionLocal; preferencias?: Preferencias; redEpoca?: string; demoCargada?: boolean; redRecibos?: { id: string; huella: string; resultado: unknown }[] };
const clave = 'inventar-io.estado.v1';
const normalizar = (v: string) => v.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const roles: RolUsuario[] = ['Administrador', 'Cajero', 'Almacén'];
const categoriasIniciales = ['Electrónica', 'Cómputo', 'Accesorios', 'Audio', 'Papelería', 'Otros'];
const ubicacionesIniciales = ['Almacén principal', 'Almacén secundario', 'Estante A', 'Estante B', 'Estante C'];
function inicial(productos: Producto[] = []): ConfiguracionLocal {
  const usuario: UsuarioLocal = { id: 'usuario-inicial', nombre: 'CrissMzs', rol: 'Administrador', activo: true };
  // Se conservan también las opciones previas de los formularios, aunque aún no tengan productos.
  const categorias = [...new Set([...categoriasIniciales, ...productos.map(p => p.categoria).filter(Boolean)])];
  const ubicaciones = [...new Set([...ubicacionesIniciales, ...productos.map(p => p.ubicacion).filter(Boolean)])];
  return { usuarios: [usuario], usuarioActualId: usuario.id,
    categorias: categorias.map(nombre => ({ id: crypto.randomUUID(), nombre })),
    ubicaciones: ubicaciones.map(nombre => ({ id: crypto.randomUUID(), nombre, descripcion: '', activo: true })) };
}
@Injectable({ providedIn: 'root' })
export class ProductosService {
  private readonly estado = signal<Estado>({ productos: [], movimientos: [], configuracion: inicial() });
  readonly productos = computed(() => this.estado().productos);
  readonly movimientos = computed(() => this.estado().movimientos);
  readonly configuracion = computed(() => this.estado().configuracion);
  readonly usuarios = computed(() => this.configuracion().usuarios);
  readonly categorias = computed(() => this.configuracion().categorias);
  readonly ubicaciones = computed(() => this.configuracion().ubicaciones);
  readonly usuarioActual = computed(() => this.usuarios().find(u => u.id === this.configuracion().usuarioActualId && u.activo) ?? this.usuarios().find(u => u.activo)!);
  errorCarga = '';
  private readonly red = inject(RedService);
  readonly preferencias = computed<Preferencias>(() => ({ alertas: true, tema: 'claro', sidebar: false, ...this.estado().preferencias }));
  readonly listo = signal(false);
  private cola: Promise<unknown> = Promise.resolve();
  private inicializacion?: Promise<void>;
  constructor() {
    effect(() => { document.documentElement.dataset['tema'] = this.preferencias().tema; });
  }
  iniciar(): Promise<void> { return this.inicializacion ??= this.cargar(); }
  private async cargar(): Promise<void> {
    try {
      if (!isTauri()) throw new Error('Ejecuta Inventar-IO con Tauri para acceder al almacenamiento en disco.');
      let datos = await invoke<Estado | null>('datos_abrir');
      if (datos === null) {
        const raw = localStorage.getItem(clave);
        if (raw !== null) {
          const anterior = JSON.parse(raw);
          datos = { ...anterior, configuracion: anterior.configuracion ?? inicial(anterior.productos) };
        } else {
          const rawAnterior = localStorage.getItem('inventar-io.productos');
          const productos = rawAnterior === null ? [] : JSON.parse(rawAnterior);
          if (!Array.isArray(productos)) throw new Error('Formato de datos anterior inválido.');
          datos = { productos, movimientos: [], configuracion: inicial(productos) };
        }
        if (!datos) throw new Error('No hay datos válidos para migrar.');
        let red: PreferenciaRed | undefined;
        try { red = JSON.parse(localStorage.getItem('inventar-io.red.v1') || 'null') ?? undefined; } catch {}
        datos.preferencias = { alertas:true, tema:'claro', sidebar:localStorage.getItem('inventar-io.sidebar.collapsed')==='true', red, ...datos.preferencias };
        datos.redEpoca ??= crypto.randomUUID();
        await this.guardar(datos);
        // Conservar el origen de migración intacto como salvaguarda; nunca se vuelve a escribir.
      } else {
        if (!datos.redEpoca) { datos.redEpoca=crypto.randomUUID(); await this.guardar(datos); }
        else this.estado.set(datos);
      }
      this.listo.set(true);
      this.red.conectar(d => this.procesarRed(d), () => this.preferencias().red, p => this.guardarPreferencias({red:p}));
    } catch (e) { this.errorCarga = 'No fue posible abrir el inventario en disco: '+String(e); }
  }
  private ejecutar<T>(fn: () => Promise<T>, permitirRecuperacion=false): Promise<T> {
    const tarea = this.cola.then(async () => { if (!this.listo() && !permitirRecuperacion) throw new Error(this.errorCarga || 'El inventario todavía no está listo.'); return fn(); });
    this.cola = tarea.catch(() => undefined); return tarea;
  }
  private async guardar(estado: Estado): Promise<void> {
    if (this.errorCarga) throw new Error(this.errorCarga);
    if (!Array.isArray(estado.productos) || !Array.isArray(estado.movimientos) || !estado.configuracion?.usuarios?.some(u=>u.activo) || !Array.isArray(estado.configuracion.categorias) || !Array.isArray(estado.configuracion.ubicaciones)) throw new Error('Formato de inventario inválido.');
    try { await invoke('datos_guardar', { datos: estado }); } catch(e) { throw new Error('No fue posible guardar en disco: '+String(e)); }
    this.estado.set(estado);
  }
  private async guardarConfig(configuracion: ConfiguracionLocal, productos = this.productos()): Promise<void> {
    await this.guardar({ ...this.estado(), configuracion, productos });
  }
  guardarPreferencias(cambio: Partial<Preferencias>): Promise<void> { return this.ejecutar(() => this.guardar({...this.estado(), preferencias:{...this.preferencias(),...cambio}})); }
  infoCopias(): Promise<InfoCopias> { return invoke('datos_info'); }
  crearCopia(): Promise<InfoCopias> { return this.ejecutar(() => invoke<InfoCopias>('datos_copia')); }
  restaurarCopia(id: string): Promise<void> { return this.ejecutar(async () => {
    const datos = await invoke<Estado>('datos_restaurar', {id}); this.estado.set(datos); this.errorCarga=''; this.listo.set(true);
    this.red.conectar(d => this.procesarRed(d), () => this.preferencias().red, p => this.guardarPreferencias({red:p}));
  }, true); }
  obtenerTodos(): Producto[] { return [...this.productos()]; }
  obtenerPorId(id: string): Producto | undefined { return this.productos().find(p => p.id === id); }
  existeSku(sku: string, excluirId?: string): boolean { return this.productos().some(p => (p.sku.trim().toLowerCase() === sku.trim().toLowerCase() || this.codigoBarras(p).toLowerCase() === sku.trim().toLowerCase()) && p.id !== excluirId); }
  private validarStock(stock: number): void { if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('El stock debe ser un entero mayor o igual a cero.'); }
  private validarCatalogos(p: Producto, anterior?: Producto): void {
    if (!this.categorias().some(c => c.nombre === p.categoria)) throw new Error('Selecciona una categoría existente.');
    if (p.ubicacion && !this.ubicaciones().some(u => u.nombre === p.ubicacion && (u.activo || anterior?.ubicacion === p.ubicacion))) throw new Error('Selecciona una ubicación activa.');
  }
  private construirMovimiento(p: Producto, tipo: TipoMovimiento, anterior: number, resultado: number, referencia: string, nota: string): Movimiento {
    return { id: crypto.randomUUID(), productoId: p.id, productoNombre: p.nombre, sku: p.sku, tipo,
      cantidad: resultado - anterior, stockAnterior: anterior, stockResultante: resultado, ubicacion: p.ubicacion,
      referencia: referencia.trim(), nota: nota.trim(), usuario: this.usuarioActual().nombre, fecha: new Date().toISOString() };
  }
  crear(producto: Producto): Promise<void> { return this.ejecutar(() => this.crearInterno(producto)); }
  private async crearInterno(producto: Producto): Promise<void> {
    if (this.existeSku(producto.sku)) throw new Error('Ya existe un producto con ese SKU.');
    this.validarStock(producto.stock); this.validarCatalogos(producto);
    const movimientos = [...this.movimientos()];
    if (producto.stock > 0) movimientos.unshift(this.construirMovimiento(producto, 'entrada', 0, producto.stock, 'STOCK-INICIAL', 'Existencias iniciales del producto.'));
    await this.guardar({ ...this.estado(), productos: [...this.productos(), producto], movimientos });
  }
  actualizar(producto: Producto, fechaEsperada?: string): Promise<void> { return this.ejecutar(() => this.actualizarInterno(producto, fechaEsperada)); }
  private async actualizarInterno(producto: Producto, fechaEsperada?: string): Promise<void> {
    const anterior = this.obtenerPorId(producto.id);
    if (!anterior) throw new Error('El producto ya no existe.');
    if (fechaEsperada && anterior.fechaActualizacion!==fechaEsperada) throw new Error('El producto cambió desde que lo abriste. Cierra el formulario y vuelve a editarlo.');
    if (this.existeSku(producto.sku, producto.id)) throw new Error('Ya existe un producto con ese SKU.');
    this.validarStock(producto.stock); this.validarCatalogos(producto, anterior);
    const movimientos = [...this.movimientos()];
    if (anterior.stock !== producto.stock) movimientos.unshift(this.construirMovimiento(producto, 'ajuste', anterior.stock, producto.stock, 'EDICION-PRODUCTO', 'Modificación de existencias desde el catálogo.'));
    await this.guardar({ ...this.estado(), productos: this.productos().map(p => p.id === producto.id ? { ...p, ...producto } : p), movimientos });
  }
  eliminar(id: string): Promise<void> { return this.eliminarVarios([id]); }
  eliminarVarios(ids: string[]): Promise<void> { return this.ejecutar(() => this.eliminarVariosInterno(ids)); }
  private async eliminarVariosInterno(ids: string[]): Promise<void> {
    const movimientos = [...this.movimientos()];
    for (const p of this.productos().filter(p => ids.includes(p.id) && p.stock > 0)) movimientos.unshift(this.construirMovimiento(p, 'salida', p.stock, 0, 'BAJA-PRODUCTO', 'Retirada de existencias por eliminación del producto.'));
    await this.guardar({ ...this.estado(), productos: this.productos().filter(p => !ids.includes(p.id)), movimientos });
  }
  registrarMovimiento(datos: FormularioMovimiento): Promise<Movimiento> { return this.ejecutar(() => this.registrarMovimientoInterno(datos)); }
  private async registrarMovimientoInterno(datos: FormularioMovimiento): Promise<Movimiento> {
    const p = this.obtenerPorId(datos.productoId);
    if (!p || !p.activo) throw new Error('El producto no existe o está inactivo.');
    this.validarStock(datos.cantidad);
    let resultado: number;
    switch (datos.tipo) {
      case 'entrada': resultado = p.stock + datos.cantidad; break;
      case 'salida': resultado = p.stock - datos.cantidad; break;
      case 'ajuste': resultado = datos.cantidad; break;
      default: throw new Error('Tipo de movimiento incorrecto.');
    }
    if (resultado < 0) throw new Error('No hay suficientes existencias.');
    this.validarStock(resultado);
    if (resultado === p.stock) throw new Error('El movimiento no modifica las existencias.');
    const m = this.construirMovimiento(p, datos.tipo, p.stock, resultado, datos.referencia, datos.nota);
    await this.guardar({ ...this.estado(), productos: this.productos().map(x => x.id === p.id ? { ...x, stock: resultado, fechaActualizacion: m.fecha } : x), movimientos: [m, ...this.movimientos()] });
    return m;
  }
  // La red utiliza la misma transacción y el mismo almacenamiento que la app.
  private codigoBarras(p: Producto): string { const c=(p as Producto & {codigoBarras?: string}).codigoBarras; return typeof c === 'string' ? c : ''; }
  private buscarCodigo(codigo: string): Producto | undefined {
    const clave = codigo.trim().toLowerCase();
    const lista = this.productos().filter(p => p.sku.trim().toLowerCase() === clave || this.codigoBarras(p).toLowerCase() === clave);
    if (lista.length > 1) throw new Error('Código ambiguo. Corrige los códigos desde el escritorio.');
    return lista[0];
  }
  procesarRed(entrada: unknown): Promise<unknown> { return this.ejecutar(() => this.procesarRedInterno(entrada)); }
  private async procesarRedInterno(entrada: unknown): Promise<unknown> {
    if (this.errorCarga) throw new Error(this.errorCarga);
    if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new Error('Solicitud inválida.');
    const d = entrada as Record<string,unknown>;
    // Preferencia compartida con los clientes móviles; consulta sin escritura.
    if (d['accion'] === 'tema') return {tema:this.preferencias().tema === 'oscuro' ? 'oscuro' : 'claro'};
    const texto = (v:unknown, max:number, requerido=true): string => {
      if (typeof v !== 'string') { if (!requerido && v === undefined) return ''; throw new Error('Campo de texto inválido.'); }
      const t=v.trim(); if ((requerido && !t) || t.length>max || /[\u0000-\u001f\u007f]/.test(t)) throw new Error('Campo de texto inválido.'); return t;
    };
    const numero = (v:unknown, entero:boolean, min:number, max:number): number => {
      if (typeof v !== 'number' || !Number.isFinite(v) || (entero && !Number.isSafeInteger(v)) || v<min || v>max) throw new Error('Cantidad o precio inválido.'); return v;
    };
    const visible = (p:Producto) => ({id:p.id,nombre:p.nombre,sku:p.sku,codigoBarras:this.codigoBarras(p),stock:p.stock,activo:p.activo,categoria:p.categoria,ubicacion:p.ubicacion});
    // Consulta de solo lectura, también disponible para productos inactivos o agotados.
    if (d['accion'] === 'consultar') {
      const p=this.buscarCodigo(texto(d['codigo'],128));
      if (!p) return {producto:null,movimientos:[],totalMovimientos:0,historial:[]};
      const historial=this.movimientos().filter(m=>m.productoId===p.id)
        .sort((a,b)=>Date.parse(b.fecha)-Date.parse(a.fecha));
      return {producto:{...visible(p),precio:p.precio,stockMinimo:p.stockMinimo,
        descripcion:p.descripcion,fechaCreacion:p.fechaCreacion,fechaActualizacion:p.fechaActualizacion},
        totalMovimientos:historial.length,
        historial:historial.slice(0,100).reverse().map(m=>({fecha:m.fecha,anterior:m.stockAnterior,stock:m.stockResultante})),
        movimientos:historial.slice(0,10).map(m=>({tipo:m.tipo,cantidad:m.cantidad,
          stockAnterior:m.stockAnterior,stockResultante:m.stockResultante,fecha:m.fecha,
          usuario:m.usuario,referencia:m.referencia,origen:(m as MovimientoRed).origen,destino:(m as MovimientoRed).destino}))};
    }
    if (d['accion'] === 'misMovimientos') {
      const dispositivo=texto(d['dispositivo'],64);
      if (!/^[a-f0-9]{32}$/i.test(dispositivo)) throw new Error('Dispositivo inválido.');
      const lista=(this.movimientos() as MovimientoRed[]).filter(m=>m.redDispositivo===dispositivo).sort((a,b)=>Date.parse(b.fecha)-Date.parse(a.fecha));
      return {total:lista.length,movimientos:lista.slice(0,50).map(m=>({productoNombre:m.productoNombre,sku:m.sku,tipo:m.tipo,cantidad:m.cantidad,stockAnterior:m.stockAnterior,stockResultante:m.stockResultante,fecha:m.fecha,usuario:m.usuario,origen:m.origen,destino:m.destino}))};
    }
    if (d['accion'] === 'buscar') {
      const p=this.buscarCodigo(texto(d['codigo'],128));
      return {epoca:this.estado().redEpoca,producto:p?visible(p):null,categorias:this.categorias().map(c=>c.nombre),ubicaciones:this.ubicaciones().filter(u=>u.activo).map(u=>u.nombre)};
    }
    if (d['accion'] !== 'guardar') throw new Error('Acción inválida.');
    if (d['epoca']!==this.estado().redEpoca) throw new Error('El inventario se restauró o cambió de versión. Escanea de nuevo.');
    const dispositivo=texto(d['dispositivo'],64);
    if (!/^[a-f0-9]{32}$/i.test(dispositivo)) throw new Error('Dispositivo inválido.');
    const operacionId=texto(d['operacionId'],64);
    if (!/^[a-f0-9]{32}$/i.test(operacionId)) throw new Error('Identificador de operación inválido.');
    const huella=JSON.stringify(d);
    const recibos=this.estado().redRecibos ?? [];
    const previo=recibos.find(r=>r.id===operacionId);
    if (previo) { if (previo.huella!==huella) throw new Error('La operación ya fue utilizada con otros datos.'); return previo.resultado; }
    const codigo=texto(d['codigo'],128);
    const tipo=d['tipo'];
    if (tipo==='transferencia') {
      const p=this.buscarCodigo(codigo); if (!p || !p.activo || p.id!==d['productoId']) throw new Error('Producto no disponible.');
      const origen=texto(d['origen'],100,false), destino=texto(d['destino'],100);
      if (p.stock!==d['stockEsperado']) throw new Error('Las existencias cambiaron. Escanea nuevamente.');
      if (p.ubicacion!==origen || origen===destino || !this.ubicaciones().some(u=>u.activo && u.nombre===destino)) throw new Error('La ubicación cambió o el destino no es válido.');
      const actualizado={...p,ubicacion:destino,fechaActualizacion:new Date().toISOString()};
      const m:MovimientoRed={...this.construirMovimiento(actualizado,'ajuste',p.stock,p.stock,'RED-'+operacionId.slice(0,12),`Transferencia de ubicación: ${origen||'Sin ubicación'} → ${destino}`),redDispositivo:dispositivo,origen,destino};
      const resultado={nombre:p.nombre,stock:p.stock,movimientoId:m.id,destino};
      await this.guardar({...this.estado(),productos:this.productos().map(x=>x.id===p.id?actualizado:x),movimientos:[m,...this.movimientos()],redRecibos:[...recibos,{id:operacionId,huella,resultado}]}); return resultado;
    }
    if (tipo!=='entrada' && tipo!=='salida') throw new Error('Tipo de movimiento inválido.');
    const cantidad=numero(d['cantidad'],true,1,1000000000);
    const modo=d['modo'];
    let producto=this.buscarCodigo(codigo);
    const fecha=new Date().toISOString();
    let anterior=0;
    let vincular=false;
    let nuevo=false;
    if (modo==='existente') {
      if (!producto || producto.id!==d['productoId']) throw new Error('El producto cambió. Escanea nuevamente.');
    } else if (modo==='vincular') {
      if (tipo!=='entrada' || producto) throw new Error('El código ya existe o no se puede vincular. Escanea nuevamente.');
      const sku=texto(d['sku'],128);
      producto=this.productos().find(p=>p.sku.toLowerCase()===sku.toLowerCase());
      if (!producto) throw new Error('No existe un producto con ese SKU.');
      if (this.codigoBarras(producto)) throw new Error('El producto ya tiene otro código de barras asociado.');
      vincular=true;
    } else if (modo==='nuevo') {
      if (tipo!=='entrada' || producto) throw new Error('El código ya existe o no se puede crear. Escanea nuevamente.');
      const sku=texto(d['sku'],128).toUpperCase();
      if (this.existeSku(sku)) throw new Error('El SKU ya está ocupado. Usa Vincular a producto existente.');
      const p: Producto & {codigoBarras:string} = {
        id:crypto.randomUUID(),nombre:texto(d['nombre'],150),sku,codigoBarras:codigo,
        categoria:texto(d['categoria'],100),ubicacion:texto(d['ubicacion'],100,false),
        precio:Math.round(numero(d['precio'],false,0,1000000000)*100)/100,
        stock:0,stockMinimo:numero(d['stockMinimo'],true,0,1000000000),activo:true,
        descripcion:texto(d['descripcion'],500,false),fechaCreacion:fecha,fechaActualizacion:fecha
      };
      this.validarCatalogos(p); producto=p; nuevo=true;
    } else throw new Error('Modo inválido.');
    if (!producto || !producto.activo) throw new Error('El producto no existe o está inactivo.');
    anterior=producto.stock;
    const stock=tipo==='entrada'?anterior+cantidad:anterior-cantidad;
    if (stock<0) throw new Error('No hay existencias suficientes. Stock actual: '+anterior);
    this.validarStock(stock);
    const actualizado={...producto,...(vincular?{codigoBarras:codigo}:{}),stock,fechaActualizacion:fecha};
    const movimiento:MovimientoRed={...this.construirMovimiento(actualizado,tipo,anterior,stock,'RED-'+operacionId.slice(0,12),'Movimiento registrado desde el lector móvil.'),redDispositivo:dispositivo};
    const resultado={nombre:actualizado.nombre,stock,movimientoId:movimiento.id,nuevo};
    // Se confirma el recibo en el mismo guardado que el movimiento, para evitar duplicados al reintentar.
    await this.guardar({...this.estado(),productos:nuevo?[...this.productos(),actualizado]:this.productos().map(p=>p.id===actualizado.id?actualizado:p),movimientos:[movimiento,...this.movimientos()],redRecibos:[...recibos,{id:operacionId,huella,resultado}]});
    return resultado;
  }
  readonly demoCargada = computed(() => this.estado().demoCargada === true);
  cargarDemo(): Promise<{ productos: number; movimientos: number }> { return this.ejecutar(() => this.cargarDemoInterno()); }
  private async cargarDemoInterno(): Promise<{ productos: number; movimientos: number }> {
    if (this.errorCarga) throw new Error(this.errorCarga);
    if (this.demoCargada()) throw new Error('La demostración ya fue cargada.');
    const demo = generarDemo(this.productos(), this.configuracion());
    const movimientos = [...demo.movimientos.reverse(), ...this.movimientos()]
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    await this.guardar({ ...this.estado(), productos: [...this.productos(), ...demo.productos],
      movimientos, configuracion: demo.configuracion, demoCargada: true });
    return { productos: demo.productos.length, movimientos: demo.movimientos.length };
  }
  // Configuración: los cambios de catálogo y productos se guardan juntos.
  private validarNombre<T extends { id: string; nombre: string }>(lista: T[], nombre: string, id?: string): string {
    const limpio = nombre.trim();
    if (!limpio || limpio.length > 100) throw new Error('Introduce un nombre válido (máximo 100 caracteres).');
    if (lista.some(x => x.id !== id && normalizar(x.nombre) === normalizar(limpio))) throw new Error('Ya existe un registro con ese nombre.');
    if (id && !lista.some(x => x.id === id)) throw new Error('El registro ya no existe.');
    return limpio;
  }
  guardarUsuario(datos: Omit<UsuarioLocal, 'id'>, id?: string): Promise<void> { return this.ejecutar(() => this.guardarUsuarioInterno(datos, id)); }
  private async guardarUsuarioInterno(datos: Omit<UsuarioLocal, 'id'>, id?: string): Promise<void> {
    const nombre = this.validarNombre(this.usuarios(), datos.nombre, id);
    if (!roles.includes(datos.rol)) throw new Error('Rol inválido.');
    if (id === this.usuarioActual().id && !datos.activo) throw new Error('Cambia de usuario antes de desactivar el usuario actual.');
    const usuario: UsuarioLocal = { ...datos, nombre, id: id ?? crypto.randomUUID() };
    const usuarios = id ? this.usuarios().map(u => u.id === id ? usuario : u) : [...this.usuarios(), usuario];
    await this.guardarConfig({ ...this.configuracion(), usuarios });
  }
  cambiarUsuario(id: string): Promise<void> { return this.ejecutar(() => this.cambiarUsuarioInterno(id)); }
  private async cambiarUsuarioInterno(id: string): Promise<void> {
    if (!this.usuarios().some(u => u.id === id && u.activo)) throw new Error('El usuario no está activo.');
    await this.guardarConfig({ ...this.configuracion(), usuarioActualId: id });
  }
  eliminarUsuario(id: string): Promise<void> { return this.ejecutar(() => this.eliminarUsuarioInterno(id)); }
  private async eliminarUsuarioInterno(id: string): Promise<void> {
    if (id === this.usuarioActual().id) throw new Error('No puedes eliminar el usuario actual.');
    await this.guardarConfig({ ...this.configuracion(), usuarios: this.usuarios().filter(u => u.id !== id) });
  }
  guardarCategoria(nombre: string, id?: string): Promise<void> { return this.ejecutar(() => this.guardarCategoriaInterno(nombre, id)); }
  private async guardarCategoriaInterno(nombre: string, id?: string): Promise<void> {
    nombre = this.validarNombre(this.categorias(), nombre, id);
    const anterior = this.categorias().find(c => c.id === id);
    const categoria: CategoriaLocal = { id: id ?? crypto.randomUUID(), nombre };
    const categorias = id ? this.categorias().map(c => c.id === id ? categoria : c) : [...this.categorias(), categoria];
    const fecha = new Date().toISOString();
    const productos = anterior && anterior.nombre !== nombre ? this.productos().map(p => p.categoria === anterior.nombre ? { ...p, categoria: nombre, fechaActualizacion: fecha } : p) : this.productos();
    await this.guardarConfig({ ...this.configuracion(), categorias }, productos);
  }
  eliminarCategoria(id: string): Promise<void> { return this.ejecutar(() => this.eliminarCategoriaInterno(id)); }
  private async eliminarCategoriaInterno(id: string): Promise<void> {
    const c = this.categorias().find(x => x.id === id); if (!c) return;
    if (this.productos().some(p => p.categoria === c.nombre)) throw new Error('La categoría tiene productos asociados. Reasígnalos antes de eliminarla.');
    await this.guardarConfig({ ...this.configuracion(), categorias: this.categorias().filter(x => x.id !== id) });
  }
  guardarUbicacion(datos: Omit<UbicacionLocal, 'id'>, id?: string): Promise<void> { return this.ejecutar(() => this.guardarUbicacionInterno(datos, id)); }
  private async guardarUbicacionInterno(datos: Omit<UbicacionLocal, 'id'>, id?: string): Promise<void> {
    const nombre = this.validarNombre(this.ubicaciones(), datos.nombre, id);
    const anterior = this.ubicaciones().find(u => u.id === id);
    const ubicacion: UbicacionLocal = { ...datos, nombre, descripcion: datos.descripcion.trim(), id: id ?? crypto.randomUUID() };
    const ubicaciones = id ? this.ubicaciones().map(u => u.id === id ? ubicacion : u) : [...this.ubicaciones(), ubicacion];
    const fecha = new Date().toISOString();
    const productos = anterior && anterior.nombre !== nombre ? this.productos().map(p => p.ubicacion === anterior.nombre ? { ...p, ubicacion: nombre, fechaActualizacion: fecha } : p) : this.productos();
    await this.guardarConfig({ ...this.configuracion(), ubicaciones }, productos);
  }
  eliminarUbicacion(id: string): Promise<void> { return this.ejecutar(() => this.eliminarUbicacionInterno(id)); }
  private async eliminarUbicacionInterno(id: string): Promise<void> {
    const u = this.ubicaciones().find(x => x.id === id); if (!u) return;
    if (this.productos().some(p => p.ubicacion === u.nombre)) throw new Error('La ubicación tiene productos asociados. Reasígnalos antes de eliminarla.');
    await this.guardarConfig({ ...this.configuracion(), ubicaciones: this.ubicaciones().filter(x => x.id !== id) });
  }
}
