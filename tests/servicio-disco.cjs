// Pruebas aisladas del servicio. Simulan Angular e IPC; no sustituyen cargo test/ng build.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto;
const base=path.resolve(__dirname,'..');
const copia=v=>structuredClone(v); let disco=null, escrituras=0, fallar=false, restauracion=null;
const inicial={productos:[],movimientos:[],configuracion:{usuarios:[{id:'u',nombre:'Usuario',rol:'Administrador',activo:true}],usuarioActualId:'u',categorias:[{id:'c',nombre:'RAM'}],ubicaciones:[{id:'a',nombre:'A',activo:true,descripcion:''},{id:'b',nombre:'B',activo:true,descripcion:''}]}};
const pref=new Map([['inventar-io.estado.v1',JSON.stringify(inicial)],['inventar-io.sidebar.collapsed','true']]);
const signal=v=>{const f=()=>v;f.set=x=>v=x;return f};
const red={conectar(){}};const angular={Injectable:()=>x=>x,signal,computed:f=>f,inject:()=>red,effect:f=>f()};
const invoke=async(cmd,args)=>{switch(cmd){case 'datos_abrir':return copia(disco);case 'datos_guardar':if(fallar)throw 'disco lleno';await new Promise(r=>setTimeout(r,2));disco=copia(args.datos);escrituras++;return;case 'datos_restaurar':disco=copia(restauracion);return copia(disco);default:throw Error(cmd)}};
const sandbox={console,crypto,document:{documentElement:{dataset:{}}},localStorage:{getItem:k=>pref.get(k)??null,setItem(){throw Error('No se debe escribir LocalStorage')}},setTimeout,structuredClone};
function cargar(rel,imports){const filename=path.join(base,rel),src=fs.readFileSync(filename,'utf8');const {outputText,diagnostics}=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,experimentalDecorators:true},reportDiagnostics:true});assert(!diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error));const m={exports:{}};vm.runInNewContext(outputText,{...sandbox,exports:m.exports,module:m,require:k=>{if(k in imports)return imports[k];throw Error('Importación inesperada: '+k)}},{filename});return m.exports;}
const demo=cargar('src/app/models/demo.ts',{});
const {ProductosService}=cargar('src/app/services/productos.service.ts',{'@angular/core':angular,'@tauri-apps/api/core':{isTauri:()=>true,invoke},'./red.service':{RedService:class{}},'../models/demo':demo});
(async()=>{
 const s=new ProductosService(); await s.iniciar();assert(s.listo());assert.equal(escrituras,1);assert.equal(s.preferencias().sidebar,true);assert.equal(pref.get('inventar-io.estado.v1'),JSON.stringify(inicial));
 const p={id:'p',nombre:'RAM',sku:'RAM-1',stock:10,stockMinimo:2,precio:500,categoria:'RAM',ubicacion:'A',activo:true,descripcion:'',fechaCreacion:new Date().toISOString(),fechaActualizacion:'2026-11-30T00:00:00Z'};
 await s.crear(p);assert.equal(disco.productos[0].stock,10);const previo=escrituras;
 const mov=(tipo,cantidad)=>({productoId:'p',tipo,cantidad,referencia:'',nota:''});
 await Promise.all([s.registrarMovimiento(mov('entrada',5)),s.registrarMovimiento(mov('salida',3))]);assert.equal(disco.productos[0].stock,12);assert.equal(escrituras,previo+2);
 await assert.rejects(s.actualizar({...p,stock:99},p.fechaActualizacion),/producto cambió/i);
 fallar=true;await assert.rejects(s.registrarMovimiento(mov('entrada',7)),/disco lleno/);assert.equal(s.productos()[0].stock,12);fallar=false;
 const buscado=await s.procesarRed({accion:'buscar',codigo:'RAM-1'}),id='a'.repeat(32),dispositivo='b'.repeat(32);
 const transferencia={accion:'guardar',operacionId:id,dispositivo,epoca:buscado.epoca,codigo:'RAM-1',tipo:'transferencia',productoId:'p',stockEsperado:12,origen:'A',destino:'B'};
 const r=await s.procesarRed(transferencia);assert.equal(r.stock,12);assert.equal(disco.productos[0].ubicacion,'B');const cuenta=escrituras;await s.procesarRed(transferencia);assert.equal(escrituras,cuenta);
 const consulta=await s.procesarRed({accion:'consultar',codigo:'RAM-1'});assert.equal(consulta.historial.at(-1).stock,12);assert.equal(consulta.movimientos[0].destino,'B');assert.equal(escrituras,cuenta);
 const mis=await s.procesarRed({accion:'misMovimientos',dispositivo});assert.equal(mis.total,1);assert.equal((await s.procesarRed({accion:'misMovimientos',dispositivo:'c'.repeat(32)})).total,0);
 await s.guardarPreferencias({tema:'oscuro',alertas:false});assert.equal(disco.preferencias.tema,'oscuro');assert.equal(disco.preferencias.alertas,false);
 const antesTema=escrituras;assert.equal((await s.procesarRed({accion:'tema'})).tema,'oscuro');assert.equal(escrituras,antesTema);
 await s.guardarPreferencias({tema:'claro'});assert.equal((await s.procesarRed({accion:'tema'})).tema,'claro');await s.guardarPreferencias({tema:'oscuro'});
 const s2=new ProductosService();await s2.iniciar();assert.equal(s2.productos()[0].stock,12);assert.equal(s2.preferencias().tema,'oscuro');
 restauracion={...copia(disco),redEpoca:'restaurado'};await s2.restaurarCopia('backup-prueba.json');await assert.rejects(s2.procesarRed(transferencia),/restauró/);
 console.log('OK: migración, no escrituras en LocalStorage, persistencia, cola concurrente, error de escritura, edición desactualizada, transferencia, idempotencia, consulta, historial por dispositivo, preferencias y restauración.');
})().catch(e=>{console.error(e);process.exitCode=1});
