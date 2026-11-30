'use strict';
const $=id=>document.getElementById(id);
try{const tema=localStorage.getItem('inventar-io.tema-visual');if(tema==='claro'||tema==='oscuro')document.documentElement.dataset.tema=tema;}catch{}
const pantallas=['carga-inicial','acceso','inicio','lectura','detalle','consulta','resultado','pendiente','transferencia','mis','login','conteo'];
let clave='',tipo='entrada',producto=null,modo='nuevo',codigo='',ocupado=false,pendiente=null,epoca='';
const get=k=>{try{return sessionStorage.getItem(k)}catch{return null}};
const set=(k,v)=>{try{v===null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v)}catch{}};
try{const frag=new URLSearchParams(location.hash.slice(1)).get('clave');clave=frag||get('inventar-clave')||'';if(frag){set('inventar-clave',clave);history.replaceState(null,'',location.pathname)};pendiente=JSON.parse(get('inventar-pendiente')||'null')}catch{}
// Solo un identificador aleatorio del navegador, nunca inventario ni movimientos.
let dispositivo; try { dispositivo=localStorage.getItem('inventar-dispositivo'); } catch {}
if(!/^[a-f0-9]{32}$/i.test(dispositivo||'')){dispositivo=get('inventar-dispositivo')||idOperacion();try{localStorage.setItem('inventar-dispositivo',dispositivo)}catch{}set('inventar-dispositivo',dispositivo)}
function pantalla(id){pantallas.forEach(n=>$(n).hidden=n!==id);mensaje('');window.scrollTo(0,0)}
function mensaje(t){$('mensaje').textContent=t}
function inicio(){if(!clave){pantalla('acceso');return}if(!token){pantalla('login');void cargarUsuarios();return}pantalla(pendiente?'pendiente':'inicio');}
let timerCarga=null;
function rotarCarga(id,mensajes){
  const el=$(id);let i=0;el.textContent=mensajes[0];
  const timer=setInterval(()=>{el.textContent=mensajes[++i%mensajes.length]},950);
  return ()=>clearInterval(timer);
}
function bloqueo(v,mensajes=['Cargando…','Preparando la información…','Consultando Inventar-IO…']){
  if(timerCarga){timerCarga();timerCarga=null;}
  ocupado=v;$('carga-operacion').hidden=!v;
  if(v)timerCarga=rotarCarga('texto-carga-operacion',mensajes);
  document.querySelector('main').setAttribute('aria-busy',String(v));document.querySelectorAll('button').forEach(b=>b.disabled=v)
}
let token=get('inventar-sesion')||'', usuariosLogin=[], usuarioMovil=null, formatoFecha='dd/MM/yyyy', formatoHora='24 horas';
function limpiarSesion(){token='';usuarioMovil=null;set('inventar-sesion',null);$('usuario-movil').textContent='';}
function actualizarUsuario(u){usuarioMovil=u;$('usuario-movil').textContent=u.nombre+' · '+u.rol;}
async function api(datos){
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Inventar-Key':clave},body:JSON.stringify({...datos,token}),cache:'no-store'});
  const j=await r.json();
  if(r.status===401){limpiarSesion();clave='';set('inventar-clave',null);pantalla('acceso');throw new Error(j.error)}
  if(r.status>=500)throw new Error(j.error||'Servidor no disponible.');
  if(!j.ok){const e=new Error(j.error||'Operación rechazada.');if(String(j.error).startsWith('SESION:')){limpiarSesion();pantalla('login');void cargarUsuarios();e.sesion=true;}else e.definitivo=true;throw e}
  return j.datos;
}
// El escritorio es la única fuente del tema. La consulta no modifica el inventario.
let consultaTemaActiva=false, logoRevision=null;
async function sincronizarTema(){
  if(!clave||ocupado||document.hidden||consultaTemaActiva)return;
  const claveActual=clave;
  consultaTemaActiva=true;
  try{
    const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Inventar-Key':claveActual},body:JSON.stringify({accion:'tema',logoRevision}),cache:'no-store'});
    if(!r.ok)return;
    const j=await r.json();
    if(clave!==claveActual||!j.ok)return;
    const tema=j.datos?.tema;
    if(tema==='claro'||tema==='oscuro'){document.documentElement.dataset.tema=tema;try{localStorage.setItem('inventar-io.tema-visual',tema)}catch{}}
    const p=j.datos;$('empresa-movil').textContent=p.empresa||'Inventar-IO';const logo=$('logo-movil');if(Object.hasOwn(p,'logo')){if(typeof p.logo==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(p.logo)){if(logo.getAttribute('src')!==p.logo)logo.src=p.logo;logo.hidden=false;}else{logo.hidden=true;logo.removeAttribute('src');}document.querySelector('header .logo').hidden=!logo.hidden;}logoRevision=p.logoRevision;formatoFecha=p.fecha||'dd/MM/yyyy';formatoHora=p.hora||'24 horas';
    if(token)try{const ses=await api({accion:'sesion'});actualizarUsuario(ses.usuario);}catch(e){if(e.sesion)mensaje('Sesión cerrada. Identifícate nuevamente.');}
  }catch{/* Mantener el último tema si se pierde la conexión. */}
  finally{consultaTemaActiva=false}
}
$('acceso-form').addEventListener('submit',e=>{e.preventDefault();clave=$('clave').value.trim();set('inventar-clave',clave);$('clave').value='';inicio();void sincronizarTema()});

// Confirmaciones propias de la página: abrir/cancelar nunca ejecuta la acción.
let accionConfirmada=null, confirmando=false;
function pedirConfirmacion(titulo,descripcion,aceptar,accion){
  if(confirmando||$('confirmacion-movil').open)return;
  accionConfirmada=accion;$('confirmacion-titulo').textContent=titulo;$('confirmacion-texto').textContent=descripcion;$('confirmacion-aceptar').textContent=aceptar;$('confirmacion-aceptar').hidden=false;$('confirmacion-error').hidden=true;$('confirmacion-cancelar').textContent='Cancelar';$('confirmacion-movil').showModal();
}
function cancelarConfirmacion(){if(confirmando)return;accionConfirmada=null;$('confirmacion-movil').close();}
$('confirmacion-cancelar').onclick=cancelarConfirmacion;$('confirmacion-movil').addEventListener('cancel',e=>{e.preventDefault();cancelarConfirmacion()});
$('confirmacion-aceptar').onclick=async()=>{
  if(confirmando||!accionConfirmada)return;
  const accion=accionConfirmada;accionConfirmada=null;confirmando=true;$('confirmacion-aceptar').disabled=$('confirmacion-cancelar').disabled=true;
  try{await accion();$('confirmacion-movil').close();}catch(e){$('confirmacion-error').textContent=e.message||String(e);$('confirmacion-error').hidden=false;$('confirmacion-aceptar').hidden=true;$('confirmacion-cancelar').textContent='Cerrar';}finally{confirmando=false;$('confirmacion-aceptar').disabled=$('confirmacion-cancelar').disabled=false;}
};
async function cerrarSesion(){if(token)await api({accion:'logout'});limpiarSesion();limpiarSelector();inicio();}
async function cambiarClave(){if(token)await api({accion:'logout'});limpiarSesion();limpiarSelector();clave='';set('inventar-clave',null);pantalla('acceso')}
$('desconectar').onclick=()=>pedirConfirmacion('Cerrar sesión','Se cerrará tu sesión actual. Podrás identificarte nuevamente con tu contraseña.','Cerrar sesión',cerrarSesion);
const pedirCambio=()=>pedirConfirmacion('Cambiar clave de red','Se cerrará la conexión actual. Necesitarás la clave de acceso a la red para volver a conectar.','Cambiar clave',cambiarClave);
$('cambiar-pendiente').onclick=pedirCambio;$('login-cambiar').onclick=pedirCambio;
const normalizarUsuario=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function cerrarCombo(enfocar=false){$('usuario-opciones').hidden=true;$('usuario-selector').setAttribute('aria-expanded','false');$('buscar-usuario').value='';if(enfocar)$('usuario-selector').focus();}
function limpiarSelector(){$('usuario-login').value='';$('usuario-seleccion').textContent='Selecciona un usuario';$('clave-login').value='';cerrarCombo();}
function elegirUsuario(u){$('usuario-login').value=u.id;const t=$('usuario-seleccion'),n=document.createElement('strong'),r=document.createElement('small');n.textContent=u.nombre;r.textContent=u.rol;t.replaceChildren(n,r);cerrarCombo();$('clave-login').value='';$('clave-login').focus();}
function filtrarUsuarios(){
  const q=normalizarUsuario($('buscar-usuario').value),lista=$('usuario-lista'),id=$('usuario-login').value;lista.replaceChildren();
  const usuarios=usuariosLogin.filter(u=>normalizarUsuario(u.nombre+' '+u.rol).includes(q));
  for(const u of usuarios){const b=document.createElement('button'),a=document.createElement('span'),t=document.createElement('span'),n=document.createElement('strong'),r=document.createElement('small');b.type='button';b.className='user-option';b.classList.toggle('current',u.id===id);b.setAttribute('aria-pressed',String(u.id===id));a.className='option-avatar';a.textContent=u.nombre.slice(0,1).toUpperCase();t.className='option-text';n.textContent=u.nombre;r.textContent=u.rol;t.append(n,r);b.append(a,t);if(u.id===id){const c=document.createElement('span');c.textContent='✓';b.append(c)}b.onclick=()=>elegirUsuario(u);lista.append(b);}
  if(!usuarios.length){const p=document.createElement('p');p.className='combo-empty';p.textContent='No se encontraron usuarios.';lista.append(p);}
}
let usuariosCargando=false;
async function cargarUsuarios(){if(usuariosCargando)return;usuariosCargando=true;$('usuarios-cargando').hidden=false;try{const r=await api({accion:'usuarios'});usuariosLogin=r.usuarios;if($('usuario-login').value&&!usuariosLogin.some(u=>u.id===$('usuario-login').value))limpiarSelector();filtrarUsuarios();}catch(e){mensaje(e.message);}finally{usuariosCargando=false;$('usuarios-cargando').hidden=true;}}
$('usuario-selector').onclick=()=>{if(ocupado||usuariosCargando)return;if(!$('usuario-opciones').hidden){cerrarCombo(true);return}$('buscar-usuario').value='';filtrarUsuarios();$('usuario-opciones').hidden=false;$('usuario-selector').setAttribute('aria-expanded','true');$('buscar-usuario').focus();};
$('usuario-combo').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cerrarCombo(true);return}if(e.key==='Enter'&&e.target===$('buscar-usuario')){e.preventDefault();return}if(!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();if($('usuario-opciones').hidden){$('usuario-selector').click();return}const opts=Array.from($('usuario-lista').querySelectorAll('button')),i=opts.indexOf(document.activeElement);if(!opts.length)return;if(e.key==='ArrowUp'&&i<=0){$('buscar-usuario').focus();return}opts[Math.min(opts.length-1,Math.max(0,i+(e.key==='ArrowDown'?1:-1)))].focus();});
document.addEventListener('click',e=>{if(!$('usuario-opciones').hidden&&!$('usuario-combo').contains(e.target))cerrarCombo()});
$('buscar-usuario').oninput=filtrarUsuarios;$('login-refrescar').onclick=()=>void cargarUsuarios();
$('login-form').onsubmit=async e=>{e.preventDefault();if(ocupado)return;if(!$('usuario-login').value){mensaje('Selecciona un usuario.');$('usuario-selector').focus();return}cerrarCombo();bloqueo(true,['Verificando credenciales…','Preparando tu sesión…']);try{const r=await api({accion:'login',id:$('usuario-login').value,clave:$('clave-login').value,dispositivo,agente:(/Macintosh/i.test(navigator.userAgent)&&navigator.maxTouchPoints>1?'iPadOS; ':'')+navigator.userAgent});token=r.token;set('inventar-sesion',token);actualizarUsuario(r.usuario);if(pendiente&&pendiente.usuarioId!==r.usuario.id){pendiente=null;set('inventar-pendiente',null);}limpiarSelector();inicio();}catch(e){mensaje(e.message);}finally{$('clave-login').value='';bloqueo(false);}};

function comenzar(t){tipo=t;$('tipo').textContent=({consulta:'VER PRODUCTO',entrada:'ENTRADA',salida:'SALIDA',transferencia:'TRANSFERIR'})[t];$('codigo').value='';pantalla('lectura');$('foto').value='';$('foto').click()}
$('ver-producto').onclick=()=>comenzar('consulta');$('consulta-otro').onclick=()=>comenzar('consulta');
$('transferir').onclick=()=>comenzar('transferencia');$('mis-movimientos').onclick=()=>void misMovimientos();$('mis-refrescar').onclick=()=>void misMovimientos();
$('entrada').onclick=()=>comenzar('entrada');$('salida').onclick=()=>comenzar('salida');$('camara').onclick=()=>{$('foto').value='';$('foto').click()};
document.querySelectorAll('.volver').forEach(b=>b.onclick=inicio);
async function leerFoto(file){
  if(!file)return;
  bloqueo(true,['Leyendo código de barras…','Analizando la imagen…','Buscando el código…']);mensaje('Leyendo código de barras…');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await new Promise((res,rej)=>{if(img.complete&&img.naturalWidth)res();else{img.onload=res;img.onerror=rej}});
    let resultado='';
    if('BarcodeDetector' in window){try{const det=new BarcodeDetector();const codigos=await det.detect(img);resultado=codigos[0]?.rawValue||''}catch{}}
    if(!resultado){if(!window.ZXingBrowser)throw new Error('El lector ZXing no está disponible.');const reader=new ZXingBrowser.BrowserMultiFormatOneDReader();resultado=(await reader.decodeFromImageElement(img)).getText()}
    if(tipo==='conteo'){pantalla('conteo');$('conteo-buscar').value=resultado;renderConteo();}else{$('codigo').value=resultado;bloqueo(false);await buscar();}
  }catch{mensaje('No se reconoció el código. Toma otra foto enfocada, con buena luz, o introdúcelo manualmente.')}
  finally{URL.revokeObjectURL(url);bloqueo(false)}
}
$('foto').onchange=()=>void leerFoto($('foto').files[0]);
$('codigo-form').onsubmit=e=>{e.preventDefault();void buscar()};
function opciones(el,items,primero){el.replaceChildren();if(primero!==null)el.append(new Option(primero,''));items.forEach(v=>el.append(new Option(v,v)))}
async function buscar(){
  if(ocupado)return;if(tipo==='conteo'){pantalla('conteo');$('conteo-buscar').value=$('codigo').value;renderConteo();return}codigo=$('codigo').value.trim();if(!codigo){mensaje('Introduce un código.');return}
  bloqueo(true,['Consultando inventario…','Buscando el código '+codigo+'…','Preparando la ficha del producto…']);mensaje('Consultando inventario…');
  try{
    if(tipo==='consulta'){
      const r=await api({accion:'consultar',codigo});
      if(!r.producto){mensaje('No existe un producto con este código.');return}
      $('texto-carga-operacion').textContent='Cargando '+r.producto.nombre+'…';mostrarConsulta(r);return;
    }
    const r=await api({accion:'buscar',codigo});producto=r.producto;epoca=r.epoca;if(producto)$('texto-carga-operacion').textContent='Cargando '+producto.nombre+'…';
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
function fecha(v){if(!v)return 'Sin registro';const d=new Date(v);if(Number.isNaN(d.getTime()))return 'Sin registro';const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=d.getFullYear();const f=formatoFecha==='yyyy-MM-dd'?`${yy}-${mm}-${dd}`:formatoFecha==='MM/dd/yyyy'?`${mm}/${dd}/${yy}`:`${dd}/${mm}/${yy}`;return f+' '+d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hour12:formatoHora==='12 horas'});}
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
  const d={accion:'guardar',usuarioId:usuarioMovil?.id,operacionId:idOperacion(),dispositivo,epoca,codigo,tipo,modo,cantidad:Number($('cantidad').value)};
  if(modo==='existente')d.productoId=producto.id;
  if(modo==='vincular')d.sku=$('sku-vinculo').value.trim();
  if(modo==='nuevo')Object.assign(d,{nombre:$('nombre').value.trim(),sku:$('sku').value.trim(),categoria:$('categoria').value,ubicacion:$('ubicacion').value,precio:Number($('precio').value),stockMinimo:Number($('minimo').value),descripcion:$('descripcion').value.trim()});
  pendiente=d;set('inventar-pendiente',JSON.stringify(d));void confirmar();
};
async function confirmar(){
  if(!pendiente||ocupado)return;bloqueo(true,['Guardando movimiento…','Actualizando existencias en disco…','Confirmando la operación…']);mensaje('Guardando movimiento…');
  try{const r=await api(pendiente);pendiente=null;set('inventar-pendiente',null);$('resultado-nombre').textContent=r.nombre;$('resultado-stock').textContent=r.stock;$('resultado-info').textContent=r.destino?'Transferido a '+r.destino+' · Existencias sin cambios':'Existencias resultantes';pantalla('resultado')}
  catch(e){if(e.sesion){pantalla('login')}else if(e.definitivo){pendiente=null;set('inventar-pendiente',null);pantalla('inicio')}else if(clave)pantalla('pendiente');mensaje(e.message||'Conexión interrumpida. Reintenta la misma operación.')}
  finally{bloqueo(false)}
}
$('transfer-form').onsubmit=e=>{e.preventDefault();if(ocupado||pendiente||!producto||!$('transfer-destino').value)return;pendiente={accion:'guardar',usuarioId:usuarioMovil?.id,operacionId:idOperacion(),dispositivo,epoca,codigo,tipo:'transferencia',productoId:producto.id,stockEsperado:producto.stock,origen:producto.ubicacion,destino:$('transfer-destino').value};set('inventar-pendiente',JSON.stringify(pendiente));void confirmar()};
async function misMovimientos(){
  if(ocupado)return;bloqueo(true,['Consultando movimientos…','Organizando el historial…']);pantalla('mis');mensaje('Consultando movimientos…');
  try{const r=await api({accion:'misMovimientos',dispositivo});const lista=$('mis-lista');lista.replaceChildren();$('mis-total').textContent=`Mostrando ${r.movimientos.length} de ${r.total} movimientos de este usuario en este navegador desde la actualización.`;
    if(!r.movimientos.length){const p=document.createElement('p');p.textContent='Todavía no hay movimientos de este usuario en este dispositivo.';lista.append(p)}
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
let filasConteo=[], ubicacionConteo='';
function renderConteo(){const lista=$('conteo-lista'),q=$('conteo-buscar').value.trim().toLowerCase();lista.replaceChildren();$('conteo-progreso').textContent=filasConteo.filter(f=>f.cantidad!==null&&Number.isSafeInteger(f.cantidad)&&f.cantidad>=0).length+' / '+filasConteo.length+' productos contados';for(const f of filasConteo.filter(x=>(x.nombre+' '+x.sku+' '+x.codigoBarras).toLowerCase().includes(q))){const l=document.createElement('label'),name=document.createElement('strong'),meta=document.createElement('small'),input=document.createElement('input');name.textContent=f.nombre;meta.textContent=f.sku+' · Stock registrado: '+f.stock;input.type='number';input.min='0';input.max='1000000000';input.step='1';input.value=f.cantidad===null?'':String(f.cantidad);input.oninput=()=>{f.cantidad=input.value===''?null:Number(input.value);$('conteo-progreso').textContent=filasConteo.filter(x=>x.cantidad!==null&&Number.isSafeInteger(x.cantidad)&&x.cantidad>=0).length+' / '+filasConteo.length+' productos contados';};l.append(name,meta,input);lista.append(l)}}
$('conteo-abrir').onclick=async()=>{if(ocupado)return;bloqueo(true,['Cargando ubicaciones…','Preparando el conteo físico…']);pantalla('conteo');$('conteo-datos').hidden=true;filasConteo=[];try{const r=await api({accion:'ubicacionesConteo'});opciones($('conteo-ubicacion'),r.ubicaciones,'Seleccionar ubicación');}catch(e){mensaje(e.message);}finally{bloqueo(false);}};
$('conteo-ubicacion').onchange=()=>{$('conteo-datos').hidden=true;filasConteo=[]};
$('conteo-iniciar').onclick=async()=>{if(ocupado)return;const u=$('conteo-ubicacion').value;if(!u){mensaje('Selecciona una ubicación.');return}bloqueo(true,['Cargando productos de '+u+'…','Preparando cantidades registradas…']);try{const r=await api({accion:'abrirConteo',ubicacion:u});filasConteo=r.filas;ubicacionConteo=u;$('conteo-buscar').value='';$('conteo-datos').hidden=!filasConteo.length;if(!filasConteo.length)mensaje('No hay productos activos en esta ubicación.');renderConteo();}catch(e){mensaje(e.message);}finally{bloqueo(false);}};
$('conteo-buscar').oninput=renderConteo;$('conteo-escanear').onclick=()=>{tipo='conteo';$('foto').value='';$('foto').click()};
$('conteo-form').onsubmit=async e=>{e.preventDefault();if(ocupado||!filasConteo.length)return;if(filasConteo.some(f=>f.cantidad===null||!Number.isSafeInteger(f.cantidad)||f.cantidad<0||f.cantidad>1000000000)){mensaje('Completa todas las cantidades.');return}bloqueo(true,['Guardando conteo físico…','Registrando la solicitud de aprobación…']);try{await api({accion:'enviarConteo',ubicacion:ubicacionConteo,filas:filasConteo.map(({id,stock,version,cantidad})=>({id,stock,version,cantidad}))});filasConteo=[];$('conteo-datos').hidden=true;mensaje('Conteo enviado para aprobación.');}catch(e){mensaje(e.message);}finally{bloqueo(false);}};
$('reintentar').onclick=()=>void confirmar();
async function arrancar(){await sincronizarTema();if(token&&clave){try{const r=await api({accion:'sesion'});actualizarUsuario(r.usuario);if(pendiente&&pendiente.usuarioId!==r.usuario.id){pendiente=null;set('inventar-pendiente',null);}}catch{limpiarSesion();}}inicio();}
const detenerArranque=rotarCarga('texto-carga-inicial',['Iniciando Inventar-IO…','Conectando con el servidor local…','Preparando la sesión…']);
void arrancar().finally(detenerArranque);
setInterval(()=>void sincronizarTema(),3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sincronizarTema()});
window.addEventListener('focus',()=>void sincronizarTema());

