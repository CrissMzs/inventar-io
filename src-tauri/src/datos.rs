use fs2::FileExt;
use serde::Serialize;
use serde_json::Value;
use std::{fs::{self, File, OpenOptions}, io::Write, path::{Path, PathBuf}, sync::Mutex, time::{SystemTime, UNIX_EPOCH, Duration}};
use tauri::{AppHandle, Manager, State};
use tempfile::NamedTempFile;
const INTERVALO: u64 = 7_200_000;
const MAX: usize = 20;
type R<T> = Result<T, String>;
fn err(e: impl std::fmt::Display) -> String { e.to_string() }
#[derive(Default)] pub struct DatosState(Mutex<Option<Disco>>);
struct Disco { dir: PathBuf, _lock: File, aviso: Option<String> }
#[derive(Serialize, Clone)] pub struct Copia { id: String, fecha: u64, bytes: u64 }
#[derive(Serialize)] pub struct Info { ruta: String, copias: Vec<Copia>, proxima: Option<u64>, aviso: Option<String> }
fn ahora() -> R<u64> { Ok(SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_millis().try_into().map_err(err)?) }
fn validar(v: &Value) -> R<()> {
    let c = &v["configuracion"];
    if !v["productos"].is_array() || !v["movimientos"].is_array() || !c["categorias"].is_array() || !c["ubicaciones"].is_array() || !c["usuarios"].as_array().is_some_and(|u| u.iter().any(|x| x["activo"].as_bool()==Some(true))) { return Err("Formato de inventario inválido. No se modificó el archivo.".into()); }
    Ok(())
}
fn leer(p: &Path) -> R<Value> { let v: Value=serde_json::from_slice(&fs::read(p).map_err(err)?).map_err(err)?; validar(&v)?; Ok(v) }
fn escribir(p: &Path, v: &Value) -> R<()> {
    validar(v)?;
    let parent=p.parent().ok_or("Ruta inválida")?;
    let mut tmp=NamedTempFile::new_in(parent).map_err(err)?;
    serde_json::to_writer_pretty(&mut tmp,v).map_err(err)?;
    tmp.flush().map_err(err)?; tmp.as_file().sync_all().map_err(err)?;
    tmp.persist(p).map_err(err)?;
    // La sustitución es atómica; en Unix se intenta sincronizar también el directorio.
    #[cfg(unix)] { let _ = File::open(parent).and_then(|f| f.sync_all()); }
    Ok(())
}
impl Disco {
    fn archivo(&self)->PathBuf { self.dir.join("inventario.json") }
    fn carpeta(&self)->PathBuf { self.dir.join("backups") }
    fn listar(&self)->R<Vec<Copia>> {
        let mut lista=Vec::new();
        for e in fs::read_dir(self.carpeta()).map_err(err)? {
            let e=e.map_err(err)?; if !e.file_type().map_err(err)?.is_file(){continue;}
            let id=e.file_name().to_string_lossy().into_owned();
            if let Some(fecha)=id.strip_prefix("backup-").and_then(|s|s.strip_suffix(".json")).and_then(|s|s.parse::<u64>().ok()) { lista.push(Copia{id,fecha,bytes:e.metadata().map_err(err)?.len()}); }
        }
        lista.sort_by(|a,b|b.fecha.cmp(&a.fecha)); Ok(lista)
    }
    fn rotar(&self)->R<()> { for c in self.listar()?.into_iter().skip(MAX) {fs::remove_file(self.carpeta().join(c.id)).map_err(err)?;} Ok(()) }
    fn copia(&mut self, forzar:bool)->R<()> {
        if !self.archivo().exists(){return Ok(());}
        let t=ahora()?; let lista=self.listar()?;
        if !forzar && lista.first().is_some_and(|c| t.saturating_sub(c.fecha)<INTERVALO) { return self.rotar(); }
        let fecha=lista.first().map(|c|t.max(c.fecha.saturating_add(1))).unwrap_or(t);
        let v=leer(&self.archivo())?;
        escribir(&self.carpeta().join(format!("backup-{fecha}.json")),&v)?;
        self.rotar()
    }
    fn info(&self)->R<Info> { let copias=self.listar()?; Ok(Info{ruta:self.archivo().to_string_lossy().into_owned(),proxima:copias.first().map(|c|c.fecha.saturating_add(INTERVALO)),copias,aviso:self.aviso.clone()}) }
}
fn con_disco<T>(state:&DatosState,f:impl FnOnce(&mut Disco)->R<T>)->R<T>{let mut g=state.0.lock().map_err(err)?; f(g.as_mut().ok_or("Almacenamiento no inicializado")?)}
#[tauri::command] pub fn datos_abrir(app:AppHandle,state:State<'_,DatosState>)->R<Option<Value>> {
    let mut g=state.0.lock().map_err(err)?;
    if g.is_none(){
        let dir=app.path().app_data_dir().map_err(err)?; fs::create_dir_all(dir.join("backups")).map_err(err)?;
        let lock=OpenOptions::new().read(true).write(true).create(true).truncate(false).open(dir.join("inventario.lock")).map_err(err)?;
        lock.try_lock_exclusive().map_err(|_|"Ya hay otra instancia de Inventar-IO usando estos datos o no se puede acceder al archivo.".to_string())?;
        *g=Some(Disco{dir,_lock:lock,aviso:None});
        let handle=app.clone();
        std::thread::Builder::new().name("inventar-backups".into()).spawn(move||loop{std::thread::sleep(Duration::from_secs(30));let s=handle.state::<DatosState>();let _=con_disco(s.inner(),|d|{d.aviso=d.copia(false).err();Ok(())});}).map_err(err)?;
    }
    let d=g.as_mut().ok_or("Almacenamiento no inicializado")?;
    if !d.archivo().exists(){ if !d.listar()?.is_empty(){return Err("El archivo principal no existe. Restaura una copia desde Configuración.".into());} return Ok(None); }
    let v=leer(&d.archivo())?; d.aviso=d.copia(false).err(); Ok(Some(v))
}
#[tauri::command] pub fn datos_guardar(state:State<'_,DatosState>,datos:Value)->R<()> {con_disco(state.inner(),|d|{let primera=!d.archivo().exists();escribir(&d.archivo(),&datos)?;if primera{d.aviso=d.copia(false).err();}Ok(())})}
#[tauri::command] pub fn datos_info(state:State<'_,DatosState>)->R<Info>{con_disco(state.inner(),|d|d.info())}
#[tauri::command] pub fn datos_copia(state:State<'_,DatosState>)->R<Info>{con_disco(state.inner(),|d|{d.copia(true)?;d.aviso=None;d.info()})}
#[tauri::command] pub fn datos_restaurar(state:State<'_,DatosState>,id:String)->R<Value>{con_disco(state.inner(),|d|{
    let c=d.listar()?.into_iter().find(|c|c.id==id).ok_or("La copia ya no existe")?;
    let mut v=leer(&d.carpeta().join(c.id))?;
    let actual=leer(&d.archivo()).ok();
    // La configuración del servidor activo no cambia durante una restauración.
    if let Some(red)=actual.as_ref().and_then(|a|a.pointer("/preferencias/red")) { if !v["preferencias"].is_object(){v["preferencias"]=serde_json::json!({});} v["preferencias"]["red"]=red.clone(); }
    // Invalidar confirmaciones pendientes anteriores a una restauración.
    v["redEpoca"]=Value::String(uuid::Uuid::new_v4().simple().to_string());
    if actual.is_some() { d.copia(true)?; }
    else if d.archivo().exists() {
        // Si el archivo principal está dañado, conservar los bytes originales sin incluirlos en las copias válidas.
        fs::copy(d.archivo(), d.dir.join(format!("recuperacion-{}.json",uuid::Uuid::new_v4()))).map_err(err)?;
    }
    escribir(&d.archivo(),&v)?; Ok(v)
})}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;
    fn fixture()->(tempfile::TempDir,Disco,Value){let dir=tempfile::tempdir().unwrap();let p=dir.path().to_path_buf();fs::create_dir(p.join("backups")).unwrap();let lock=File::create(p.join("inventario.lock")).unwrap();let d=Disco{dir:p,_lock:lock,aviso:None};let v=json!({"productos":[],"movimientos":[],"configuracion":{"usuarios":[{"activo":true}],"categorias":[],"ubicaciones":[]}});(dir,d,v)}
    #[test] fn reemplazo_y_rotacion(){let (_dir,mut d,mut v)=fixture();escribir(&d.archivo(),&v).unwrap();for i in 0..21{v["prueba"]=json!(i);escribir(&d.archivo(),&v).unwrap();d.copia(true).unwrap();}let lista=d.listar().unwrap();assert_eq!(lista.len(),20);assert_eq!(leer(&d.carpeta().join(&lista[0].id)).unwrap()["prueba"],json!(20));assert_eq!(leer(&d.carpeta().join(&lista[19].id)).unwrap()["prueba"],json!(1));}
    #[test] fn intervalo_y_datos_invalidos(){let (_dir,mut d,v)=fixture();escribir(&d.archivo(),&v).unwrap();d.copia(false).unwrap();d.copia(false).unwrap();assert_eq!(d.listar().unwrap().len(),1);assert!(escribir(&d.archivo(),&json!({})).is_err());assert_eq!(leer(&d.archivo()).unwrap(),v);}
}
