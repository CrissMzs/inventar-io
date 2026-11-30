use fs2::FileExt;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use std::collections::HashMap;
use std::time::Instant;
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
struct Disco { dir: PathBuf, _lock: File, aviso: Option<String>, sesiones: HashMap<String, Sesion>, intentos: HashMap<String, (u32, Instant)> }
#[derive(Clone)] struct Sesion { usuario: String, hash: String, movil: bool, remota: bool, ultima: Instant }
#[derive(Serialize)] pub struct Identidad { id: String, nombre: String, rol: String }
#[derive(Serialize)] pub struct Acceso { token: String, usuario: Identidad }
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
// Las credenciales viven en el mismo archivo atómico que los perfiles. Nunca se envían a HTTP.
fn hash_clave(clave:&str)->R<String>{
    if clave.len()<4 || clave.len()>128 {return Err("La contraseña debe tener entre 4 y 128 bytes.".into());}
    let salt=SaltString::encode_b64(uuid::Uuid::new_v4().as_bytes()).map_err(err)?;
    Argon2::default().hash_password(clave.as_bytes(), &salt).map(|h|h.to_string()).map_err(err)
}
fn preparar_auth(v:&mut Value)->R<bool>{
    let mut cambio=false;
    if !v["redEpoca"].is_string(){v["redEpoca"]=Value::String(uuid::Uuid::new_v4().simple().to_string());cambio=true;}
    if !v["preferencias"].is_object(){v["preferencias"]=serde_json::json!({"alertas":true,"tema":"claro","sidebar":false});cambio=true;}
    if v["authVersion"].as_u64()==Some(1){return Ok(cambio);}
    let usuarios=v["configuracion"]["usuarios"].as_array_mut().ok_or("Usuarios inválidos")?;
    let indice=usuarios.iter().position(|u|u["nombre"].as_str().is_some_and(|n|n.eq_ignore_ascii_case("CrissMzs")));
    let hash="$argon2id$v=19$m=65536,t=3,p=4$BNSLo8zFGjvtCrbrFrJJEw$2CWcjzBPGOmXodg+CHaRsA5ltsQOv//SVlWUSCtAmhQ".to_string();
    if let Some(i)=indice{usuarios[i]["rol"]=serde_json::json!("Administrador");usuarios[i]["activo"]=serde_json::json!(true);usuarios[i]["claveHash"]=Value::String(hash);}
    else{usuarios.push(serde_json::json!({"id":uuid::Uuid::new_v4().to_string(),"nombre":"CrissMzs","rol":"Administrador","activo":true,"claveHash":hash}));}
    v["authVersion"]=serde_json::json!(1); Ok(true)
}
fn datos_publicos(mut v:Value)->Value{
    if let Some(us)=v["configuracion"]["usuarios"].as_array_mut(){for u in us{if let Some(o)=u.as_object_mut(){let configurada=o.remove("claveHash").and_then(|h|h.as_str().map(|x|!x.is_empty())).unwrap_or(false);o.insert("claveConfigurada".into(),Value::Bool(configurada));}}}v
}
fn recuperar_hashes(actual:&Value,datos:&mut Value){
    if let Some(us)=datos["configuracion"]["usuarios"].as_array_mut(){for u in us{let id=u["id"].clone();if let Some(o)=u.as_object_mut(){o.remove("claveConfigurada");if !o.contains_key("claveHash"){if let Some(h)=actual["configuracion"]["usuarios"].as_array().and_then(|a|a.iter().find(|x|x["id"]==id)).and_then(|x|x.get("claveHash")){o.insert("claveHash".into(),h.clone());}}}}}
}
fn identidad(u:&Value)->R<Identidad>{Ok(Identidad{id:u["id"].as_str().ok_or("Usuario inválido")?.into(),nombre:u["nombre"].as_str().ok_or("Usuario inválido")?.into(),rol:u["rol"].as_str().ok_or("Rol inválido")?.into()})}
fn usuario<'a>(v:&'a Value,id:&str)->R<&'a Value>{v["configuracion"]["usuarios"].as_array().and_then(|a|a.iter().find(|u|u["id"].as_str()==Some(id)&&u["activo"].as_bool()==Some(true))).ok_or("Usuario inactivo o inexistente".into())}
impl Disco {
    fn autorizar(&mut self,token:&str)->R<(Identidad,bool)>{
        let s=self.sesiones.get(token).cloned().ok_or("Sesión no válida. Inicia sesión.")?;
        if s.ultima.elapsed()>Duration::from_secs(12*3600){self.sesiones.remove(token);return Err("Sesión vencida. Inicia sesión.".into());}
        let v=leer(&self.archivo())?;let u=usuario(&v,&s.usuario)?;
        if u["claveHash"].as_str()!=Some(s.hash.as_str()){self.sesiones.remove(token);return Err("Sesión revocada. Inicia sesión.".into());}
        if let Some(a)=self.sesiones.get_mut(token){a.ultima=Instant::now();}
        Ok((identidad(u)?,s.movil))
    }
    fn admin(&mut self,token:&str)->R<()> {let (u,m)=self.autorizar(token)?;if m||u.rol!="Administrador"{return Err("Se requiere una sesión de administrador de escritorio.".into());}Ok(())}
}
pub fn autorizar_red(state:&DatosState,token:Option<&str>,automatico:Option<(&str,u16)>)->R<()>{con_disco(state,|d|{
    if let Some((ip,puerto))=automatico {let v=leer(&d.archivo())?;let red=&v["preferencias"]["red"];if red["activo"]==true&&red["ip"].as_str()==Some(ip)&&red["puerto"].as_u64()==Some(u64::from(puerto)){return Ok(());}return Err("La red guardada no coincide.".into());}
    d.admin(token.unwrap_or(""))
})}
#[tauri::command] pub fn datos_login(state:State<'_,DatosState>,id:String,clave:String,movil:bool,escritorio_red:Option<bool>)->R<Acceso>{con_disco(state.inner(),|d|{
    if clave.len()>128 || id.len()>100{return Err("Credenciales inválidas".into());}
    let v=leer(&d.archivo())?;let u=usuario(&v,&id).map_err(|_|"Usuario o contraseña incorrectos")?;
    if let Some((n,t))=d.intentos.get(&id){if *n>=5 && t.elapsed()<Duration::from_secs(60){return Err("Demasiados intentos. Espera un minuto.".into());}}
    let h=u["claveHash"].as_str().unwrap_or("");
    let valido=PasswordHash::new(h).ok().is_some_and(|p|Argon2::default().verify_password(clave.as_bytes(),&p).is_ok());
    if !valido{let e=d.intentos.entry(id).or_insert((0,Instant::now()));if e.1.elapsed()>=Duration::from_secs(60){e.0=0;}e.0+=1;e.1=Instant::now();return Err("Usuario o contraseña incorrectos. Si no tienes contraseña, pide al administrador que la configure.".into());}
    d.intentos.remove(&id);d.sesiones.retain(|_,s|s.ultima.elapsed()<Duration::from_secs(12*3600));
    let escritorio_red=escritorio_red.unwrap_or(false);
    if !movil && !escritorio_red {d.sesiones.retain(|_,s|s.remota); }
    let token=uuid::Uuid::new_v4().simple().to_string();let usuario=identidad(u)?;
    d.sesiones.insert(token.clone(),Sesion{usuario:id,hash:h.into(),movil:movil&&!escritorio_red,remota:movil||escritorio_red,ultima:Instant::now()});Ok(Acceso{token,usuario})
})}
#[tauri::command] pub fn datos_sesion(state:State<'_,DatosState>,token:String)->R<Identidad>{con_disco(state.inner(),|d|d.autorizar(&token).map(|(u,_)|u))}
#[tauri::command] pub fn datos_logout(state:State<'_,DatosState>,token:String)->R<()>{con_disco(state.inner(),|d|{d.sesiones.remove(&token);Ok(())})}
#[tauri::command] pub fn datos_hash(state:State<'_,DatosState>,token:String,clave:String)->R<String>{con_disco(state.inner(),|d|{d.admin(&token)?;hash_clave(&clave)})}
// El frontend local es de confianza, pero incluso una invocación directa con un token de operador
// no puede borrar historial, productos, usuarios, cambiar preferencias globales ni restaurar.
fn validar_operador(a:&Value,b:&Value,u:&Identidad)->R<()> {
    let error=||"Operación reservada al administrador".to_string();
    if a["configuracion"]!=b["configuracion"] || a["authVersion"]!=b["authVersion"] || a["redEpoca"]!=b["redEpoca"] {return Err(error());}
    let mut pa=a["preferencias"].clone();let mut pb=b["preferencias"].clone();if let Some(o)=pa.as_object_mut(){o.remove("sidebar");}if let Some(o)=pb.as_object_mut(){o.remove("sidebar");}if pa!=pb{return Err(error());}
    for (k,v) in a.as_object().ok_or_else(error)? {if !["productos","movimientos","preferencias","redRecibos","conteos"].contains(&k.as_str()) && b.get(k)!=Some(v){return Err(error());}}
    for k in b.as_object().ok_or_else(error)?.keys(){if a.get(k).is_none() && !["redRecibos","conteos"].contains(&k.as_str()){return Err(error());}}
    let am=a["movimientos"].as_array().ok_or_else(error)?;let bm=b["movimientos"].as_array().ok_or_else(error)?;
    if !bm.ends_with(am){return Err(error());}
    let nuevos=&bm[..bm.len()-am.len()];
    for m in nuevos {if !matches!(m["tipo"].as_str(),Some("entrada"|"salida"|"ajuste")) || m["usuario"].as_str()!=Some(u.nombre.as_str()) || (m["tipo"]=="ajuste" && !(m["cantidad"].as_i64()==Some(0)&&m["destino"].is_string())) {return Err(error());}}
    let ap=a["productos"].as_array().ok_or_else(error)?;let bp=b["productos"].as_array().ok_or_else(error)?;
    if nuevos.iter().any(|m|!bp.iter().any(|p|p["id"]==m["productoId"])) {return Err(error());}
    let mut ids=std::collections::HashSet::new();for p in bp{if !ids.insert(p["id"].as_str().ok_or_else(error)?){return Err(error());}let stock=p["stock"].as_i64().filter(|n|*n>=0).ok_or_else(error)?;let previo=ap.iter().find(|x|x["id"]==p["id"]);let antes=previo.and_then(|x|x["stock"].as_i64()).unwrap_or(0);
        let mut esperado=antes;for m in nuevos.iter().rev().filter(|m|m["productoId"]==p["id"]){if m["stockAnterior"].as_i64()!=Some(esperado){return Err(error());}let r=m["stockResultante"].as_i64().filter(|n|*n>=0).ok_or_else(error)?;if m["cantidad"].as_i64()!=Some(r-esperado){return Err(error());}if (m["tipo"]=="entrada"&&r<=esperado)||(m["tipo"]=="salida"&&r>=esperado){return Err(error());}esperado=r;}if esperado!=stock{return Err(error());}
        if let Some(old)=previo {if old["activo"]!=p["activo"] || old["precio"]!=p["precio"] || old["stockMinimo"]!=p["stockMinimo"] || old["nombre"]!=p["nombre"] || old["sku"]!=p["sku"] || old["categoria"]!=p["categoria"] || old["descripcion"]!=p["descripcion"] {return Err(error());}if old["ubicacion"]!=p["ubicacion"]&&!nuevos.iter().any(|m|m["productoId"]==p["id"]&&m["origen"]==old["ubicacion"]&&m["destino"]==p["ubicacion"]){return Err(error());}if old["codigoBarras"].as_str().is_some_and(|x|!x.is_empty())&&old["codigoBarras"]!=p["codigoBarras"]{return Err(error());}}
    }if ap.iter().any(|p|!bp.iter().any(|x|x["id"]==p["id"])) {return Err(error());}
    let vacio=Vec::new();let ac=a["conteos"].as_array().unwrap_or(&vacio);let bc=b["conteos"].as_array().unwrap_or(&vacio);if !bc.starts_with(ac)||bc[ac.len()..].iter().any(|c|c["estado"]!="pendiente"||c["usuario"].as_str()!=Some(u.nombre.as_str())){return Err(error());}
    Ok(())
}
fn con_disco<T>(state:&DatosState,f:impl FnOnce(&mut Disco)->R<T>)->R<T>{let mut g=state.0.lock().map_err(err)?; f(g.as_mut().ok_or("Almacenamiento no inicializado")?)}
#[tauri::command] pub fn datos_abrir(app:AppHandle,state:State<'_,DatosState>)->R<Option<Value>> {
    let mut g=state.0.lock().map_err(err)?;
    if g.is_none(){
        let dir=app.path().app_data_dir().map_err(err)?; fs::create_dir_all(dir.join("backups")).map_err(err)?;
        let lock=OpenOptions::new().read(true).write(true).create(true).truncate(false).open(dir.join("inventario.lock")).map_err(err)?;
        lock.try_lock_exclusive().map_err(|_|"Ya hay otra instancia de Inventar-IO usando estos datos o no se puede acceder al archivo.".to_string())?;
        *g=Some(Disco{dir,_lock:lock,aviso:None,sesiones:HashMap::new(),intentos:HashMap::new()});
        let handle=app.clone();
        std::thread::Builder::new().name("inventar-backups".into()).spawn(move||loop{std::thread::sleep(Duration::from_secs(30));let s=handle.state::<DatosState>();let _=con_disco(s.inner(),|d|{d.aviso=d.copia(false).err();Ok(())});}).map_err(err)?;
    }
    let d=g.as_mut().ok_or("Almacenamiento no inicializado")?;
    if !d.archivo().exists(){ if !d.listar()?.is_empty(){return Err("El archivo principal no existe. Restaura una copia desde Configuración.".into());} return Ok(None); }
    let mut v=leer(&d.archivo())?; if preparar_auth(&mut v)? { d.copia(true)?; escribir(&d.archivo(),&v)?; } d.aviso=d.copia(false).err(); Ok(Some(datos_publicos(v)))
}
#[tauri::command] pub fn datos_guardar(state:State<'_,DatosState>,mut datos:Value,token:Option<String>)->R<Value> {con_disco(state.inner(),|d|{
    let primera=!d.archivo().exists();if primera{recuperar_hashes(&Value::Null,&mut datos);datos["authVersion"]=Value::Null;preparar_auth(&mut datos)?;}else{let (u,m)=d.autorizar(token.as_deref().unwrap_or(""))?;let actual=leer(&d.archivo())?;recuperar_hashes(&actual,&mut datos);if m||u.rol!="Administrador"{validar_operador(&actual,&datos,&u)?;}
        if datos["authVersion"]!=actual["authVersion"] || !datos["configuracion"]["usuarios"].as_array().is_some_and(|us|us.iter().any(|x|x["activo"]==true&&x["rol"]=="Administrador"&&x["claveHash"].as_str().is_some_and(|h|h.starts_with("$argon2id$")))) {return Err("Debe conservarse un administrador activo con contraseña.".into());}
    }escribir(&d.archivo(),&datos)?;if primera{d.aviso=d.copia(false).err();}Ok(datos_publicos(datos))
})}
#[tauri::command] pub fn datos_info(state:State<'_,DatosState>,token:String)->R<Info>{con_disco(state.inner(),|d|{d.admin(&token)?;d.info()})}
#[tauri::command] pub fn datos_copia(state:State<'_,DatosState>,token:String)->R<Info>{con_disco(state.inner(),|d|{d.admin(&token)?;d.copia(true)?;d.aviso=None;d.info()})}
#[tauri::command] pub fn datos_restaurar(state:State<'_,DatosState>,id:String,token:String)->R<Value>{con_disco(state.inner(),|d|{
    d.admin(&token)?;
    let c=d.listar()?.into_iter().find(|c|c.id==id).ok_or("La copia ya no existe")?;
    let mut v=leer(&d.carpeta().join(c.id))?;
    let actual=leer(&d.archivo()).ok();
    // No restaurar credenciales antiguas ni revivir sesiones revocadas.
    if let Some(a)=actual.as_ref(){v["configuracion"]["usuarios"]=a["configuracion"]["usuarios"].clone();v["configuracion"]["usuarioActualId"]=a["configuracion"]["usuarioActualId"].clone();v["authVersion"]=a["authVersion"].clone();}
    // La configuración del servidor activo no cambia durante una restauración.
    if let Some(red)=actual.as_ref().and_then(|a|a.pointer("/preferencias/red")) { if !v["preferencias"].is_object(){v["preferencias"]=serde_json::json!({});} v["preferencias"]["red"]=red.clone(); }
    // Invalidar confirmaciones pendientes anteriores a una restauración.
    v["redEpoca"]=Value::String(uuid::Uuid::new_v4().simple().to_string());
    if actual.is_some() { d.copia(true)?; }
    else if d.archivo().exists() {
        // Si el archivo principal está dañado, conservar los bytes originales sin incluirlos en las copias válidas.
        fs::copy(d.archivo(), d.dir.join(format!("recuperacion-{}.json",uuid::Uuid::new_v4()))).map_err(err)?;
    }
    preparar_auth(&mut v)?; escribir(&d.archivo(),&v)?; d.sesiones.retain(|k,_|k==&token); Ok(datos_publicos(v))
})}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;
    fn fixture()->(tempfile::TempDir,Disco,Value){let dir=tempfile::tempdir().unwrap();let p=dir.path().to_path_buf();fs::create_dir(p.join("backups")).unwrap();let lock=File::create(p.join("inventario.lock")).unwrap();let d=Disco{dir:p,_lock:lock,aviso:None,sesiones:HashMap::new(),intentos:HashMap::new()};let v=json!({"productos":[],"movimientos":[],"configuracion":{"usuarios":[{"activo":true}],"categorias":[],"ubicaciones":[]}});(dir,d,v)}
    #[test] fn reemplazo_y_rotacion(){let (_dir,mut d,mut v)=fixture();escribir(&d.archivo(),&v).unwrap();for i in 0..21{v["prueba"]=json!(i);escribir(&d.archivo(),&v).unwrap();d.copia(true).unwrap();}let lista=d.listar().unwrap();assert_eq!(lista.len(),20);assert_eq!(leer(&d.carpeta().join(&lista[0].id)).unwrap()["prueba"],json!(20));assert_eq!(leer(&d.carpeta().join(&lista[19].id)).unwrap()["prueba"],json!(1));}
    #[test] fn intervalo_y_datos_invalidos(){let (_dir,mut d,v)=fixture();escribir(&d.archivo(),&v).unwrap();d.copia(false).unwrap();d.copia(false).unwrap();assert_eq!(d.listar().unwrap().len(),1);assert!(escribir(&d.archivo(),&json!({})).is_err());assert_eq!(leer(&d.archivo()).unwrap(),v);}
    #[test] fn autenticar_migracion_y_no_exponer_hash(){let (_dir,_d,mut v)=fixture();v["configuracion"]["usuarios"][0]=json!({"id":"u","nombre":"CrissMzs","rol":"Cajero","activo":true});assert!(preparar_auth(&mut v).unwrap());let hash=v["configuracion"]["usuarios"][0]["claveHash"].as_str().unwrap();assert!(Argon2::default().verify_password(b"3312",&PasswordHash::new(hash).unwrap()).is_ok());assert!(!preparar_auth(&mut v).unwrap());let mut publico=datos_publicos(v.clone());assert!(publico["configuracion"]["usuarios"][0].get("claveHash").is_none());recuperar_hashes(&v,&mut publico);assert_eq!(publico,v);}
    #[test] fn operador_no_borra_ni_ajusta(){let (_dir,_d,mut a)=fixture();a["productos"]=json!([{"id":"p","stock":10}]);a["movimientos"]=json!([]);let u=Identidad{id:"o".into(),nombre:"Operador".into(),rol:"Almacén".into()};let mut b=a.clone();b["productos"][0]["stock"]=json!(12);b["movimientos"]=json!([{"productoId":"p","usuario":"Operador","tipo":"entrada","stockAnterior":10,"stockResultante":12,"cantidad":2}]);assert!(validar_operador(&a,&b,&u).is_ok());assert!(validar_operador(&b,&a,&u).is_err());b["movimientos"][0]["tipo"]=json!("ajuste");assert!(validar_operador(&a,&b,&u).is_err());b=a.clone();b["productos"]=json!([]);assert!(validar_operador(&a,&b,&u).is_err());}

}
