/* Ejecutar desde la raíz del proyecto, después de copiar el paquete. */
'use strict';
const fs=require('node:fs'), path=require('node:path'), ts=require('typescript'), postcss=require('postcss');
const root=path.resolve(__dirname,'..');
const relative=p=>path.relative(root,p).replaceAll('\\','/');
const file=p=>path.join(root,p);
const cambios=new Map();
const read=p=>cambios.get(p)??fs.readFileSync(p,'utf8');
const put=(p,s)=>{if(!fs.existsSync(p)||fs.readFileSync(p,'utf8')!==s)cambios.set(p,s)};
const walk=(d,ext)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name),ext):e.name.endsWith(ext)?[path.join(d,e.name)]:[]);
const fail=m=>{throw Error(m)};
function editar(s,edits){for(const e of edits.sort((a,b)=>b.start-a.start||b.end-a.end))s=s.slice(0,e.start)+e.text+s.slice(e.end);return s}
function ast(p,s){return ts.createSourceFile(p,s,ts.ScriptTarget.Latest,true)}
function visitar(n,fn){fn(n);n.forEachChild(x=>visitar(x,fn))}
const src=file('src');
// 1. Esperar almacenamiento antes de crear las vistas.
const config=file('src/app/app.config.ts');
if(!fs.existsSync(config))fail('No se encontró src/app/app.config.ts. Integra manualmente el inicializador indicado en LEEME.txt.');
let conf=read(config);
if(!conf.includes('inicializarInventarDisco')){
  const a=ast(config,conf), arrays=[];
  visitar(a,n=>{if(ts.isPropertyAssignment(n)&&n.name.getText(a)==='providers'&&ts.isArrayLiteralExpression(n.initializer))arrays.push(n.initializer)});
  if(arrays.length!==1)fail('No se pudo identificar un único arreglo providers de app.config.ts.');
  conf=editar(conf,[{start:arrays[0].getStart(a)+1,end:arrays[0].getStart(a)+1,text:'\n    inicializarInventarDisco(), '},{start:0,end:0,text:"import { inicializarInventarDisco } from './services/inicializar-disco';\n"}]);
  put(config,conf);
}
// 2. Convertir llamadas directas de los componentes que no venían en el paquete.
const mutaciones=new Set(['crear','actualizar','eliminar','eliminarVarios','registrarMovimiento','guardarUsuario','cambiarUsuario','eliminarUsuario','guardarCategoria','eliminarCategoria','guardarUbicacion','eliminarUbicacion','cargarDemo','guardarPreferencias','restaurarCopia','crearCopia','procesarRed']);
for(const p of walk(path.join(src,'app'),'.ts')){
  if(p.endsWith('.spec.ts')||relative(p).endsWith('/productos.service.ts'))continue;
  const s=read(p);if(!s.includes('ProductosService'))continue;
  const a=ast(p,s), servicios=new Set(), edits=[], metodos=new Set(), clasesConGuardia=new Set();
  visitar(a,n=>{
    if(ts.isPropertyDeclaration(n)||ts.isParameter(n)){
      if(n.type?.getText(a)==='ProductosService'||(n.initializer&&/\binject\s*\(\s*ProductosService\s*\)/.test(n.initializer.getText(a))))servicios.add(n.name.getText(a));
    }
  });
  visitar(a,n=>{
    if(!ts.isCallExpression(n)||!ts.isPropertyAccessExpression(n.expression))return;
    const o=n.expression.expression, nombre=n.expression.name.text;
    if(!mutaciones.has(nombre)||!ts.isPropertyAccessExpression(o)||o.expression.kind!==ts.SyntaxKind.ThisKeyword||!servicios.has(o.name.text))return;
    if(ts.isAwaitExpression(n.parent))return;
    let m=n.parent;while(m&&!ts.isFunctionLike(m))m=m.parent;
    if(!m||!ts.isMethodDeclaration(m)||m.asteriskToken)fail(`${relative(p)}: llamada a ${nombre} en función no reconocida; requiere adaptación manual a async/await.`);
    edits.push({start:n.getStart(a),end:n.getStart(a),text:'await '});metodos.add(m);
    // En el catálogo conocido, evita sobreescribir cambios móviles de una ficha abierta.
    if(nombre==='actualizar'&&n.arguments.length===1&&/productos\.component\.ts$/.test(p)&&s.includes('productoEditando')){
      edits.push({start:n.end-1,end:n.end-1,text:', this.productoEditando?.fechaActualizacion'});
    }
  });
  for(const m of metodos){
    if(!m.modifiers?.some(x=>x.kind===ts.SyntaxKind.AsyncKeyword))edits.push({start:m.name.getStart(a),end:m.name.getStart(a),text:'async '});
    if(m.type&&!/^Promise\s*</.test(m.type.getText(a)))edits.push({start:m.type.getStart(a),end:m.type.end,text:`Promise<${m.type.getText(a)}>`});
    // Evitar dobles envíos de formularios durante la escritura asíncrona.
    if(m.body&&m.type&&/^(void|Promise\s*<\s*void\s*>)$/.test(m.type.getText(a))&&ts.isClassDeclaration(m.parent)){
      const clase=m.parent, key=JSON.stringify(m.name.getText(a));
      if(!clase.members.some(x=>x.name?.getText(a)==='inventarOperacionesPendientes'))clasesConGuardia.add(clase);
      edits.push({start:m.body.getStart(a)+1,end:m.body.getStart(a)+1,text:`\n    if(this.inventarOperacionesPendientes.has(${key})) return; this.inventarOperacionesPendientes.add(${key}); try {`});
      edits.push({start:m.body.end-1,end:m.body.end-1,text:`\n    } finally { this.inventarOperacionesPendientes.delete(${key}); }\n`});
    }
  }
  for(const clase of clasesConGuardia){const pos=clase.members.pos;edits.push({start:pos,end:pos,text:'\n  private readonly inventarOperacionesPendientes = new Set<string>();\n'});}
  if(edits.length){const nuevo=editar(s,edits);if(ast(p,nuevo).parseDiagnostics.length)fail(`Error al adaptar ${relative(p)}`);put(p,nuevo)}
}
// 3. Registrar comandos nativos sin eliminar los demás plugins/comandos.
const lib=file('src-tauri/src/lib.rs');let rust=read(lib);
const comandos=['datos_abrir','datos_guardar','datos_info','datos_copia','datos_restaurar'];
if(!rust.includes('mod datos;'))rust='mod datos;\n'+rust;
if(!rust.includes('datos::DatosState::default()')){
  const b=/tauri::Builder::default\(\)/;if(!b.test(rust))fail('No se identificó tauri::Builder::default() en lib.rs.');
  rust=rust.replace(b,m=>m+'\n        .manage(datos::DatosState::default())');
}
if(!comandos.every(c=>rust.includes('datos::'+c))){
  if(comandos.some(c=>rust.includes('datos::'+c)))fail('Registro parcial de comandos datos en lib.rs.');
  const h=/tauri::generate_handler!\s*\[/;if(!h.test(rust))fail('No se encontró generate_handler! de la actualización Red previa.');
  rust=rust.replace(h,m=>m+'\n            '+comandos.map(c=>'datos::'+c+',').join('\n            '));
}
if(!rust.includes('red::red_tomar')||!rust.includes('red::red_responder'))fail('Falta integrar la actualización Red previa en lib.rs.');
put(lib,rust);
// 4. Tema global: sustituye solamente colores en declaraciones CSS, sin tocar selectores.
const variables=new Map();
const colorRE=/(?:#[\da-fA-F]{8}\b|#[\da-fA-F]{6}\b|#[\da-fA-F]{4}\b|#[\da-fA-F]{3}\b|\brgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*[\d.]+)?\s*\)|\bwhite\b|\bblack\b)/gi;
function parse(c){const lc=c.toLowerCase();if(lc==='white')return [255,255,255,1];if(lc==='black')return [0,0,0,1];if(lc.startsWith('#')){let h=lc.slice(1);if(h.length===3||h.length===4)h=[...h].map(v=>v+v).join('');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6),16)/255:1]}const m=lc.match(/[\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]??1]}
function token(c,prop){const [r,g,b,a]=parse(c);if(![r,g,b,a].every(Number.isFinite)||Math.max(r,g,b)-Math.min(r,g,b)>15)return c;const grey=Math.round((r+g+b)/3);if(a<1&&grey<20&&/^background/.test(prop))return c;let v=Math.max(16,Math.min(241,Math.round(238-.86*grey)));if(/^(color|fill|stroke)$/.test(prop)&&grey>=90&&grey<=165)v=Math.max(v,156);const k=`--io-${grey}-${Math.round(a*1000)}${/^(color|fill|stroke)$/.test(prop)?'-fg':''}`;variables.set(k,`rgba(${v},${v},${v},${a})`);return `var(${k}, ${c})`}
const theme=file('src/tema-inventar.css');
// Leer variables de ejecuciones previas; los valores CSS ya transformados se conservan.
if(fs.existsSync(theme))for(const m of fs.readFileSync(theme,'utf8').matchAll(/(--io-[\w-]+):\s*([^;]+);/g))variables.set(m[1],m[2]);
for(const p of walk(src,'.css')){
  if(p===theme)continue;const original=read(p), tree=postcss.parse(original,{from:p});
  tree.walkDecls(d=>{if(!/^(?:background(?:-color|-image)?|color|border(?:-[\w-]+)?|outline(?:-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|--[\w-]+)$/.test(d.prop)||d.value.includes('url('))return;
    // No volver a transformar los fallbacks de variables en una segunda ejecución.
    if(d.value.includes('var(--io-'))return;
    d.value=d.value.replace(colorRE,c=>token(c,d.prop));
  });put(p,tree.toString());
}
// Colores de SVG y gráficas definidos en TypeScript/HTML.
for(const p of walk(path.join(src,'app'),'.html')){
  let s=read(p);s=s.replace(/\b(fill|stroke)="(#[\da-fA-F]{3,8})"/g,(_,prop,c)=>`${prop}="${token(c,prop)}"`);put(p,s);
}
for(const rel of ['src/app/components/dashboard/dashboard.component.ts','src/app/components/reportes/reportes.component.ts']){
  const p=file(rel);let s=read(p);s=s.replace(/(colores\s*=\s*\[)([^\]]+)(\])/g,(_,a,b,c)=>a+b.replace(/'(#[\da-fA-F]{3,8})'/g,(_,color)=>`'${token(color,'stroke')}'`)+c);put(p,s);
}
put(theme,`:root[data-tema="oscuro"]{\n  color-scheme:dark;\n${[...variables].sort().map(([k,v])=>`  ${k}: ${v};`).join('\n')}\n  background:#161616; color:#e9e9e9;\n}\n:root[data-tema="oscuro"] body{background-color:#161616;color:#e9e9e9}\n`);
const global=file('src/styles.css');if(!fs.existsSync(global))fail('No se encontró src/styles.css. Añade tema-inventar.css como estilo global manualmente.');
let css=read(global);if(!css.includes('tema-inventar.css')){const charset=css.match(/^\s*@charset[^;]+;/);const pos=charset?.[0].length??0;css=css.slice(0,pos)+"\n@import './tema-inventar.css';\n"+css.slice(pos);put(global,css)}
// Todo el plan se valida antes de escribir; copia local de los originales modificados.
const backup=file('inventar-integracion-original-'+new Date().toISOString().replace(/[:.]/g,'-'));
for(const [p,s] of cambios){if(fs.existsSync(p)){const b=path.join(backup,relative(p));fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(p,b)}fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);console.log('Actualizado:',relative(p));}
console.log(`Integración completa. ${cambios.size} archivos. Originales del parche: ${backup} (no subir a Git).`);
