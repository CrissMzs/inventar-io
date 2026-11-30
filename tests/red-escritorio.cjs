// Prueba de extremo a extremo de la lógica de Angular + transporte JSON con IPC simulado.
// No sustituye la compilación de Angular/Rust ni una prueba en dos equipos físicos.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const crypto=require('node:crypto').webcrypto,root=path.resolve(__dirname,'..');
const copiar=x=>structuredClone(x);const json=x=>JSON.parse(JSON.stringify(x));
const signal=v=>{const f=()=>v;f.set=x=>v=x;f.update=x=>v=x(v);return f;};
const usuarios=[{id:'a',nombre:'Admin anfitrión',rol:'Administrador',activo:true,claveConfigurada:true},{id:'b',nombre:'Admin remoto',rol:'Administrador',activo:true,claveConfigurada:true},{id:'o',nombre:'Operador',rol:'Almacén',activo:true,claveConfigurada:true}];
let disco={productos:[],movimientos:[],configuracion:{usuarios,usuarioActualId:'a',categorias:[{id:'c',nombre:'RAM'}],ubicaciones:[{id:'u',nombre:'A',activo:true,descripcion:''},{id:'u2',nombre:'B',activo:true,descripcion:''}]},authVersion:1,redEpoca:'epoca',preferencias:{tema:'claro',alertas:true,sidebar:false,empresa:'Inventar-IO'},redRecibos:[{id:'interno',huella:'privada',resultado:{}}]};
let escrituras=0,fallar=false,offline=false,perderRespuesta=false,restauracion=copiar(disco),copias=0;const sesiones=new Map();let tokenActualLocal='';
function identidad(id){const u=disco.configuracion.usuarios.find(x=>x.id===id&&x.activo);if(!u)throw Error('Sesión revocada');return {id:u.id,nombre:u.nombre,rol:u.rol};}
function autorizar(token,admin=false){const s=sesiones.get(token);if(!s)throw Error('Sesión revocada');const u=identidad(s.id);if(admin&&(s.movil||u.rol!=='Administrador'))throw Error('Administrador requerido');return u;}
async function invoke(cmd,a={}){switch(cmd){
 case 'datos_abrir':return copiar(disco);
 case 'datos_login':{if(a.clave!=='correcta')throw Error('Contraseña incorrecta');const usuario=identidad(a.id),token=crypto.randomUUID();if(!a.movil){for(const [k,s] of sesiones)if(!s.remota)sesiones.delete(k);tokenActualLocal=token;}sesiones.set(token,{id:a.id,remota:a.movil,movil:a.movil&&!a.escritorioRed});return {usuario,token};}
 case 'datos_sesion':return autorizar(a.token);
 case 'datos_logout':sesiones.delete(a.token);return;
 case 'datos_guardar':{const usuario=autorizar(a.token);if(fallar)throw Error('Disco lleno');await new Promise(r=>setTimeout(r,3));const d=copiar(a.datos);for(const m of d.movimientos.slice(0,Math.max(0,d.movimientos.length-disco.movimientos.length)))if(m.usuario!=='Demo')assert.equal(m.usuario,usuario.nombre);d.configuracion.usuarios=d.configuracion.usuarios.map(({claveHash,...u})=>({...u,claveConfigurada:!!(claveHash||u.claveConfigurada)}));disco=d;escrituras++;return copiar(disco);}
 case 'datos_info':autorizar(a.token,true);return {copias:[],ruta:'AppData',proxima:0,aviso:null};
 case 'datos_copia':autorizar(a.token,true);copias++;return {copias:[{id:'backup-1.json'}]};
 case 'datos_restaurar':autorizar(a.token,true);disco=copiar(restauracion);for(const k of sesiones.keys())if(k!==a.token)sesiones.delete(k);return copiar(disco);
 case 'datos_hash':autorizar(a.token,true);return '$argon2id$mock';
 default:throw Error('Comando inesperado '+cmd);
}}
function loader(native,red,extra={}){
 const angular={Injectable:()=>c=>c,computed:f=>f,signal,inject:()=>red,effect:f=>f()};const modules={};
 function cargar(rel){if(modules[rel])return modules[rel];const filename=path.join(root,rel);const t=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,experimentalDecorators:true},reportDiagnostics:true});assert(!t.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error));const m={exports:{}};const sandbox={console,crypto:{getRandomValues:b=>crypto.getRandomValues(b)},document:{documentElement:{dataset:{}},hidden:false},localStorage:{getItem(){throw Error('No migrar almacenamiento del navegador');},setItem(){throw Error('No escribir inventario local');}},setTimeout:()=>0,AbortSignal,URLSearchParams,structuredClone,...extra,module:m,exports:m.exports,require:k=>k==='@angular/core'?angular:k==='@tauri-apps/api/core'?{isTauri:()=>native,invoke:native?invoke:()=>{throw Error('IPC prohibido en navegador');}}:k==='./red.service'?{RedService:class{}}:k.includes('id-seguro')?cargar('src/app/models/id-seguro.ts'):k.includes('/demo')?cargar('src/app/models/demo.ts'):(()=>{throw Error(k)})()};vm.runInNewContext(t.outputText,sandbox,{filename});modules[rel]=m.exports;return m.exports;}
 return cargar('src/app/services/productos.service.ts').ProductosService;
}
const key='clave-de-red';const conexion={ip:'192.168.1.1',puerto:8765,clave:key,url:'http://192.168.1.1:8765/#clave='+key};
function redMock(nativo){return {conexion:signal(nativo?conexion:null),interfaces:signal([]),ip:signal(''),puerto:signal(8765),conectar(){}};}
(async()=>{
 const Host=loader(true,redMock(true)),host=new Host();await host.iniciar();await host.login('a','correcta');assert(host.admin());
 const producto={id:'p',nombre:'Memoria',sku:'P-1',categoria:'RAM',ubicacion:'A',precio:100,stock:10,stockMinimo:1,activo:true,descripcion:'',fechaCreacion:'2026-11-29T00:00:00Z',fechaActualizacion:'2026-11-29T00:00:00Z'};await host.crear(producto);
 function crearWeb(){const storage=new Map(),loc={hash:'#clave='+key,pathname:'/escritorio/'};const red=redMock(false);const Clase=loader(false,red,{location:loc,history:{replaceState(_s,_t,url){loc.hash=url.slice(url.indexOf('#'));}},navigator:{userAgent:'Prueba PC'},sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(_url,req)=>{if(offline)throw Error('Offline');if(req.headers['X-Inventar-Key']!==key)return {status:401,json:async()=>({ok:false,error:'Clave inválida'})};try{const solicitud=JSON.parse(req.body);const datos=await host.procesarRed(solicitud,'192.168.1.8');if(perderRespuesta&&solicitud.accion==='webOperacion'){perderRespuesta=false;throw Object.assign(Error('Respuesta perdida'),{transporte:true});}return {status:200,json:async()=>json({ok:true,datos})};}catch(e){if(e.transporte)throw e;return {status:200,json:async()=>({ok:false,error:e.message??String(e)})};}}});return new Clase();}
 const admin=crearWeb(),op=crearWeb();await Promise.all([admin.iniciar(),op.iniciar()]);assert.equal(admin.productos().length,0);assert.equal(op.productos().length,0);assert.equal(admin.usuarios().length,3);await assert.rejects(admin.login('b','mal'),/incorrecta/);
 await admin.login('b','correcta');await op.login('o','correcta');assert(admin.admin());assert(!op.admin());assert.equal(admin.productos()[0].stock,10);assert(host.admin());assert.equal(host.sesion().id,'a');assert(!JSON.stringify(admin.estado()).includes('privada'));assert.equal(op.conexiones().length,0);assert.equal(op.red.conexion(),null);
 await admin.actualizarWeb();assert.equal(admin.conexiones().length,2);assert(admin.conexiones().every(c=>c.cliente==='escritorio'&&!sesiones.has(c.token)));
 const mov=(tipo,cantidad)=>({productoId:'p',tipo,cantidad,referencia:'',nota:''});
 await Promise.all([op.registrarMovimiento(mov('entrada',5)),host.registrarMovimiento(mov('salida',3))]);assert.equal(disco.productos[0].stock,12);assert.equal(disco.movimientos.find(m=>m.cantidad===5).usuario,'Operador');assert.equal(disco.movimientos.find(m=>m.cantidad===-3).usuario,'Admin anfitrión');assert.equal(host.sesion().id,'a');
 await assert.rejects(op.eliminarVarios(['p']),/administrador/i);await assert.rejects(op.crearCopia(),/administrador/i);await assert.rejects(op.guardarPreferencias({tema:'oscuro'}),/administrador/i);await assert.rejects(op.registrarMovimiento(mov('ajuste',0)),/administrador/i);
 const opToken=op.token;await assert.rejects(host.procesarRed({accion:'webOperacion',token:opToken,metodo:'datos_guardar',args:[{}],operacionId:crypto.randomUUID()}),/no permitida/);
 await assert.rejects(admin.vaciarInventario(),/cambió/);await admin.actualizarWeb();assert.equal(admin.productos()[0].stock,12);
 await admin.guardarPreferencias({tema:'oscuro'});await op.actualizarWeb();assert.equal(op.preferencias().tema,'oscuro');assert.equal(host.preferencias().tema,'oscuro');await op.guardarPreferencias({sidebar:true});assert.equal(op.preferencias().sidebar,true);assert.equal(host.preferencias().sidebar,false);
 const mobile=await host.procesarRed({accion:'login',id:'b',clave:'correcta',dispositivo:'a'.repeat(32)},'192.168.1.9');await assert.rejects(host.procesarRed({accion:'webEstado',token:mobile.token}),/lector móvil/);assert.equal(host.sesion().id,'a');
 const filas=op.filasConteo('A');filas[0].cantidad=8;const conteo=await op.enviarConteo('A',filas);assert.equal(host.productos()[0].stock,12);await admin.actualizarWeb();assert.equal(admin.conteos()[0].estado,'pendiente');await assert.rejects(op.resolverConteo(conteo.id,true),/administrador/i);await admin.resolverConteo(conteo.id,true);assert.equal(host.productos()[0].stock,8);assert.equal(disco.movimientos[0].usuario,'Admin remoto');
 await admin.crearCopia();assert.equal(copias,1);const antes=escrituras;fallar=true;await assert.rejects(op.registrarMovimiento(mov('entrada',5)),/Disco lleno/);fallar=false;assert.equal(escrituras,antes);assert.equal(host.productos()[0].stock,8);
 await admin.actualizarWeb();await admin.desconectarDispositivo(admin.conexiones().find(c=>c.usuario.id==='o').token);await assert.rejects(op.actualizarWeb(),/SESION/);assert.equal(op.sesion(),null);assert.equal(op.productos().length,0);assert.equal(op.conexiones().length,0);
 await host.logout();await host.login('a','correcta');await admin.actualizarWeb();assert(admin.admin());assert(sesiones.has(tokenActualLocal));
 // Offline is a failed request, not a successful write; no automatic retry.
 offline=true;await assert.rejects(admin.registrarMovimiento(mov('entrada',1)),/Sin conexión/);assert.equal(escrituras,antes);offline=false;await admin.actualizarWeb();assert.equal(admin.webError(),'');
 // El anfitrión guardó la operación, pero la respuesta se perdió: repetirla no duplica el stock.
 perderRespuesta=true;await assert.rejects(admin.registrarMovimiento(mov('entrada',2)),/Sin conexión/);assert.equal(disco.productos[0].stock,10);const trasPerdida=escrituras;await admin.registrarMovimiento(mov('entrada',2));assert.equal(escrituras,trasPerdida);assert.equal(disco.productos[0].stock,10);
 // The restored state is visible on every authenticated client; all other sessions are revoked.
 restauracion=copiar(disco);restauracion.productos[0].stock=3;await admin.restaurarCopia('backup-1.json');assert.equal(host.productos()[0].stock,3);assert.equal(admin.productos()[0].stock,3);assert.equal(host.sesion(),null);assert(admin.admin());assert.equal(host.conexiones().length,1);await assert.rejects(host.procesarRed({accion:'sesion',token:mobile.token}),/SESION/);
 await admin.logout();assert.equal(admin.productos().length,0);assert.equal(admin.sesion(),null);
 console.log('OK: dos clientes Angular reales (IPC/fetch simulados), datos privados, sesiones separadas, permisos, operaciones concurrentes, conteo, respaldos, revocación, tema, restauración, conexión perdida y logout.');
})().catch(e=>{console.error(e);process.exitCode=1});
