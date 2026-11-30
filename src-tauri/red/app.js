'use strict';
const $=id=>document.getElementById(id);
const pantallas=['acceso','inicio','lectura','detalle','consulta','resultado','pendiente','transferencia','mis'];
let clave='',tipo='entrada',producto=null,modo='nuevo',codigo='',ocupado=false,pendiente=null,epoca='';
const get=k=>{try{return sessionStorage.getItem(k)}catch{return null}};
const set=(k,v)=>{try{v===null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v)}catch{}};
try{const frag=new URLSearchParams(location.hash.slice(1)).get('clave');clave=frag||get('inventar-clave')||'';if(frag){set('inventar-clave',clave);history.replaceState(null,'',location.pathname)};pendiente=JSON.parse(get('inventar-pendiente')||'null')}catch{}
// Solo un identificador aleatorio del navegador, nunca inventario ni movimientos.
let dispositivo; try { dispositivo=localStorage.getItem('inventar-dispositivo'); } catch {}
if(!/^[a-f0-9]{32}$/i.test(dispositivo||'')){dispositivo=get('inventar-dispositivo')||idOperacion();try{localStorage.setItem('inventar-dispositivo',dispositivo)}catch{}set('inventar-dispositivo',dispositivo)}
function pantalla(id){pantallas.forEach(n=>$(n).hidden=n!==id);mensaje('');window.scrollTo(0,0)}
function mensaje(t){$('mensaje').textContent=t}
function inicio(){pantalla(clave?(pendiente?'pendiente':'inicio'):'acceso')}
function bloqueo(v){ocupado=v;document.querySelectorAll('button').forEach(b=>b.disabled=v)}
async function api(datos){
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Inventar-Key':clave},body:JSON.stringify(datos),cache:'no-store'});
  const j=await r.json();
  if(r.status===401){clave='';set('inventar-clave',null);pantalla('acceso');throw new Error(j.error)}
  if(r.status>=500)throw new Error(j.error||'Servidor no disponible.');
  if(!j.ok){const e=new Error(j.error||'Operación rechazada.');e.definitivo=true;throw e}
  return j.datos;
}
// El escritorio es la única fuente del tema. La consulta no modifica el inventario.
let consultaTemaActiva=false;
async function sincronizarTema(){
  if(!clave||ocupado||document.hidden||consultaTemaActiva)return;
  const claveActual=clave;
  consultaTemaActiva=true;
  try{
    const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Inventar-Key':claveActual},body:JSON.stringify({accion:'tema'}),cache:'no-store'});
    if(!r.ok)return;
    const j=await r.json();
    if(clave!==claveActual||!j.ok)return;
    const tema=j.datos?.tema;
    if(tema==='claro'||tema==='oscuro')document.documentElement.dataset.tema=tema;
  }catch{/* Mantener el último tema si se pierde la conexión. */}
  finally{consultaTemaActiva=false}
}
$('acceso-form').addEventListener('submit',e=>{e.preventDefault();clave=$('clave').value.trim();set('inventar-clave',clave);$('clave').value='';inicio();void sincronizarTema()});

function cambiarClave(){clave='';set('inventar-clave',null);pantalla('acceso')}
$('desconectar').onclick=cambiarClave;$('cambiar-pendiente').onclick=cambiarClave;
function comenzar(t){tipo=t;$('tipo').textContent=({consulta:'VER PRODUCTO',entrada:'ENTRADA',salida:'SALIDA',transferencia:'TRANSFERIR'})[t];$('codigo').value='';pantalla('lectura');$('foto').value='';$('foto').click()}
$('ver-producto').onclick=()=>comenzar('consulta');$('consulta-otro').onclick=()=>comenzar('consulta');
$('transferir').onclick=()=>comenzar('transferencia');$('mis-movimientos').onclick=()=>void misMovimientos();$('mis-refrescar').onclick=()=>void misMovimientos();
$('entrada').onclick=()=>comenzar('entrada');$('salida').onclick=()=>comenzar('salida');$('camara').onclick=()=>{$('foto').value='';$('foto').click()};
document.querySelectorAll('.volver').forEach(b=>b.onclick=inicio);
async function leerFoto(file){
  if(!file)return;
  bloqueo(true);mensaje('Leyendo código de barras…');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await new Promise((res,rej)=>{if(img.complete&&img.naturalWidth)res();else{img.onload=res;img.onerror=rej}});
    let resultado='';
    if('BarcodeDetector' in window){try{const det=new BarcodeDetector();const codigos=await det.detect(img);resultado=codigos[0]?.rawValue||''}catch{}}
    if(!resultado){if(!window.ZXingBrowser)throw new Error('El lector ZXing no está disponible.');const reader=new ZXingBrowser.BrowserMultiFormatOneDReader();resultado=(await reader.decodeFromImageElement(img)).getText()}
    $('codigo').value=resultado;bloqueo(false);await buscar();
  }catch{mensaje('No se reconoció el código. Toma otra foto enfocada, con buena luz, o introdúcelo manualmente.')}
  finally{URL.revokeObjectURL(url);bloqueo(false)}
}
$('foto').onchange=()=>void leerFoto($('foto').files[0]);
$('codigo-form').onsubmit=e=>{e.preventDefault();void buscar()};
function opciones(el,items,primero){el.replaceChildren();if(primero!==null)el.append(new Option(primero,''));items.forEach(v=>el.append(new Option(v,v)))}
async function buscar(){
  if(ocupado)return;codigo=$('codigo').value.trim();if(!codigo){mensaje('Introduce un código.');return}
  bloqueo(true);mensaje('Consultando inventario…');
  try{
    if(tipo==='consulta'){
      const r=await api({accion:'consultar',codigo});
      if(!r.producto){mensaje('No existe un producto con este código.');return}
      mostrarConsulta(r);return;
    }
    const r=await api({accion:'buscar',codigo});producto=r.producto;epoca=r.epoca;
    if(tipo==='transferencia'){
      if(!producto||!producto.activo){mensaje('El producto no existe o está inactivo.');return}
      const destinos=r.ubicaciones.filter(u=>u!==producto.ubicacion);
      if(!destinos.length){mensaje('No hay otra ubicación activa disponible.');return}
      $('transfer-nombre').textContent=producto.nombre;$('transfer-stock').textContent=producto.stock;$('transfer-origen').textContent='Origen: '+(producto.ubicacion||'Sin ubicación');
      opciones($('transfer-destino'),destinos,'Seleccionar destino');pantalla('transferencia');return;
    }
    if(!producto&&tipo==='salida'){mensaje('No existe un producto con este código. Regístralo mediante una entrada.');return}
    if(producto&&!producto.activo){mensaje('El producto está inactivo. Actívalo en la computadora.');return}
    if(producto&&tipo==='salida'&&producto.stock===0){mensaje('No hay existencias disponibles para la salida.');return}
    $('mov-form').reset();$('detalle-tipo').textContent=tipo==='entrada'?'ENTRADA':'SALIDA';$('detalle-titulo').textContent=producto?producto.nombre:'Registrar producto';$('detalle-info').textContent='Código leído: '+codigo;
    $('existente').hidden=!producto;$('modo').hidden=!!producto;
    if(producto){$('stock').textContent=producto.stock;$('sku-actual').textContent='SKU: '+producto.sku;seleccionarModo('existente')}
    else{opciones($('categoria'),r.categorias,'Seleccionar categoría');opciones($('ubicacion'),r.ubicaciones,'Sin ubicación');$('sku').value=codigo;seleccionarModo('nuevo')}
    $('cantidad').value='1';pantalla('detalle');
  }catch(e){mensaje(e.message||'No se pudo conectar con Inventar-IO.')}finally{bloqueo(false)}
}
const moneda=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
function fecha(v){if(!v)return 'Sin registro';const d=new Date(v);return Number.isNaN(d.getTime())?'Sin registro':d.toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'})}
function texto(v){return v===null||v===undefined||v===''?'Sin registro':String(v)}
function mostrarConsulta(r){
  const p=r.producto;
  $('consulta-nombre').textContent=p.nombre;
  $('consulta-codigo').textContent='Código leído: '+codigo;
  $('consulta-stock').textContent=p.stock;
  $('consulta-estado').textContent=!p.activo?'Inactivo':p.stock===0?'Sin stock':p.stock<=p.stockMinimo?'Stock bajo':'Disponible';
  $('consulta-valor').textContent=moneda.format(p.precio*p.stock);
  $('consulta-precio').textContent=moneda.format(p.precio)+' por unidad';
  const campos=[['SKU',p.sku],['Código de barras',p.codigoBarras||'Sin código vinculado'],['Categoría',p.categoria],['Ubicación',p.ubicacion||'Sin ubicación'],['Precio unitario',moneda.format(p.precio)],['Stock mínimo',p.stockMinimo],['Activo',p.activo?'Sí':'No'],['Fecha de registro',fecha(p.fechaCreacion)],['Última actualización',fecha(p.fechaActualizacion)]];
  const datos=$('consulta-datos');datos.replaceChildren();
  for(const [nombre,valor] of campos){const fila=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=nombre;dd.textContent=texto(valor);fila.append(dt,dd);datos.append(fila)}
  $('consulta-descripcion').textContent=p.descripcion||'Sin descripción.';
  const lista=$('consulta-movimientos');lista.replaceChildren();
  $('consulta-total').textContent=`Mostrando ${r.movimientos.length} de ${r.totalMovimientos} movimientos registrados.`;
  if(!r.movimientos.length){const vacio=document.createElement('p');vacio.textContent='No hay movimientos registrados.';lista.append(vacio)}
  for(const m of r.movimientos){
    const fila=document.createElement('div'),cabecera=document.createElement('div'),nombre=document.createElement('strong'),cantidad=document.createElement('strong'),meta=document.createElement('span'),detalle=document.createElement('span');
    cabecera.className='viewer-movement-head';meta.className=detalle.className='viewer-movement-meta';
    nombre.textContent=m.destino?'Transferencia':(({entrada:'Entrada',salida:'Salida',ajuste:'Ajuste'})[m.tipo]||texto(m.tipo));
    cantidad.textContent=(m.cantidad>0?'+':'')+m.cantidad;
    meta.textContent=fecha(m.fecha)+' · '+texto(m.usuario);
    detalle.textContent=m.destino?`${m.origen||'Sin ubicación'} → ${m.destino} · ${m.stockResultante} u.`:`Stock: ${m.stockAnterior} → ${m.stockResultante}${m.referencia?' · '+m.referencia:''}`;
    cabecera.append(nombre,cantidad);fila.append(cabecera,meta,detalle);lista.append(fila);
  }
  graficaStock(r.historial||[],p.stock);pantalla('consulta');
}
function seleccionarModo(m){modo=m;$('nuevo').hidden=m!=='nuevo';$('vincular').hidden=m!=='vincular';$('modo-nuevo').classList.toggle('active',m==='nuevo');$('modo-vincular').classList.toggle('active',m==='vincular');['nombre','sku','categoria','precio','minimo'].forEach(id=>$(id).required=m==='nuevo');$('sku-vinculo').required=m==='vincular';document.querySelectorAll('#nuevo input,#nuevo select,#nuevo textarea').forEach(el=>el.disabled=m!=='nuevo');$('sku-vinculo').disabled=m!=='vincular';if(producto&&tipo==='salida')$('cantidad').max=String(producto.stock);else $('cantidad').removeAttribute('max')}
$('modo-nuevo').onclick=()=>seleccionarModo('nuevo');$('modo-vincular').onclick=()=>seleccionarModo('vincular');
function idOperacion(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
$('mov-form').onsubmit=e=>{
  e.preventDefault();if(ocupado||pendiente||tipo==='consulta')return;
  const d={accion:'guardar',operacionId:idOperacion(),dispositivo,epoca,codigo,tipo,modo,cantidad:Number($('cantidad').value)};
  if(modo==='existente')d.productoId=producto.id;
  if(modo==='vincular')d.sku=$('sku-vinculo').value.trim();
  if(modo==='nuevo')Object.assign(d,{nombre:$('nombre').value.trim(),sku:$('sku').value.trim(),categoria:$('categoria').value,ubicacion:$('ubicacion').value,precio:Number($('precio').value),stockMinimo:Number($('minimo').value),descripcion:$('descripcion').value.trim()});
  pendiente=d;set('inventar-pendiente',JSON.stringify(d));void confirmar();
};
async function confirmar(){
  if(!pendiente||ocupado)return;bloqueo(true);mensaje('Guardando movimiento…');
  try{const r=await api(pendiente);pendiente=null;set('inventar-pendiente',null);$('resultado-nombre').textContent=r.nombre;$('resultado-stock').textContent=r.stock;$('resultado-info').textContent=r.destino?'Transferido a '+r.destino+' · Existencias sin cambios':'Existencias resultantes';pantalla('resultado')}
  catch(e){if(e.definitivo){pendiente=null;set('inventar-pendiente',null);pantalla('inicio')}else if(clave)pantalla('pendiente');mensaje(e.message||'Conexión interrumpida. Reintenta la misma operación.')}
  finally{bloqueo(false)}
}
$('transfer-form').onsubmit=e=>{e.preventDefault();if(ocupado||pendiente||!producto||!$('transfer-destino').value)return;pendiente={accion:'guardar',operacionId:idOperacion(),dispositivo,epoca,codigo,tipo:'transferencia',productoId:producto.id,stockEsperado:producto.stock,origen:producto.ubicacion,destino:$('transfer-destino').value};set('inventar-pendiente',JSON.stringify(pendiente));void confirmar()};
async function misMovimientos(){
  if(ocupado)return;bloqueo(true);pantalla('mis');mensaje('Consultando movimientos…');
  try{const r=await api({accion:'misMovimientos',dispositivo});const lista=$('mis-lista');lista.replaceChildren();$('mis-total').textContent=`Mostrando ${r.movimientos.length} de ${r.total} movimientos de este navegador desde la actualización.`;
    if(!r.movimientos.length){const p=document.createElement('p');p.textContent='Todavía no hay movimientos de este dispositivo.';lista.append(p)}
    for(const m of r.movimientos){const fila=document.createElement('div'),head=document.createElement('div'),n=document.createElement('strong'),q=document.createElement('strong'),meta=document.createElement('span'),detalle=document.createElement('span');head.className='viewer-movement-head';meta.className=detalle.className='viewer-movement-meta';n.textContent=m.productoNombre;q.textContent=m.destino?'⇄':(m.cantidad>0?'+':'')+m.cantidad;meta.textContent=fecha(m.fecha)+' · '+m.usuario;detalle.textContent=m.destino?`${m.origen||'Sin ubicación'} → ${m.destino}`:`${({entrada:'Entrada',salida:'Salida',ajuste:'Ajuste'})[m.tipo]||m.tipo} · Stock: ${m.stockAnterior} → ${m.stockResultante}`;head.append(n,q);fila.append(head,meta,detalle);lista.append(fila)}mensaje('');
  }catch(e){mensaje(e.message||'No fue posible consultar los movimientos.')}finally{bloqueo(false)}
}
function graficaStock(historial,actual){
  const svg=$('grafica-stock');svg.replaceChildren();const ns='http://www.w3.org/2000/svg';
  const add=(tag,attrs,txt)=>{const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));if(txt!==undefined)el.textContent=txt;svg.append(el);return el};
  if(!historial.length){svg.setAttribute('hidden','');$('grafica-nota').textContent='No hay movimientos registrados. Stock actual: '+actual;$('grafica-fechas').textContent='';return}
  svg.removeAttribute('hidden');const valores=[historial[0].anterior,...historial.map(m=>m.stock)],max=Math.max(1,...valores),x=i=>40+i/(valores.length-1)*266,y=v=>140-v/max*122;
  for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);add('line',{x1:40,y1:yy,x2:306,y2:yy,class:'chart-grid'});add('text',{x:34,y:yy+4,'text-anchor':'end',class:'chart-label'},String(Math.round(v*100)/100))}
  let d=`M${x(0)} ${y(valores[0])}`;for(let i=1;i<valores.length;i++)d+=` H${x(i)} V${y(valores[i])}`;
  add('path',{d,fill:'none',class:'chart-line','stroke-width':2.5,'stroke-linejoin':'round'});add('circle',{cx:x(valores.length-1),cy:y(valores[valores.length-1]),r:4,class:'chart-dot'});
  $('grafica-nota').textContent=`Últimos ${historial.length} movimientos, en orden cronológico. Eje horizontal: secuencia de movimientos.`;$('grafica-fechas').textContent=fecha(historial[0].fecha)+' — '+fecha(historial[historial.length-1].fecha)+' · Stock actual: '+actual;
}
$('reintentar').onclick=()=>void confirmar();inicio();
void sincronizarTema();
setInterval(()=>void sincronizarTema(),3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sincronizarTema()});
window.addEventListener('focus',()=>void sincronizarTema());

