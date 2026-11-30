const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const codigo=fs.readFileSync(path.join(__dirname,'../src-tauri/red/elegir-cliente.js'),'utf8');
const casos=[
 ['Windows',{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',maxTouchPoints:0},'/escritorio/'],
 ['Windows táctil',{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',maxTouchPoints:10},'/escritorio/'],
 ['Linux',{userAgent:'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0',maxTouchPoints:0},'/escritorio/'],
 ['macOS',{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1',maxTouchPoints:0},'/escritorio/'],
 ['Android',{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile',maxTouchPoints:5},'/movil'],
 ['iPhone',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile',maxTouchPoints:5},'/movil'],
 ['iPad modo escritorio',{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1',maxTouchPoints:5},'/movil'],
 ['UA reducido móvil',{userAgent:'Mozilla/5.0',userAgentData:{mobile:true}},'/movil']
];
for(const [nombre,navigator,ruta] of casos){let destino;const documento={documentElement:{dataset:{}}};vm.runInNewContext(codigo,{navigator,document:documento,localStorage:{getItem:()=> 'oscuro'},location:{hash:'#clave=abc',replace:v=>destino=v}});assert.equal(destino,ruta+'#clave=abc',nombre);assert.equal(documento.documentElement.dataset.tema,'oscuro');}
console.log('OK: 8 perfiles de dispositivo, URL y clave preservadas, caché visual del tema.');
