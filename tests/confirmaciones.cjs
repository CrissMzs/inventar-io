// Verifies the confirmation service and the destructive callback boundary without native IPC.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const base=path.resolve(__dirname,'..');
const signal=v=>{const f=()=>v;f.set=x=>v=x;return f};
const src=fs.readFileSync(path.join(base,'src/app/services/confirmacion.service.ts'),'utf8');
const {outputText,diagnostics}=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,experimentalDecorators:true},reportDiagnostics:true});
assert(!diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error));
const m={exports:{}};vm.runInNewContext(outputText,{exports:m.exports,module:m,require:()=>({Injectable:()=>x=>x,signal})});
const {ConfirmacionService}=m.exports;
(async()=>{
 const c=new ConfirmacionService();let cambios=0;const solicitud={titulo:'Vaciar existencias',descripcion:'Prueba',aceptar:'Vaciar'};
 const accion=async()=>{cambios++};c.pedir(solicitud,accion);assert.equal(cambios,0);c.cancelar();assert.equal(cambios,0);await c.confirmar();assert.equal(cambios,0);
 c.pedir(solicitud,accion);c.pedir(solicitud,async()=>{cambios+=100});assert.equal(cambios,0);await c.confirmar();assert.equal(cambios,1);assert.equal(c.solicitud(),null);await c.confirmar();assert.equal(cambios,1);
 let liberar;const pendiente=new Promise(r=>liberar=r);c.pedir(solicitud,async()=>{cambios++;await pendiente;});const operacion=c.confirmar();assert.equal(c.ocupada(),true);c.cancelar();assert(c.solicitud());await c.confirmar();assert.equal(cambios,2);liberar();await operacion;assert.equal(c.solicitud(),null);
 c.pedir(solicitud,async()=>{throw new Error('disco lleno')});await c.confirmar();assert.match(c.error(),/disco lleno/);assert(c.solicitud());await c.confirmar();assert.equal(cambios,2);c.cancelar();assert.equal(c.solicitud(),null);assert.equal(c.error(),'');
 const targets=['inventario/inventario.component.ts','aprobaciones/aprobaciones.component.ts','movimientos/movimientos.component.ts','configuracion/configuracion.component.ts','sidebar/sidebar.component.ts'];
 for(const f of targets){const t=fs.readFileSync(path.join(base,'src/app/components',f),'utf8');assert(!/window\.(confirm|alert|prompt)\s*\(/.test(t));assert(t.includes('this.confirmacion.pedir('));}
 console.log('OK: abrir y cancelar sin efectos; aceptar una sola vez; operación pendiente protegida; error visible sin reintento automático; llamadas nativas eliminadas.');
})().catch(e=>{console.error(e);process.exitCode=1});
