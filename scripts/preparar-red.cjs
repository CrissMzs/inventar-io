const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const paquete = path.join(root,'node_modules','@zxing','browser');
const destino = path.join(root,'src-tauri','red');
const entrada = path.join(paquete,'umd','zxing-browser.min.js');
if (!fs.existsSync(entrada)) throw Error('Instala @zxing/browser@0.1.5 antes de preparar Red.');
fs.copyFileSync(entrada,path.join(destino,'zxing.js'));
for (const nombre of ['LICENSE','LICENSE.md','LICENSE.txt','NOTICE','NOTICE.txt']) {
  for (const [origen,prefijo] of [[paquete,'zxing-browser'],[path.join(root,'node_modules','@zxing','library'),'zxing-library']]) {
    if(fs.existsSync(path.join(origen,nombre)))fs.copyFileSync(path.join(origen,nombre),path.join(destino,prefijo+'-'+nombre));
  }
}
console.log('Lector ZXing copiado a src-tauri/red/zxing.js.');
