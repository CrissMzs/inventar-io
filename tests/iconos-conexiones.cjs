const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const archivo=path.join(__dirname,'../src/app/models/dispositivo-conexion.ts');
const r=ts.transpileModule(fs.readFileSync(archivo,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert(!r.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error));
const m={exports:{}};new Function('module','exports',r.outputText)(m,m.exports);
const {identificarDispositivo}=m.exports;
const casos=[
 ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)','movil','iphone'],
 ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)','movil','ipad'],
 ['iPadOS; Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)','escritorio','ipad'],
 ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)','escritorio','mac'],
 ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)','escritorio','windows'],
 ['Mozilla/5.0 (X11; Linux x86_64)','escritorio','linux'],
 ['Mozilla/5.0 (X11; CrOS x86_64)','escritorio','chromeos'],
 ['Mozilla/5.0 (Linux; Android 14; SM-S928B) Mobile','movil','samsung'],
 ['Mozilla/5.0 (Linux; Android 14; SM-F741B) Mobile','movil','flip'],
 ['Mozilla/5.0 (Linux; Android 15; SM-F761B) Mobile','movil','flip'],
 ['Mozilla/5.0 (Linux; Android 15; SM-F966B) Mobile','movil','fold'],
 ['Mozilla/5.0 (Linux; Android 14; SM-X710)','movil','tablet'],
 ['Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0 Mobile','movil','android'],
 ['Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/28.0 Mobile','movil','android'],
 ['Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0','movil','tablet'],
 ['Mozilla/5.0 (Windows Phone 10.0; Android 4.2.1)','movil','movil'],
 ['Navegador','movil','movil'], ['Navegador','escritorio','pc']
];
for(const [agente,cliente,esperado] of casos){const actual=identificarDispositivo(agente,cliente);assert.equal(actual.icono,esperado,agente);assert(actual.nombre);}
const html=fs.readFileSync(path.join(__dirname,'../src/app/components/configuracion/configuracion.component.html'),'utf8');
for(const tipo of new Set(casos.map(c=>c[2]))){assert(tipo==='pc'?html.includes('@default { <rect x="3" y="4"'):html.includes(`@case ('${tipo}')`),tipo);}
console.log(`OK: ${casos.length} perfiles, prioridad de sistemas y modelos, alternativas genéricas e iconos presentes.`);
