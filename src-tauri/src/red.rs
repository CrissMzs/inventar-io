use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{io::Read, net::{IpAddr, Ipv4Addr, SocketAddrV4}, sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}}, thread, time::{Duration, Instant}};
use tauri::State;
use tiny_http::{Header, Method, Request, Response, Server};
use uuid::Uuid;
include!(concat!(env!("OUT_DIR"), "/escritorio-assets.rs"));

#[derive(Clone, Serialize)]
pub struct Interfaz { nombre: String, ip: String }
#[derive(Clone, Serialize)]
pub struct Conexion { ip: String, puerto: u16, clave: String, url: String }
#[derive(Clone, Serialize, Deserialize)]
pub struct Solicitud { id: String, datos: Value, ip: String }
struct Trabajo { solicitud: Solicitud, tomado: bool, vence: Instant, respuesta: Option<Value> }
type Cola = Arc<Mutex<Option<Trabajo>>>;
struct Activo { conexion: Conexion, detener: Arc<AtomicBool>, cola: Cola }
#[derive(Default)]
pub struct RedState(Mutex<Option<Activo>>);

#[tauri::command]
pub fn red_interfaces() -> Result<Vec<Interfaz>, String> {
    let mut lista = Vec::new();
    for i in if_addrs::get_if_addrs().map_err(|e| e.to_string())? {
        if let IpAddr::V4(ip) = i.ip() {
            if ip.is_private() { lista.push(Interfaz { nombre: i.name, ip: ip.to_string() }); }
        }
    }
    lista.sort_by(|a,b| (a.ip != "192.168.137.1", &a.ip).cmp(&(b.ip != "192.168.137.1", &b.ip)));
    lista.dedup_by(|a,b| a.ip == b.ip);
    Ok(lista)
}

#[tauri::command]
pub fn red_iniciar(state: State<'_, RedState>, datos: State<'_, crate::datos::DatosState>, ip: String, puerto: u16, token: Option<String>, automatico: Option<bool>) -> Result<Conexion, String> {
    crate::datos::autorizar_red(datos.inner(),token.as_deref(),if automatico==Some(true){Some((ip.as_str(),puerto))}else{None})?;
    let direccion: Ipv4Addr = ip.parse().map_err(|_| "IPv4 inválida".to_string())?;
    if puerto < 1024 || !direccion.is_private() || !red_interfaces()?.iter().any(|i| i.ip == ip) {
        return Err("Selecciona una IPv4 privada del equipo y un puerto entre 1024 y 65535.".into());
    }
    let mut actual = state.inner().0.lock().map_err(|_| "Estado de red no disponible")?;
    if let Some(a) = actual.as_ref() {
        if !a.detener.load(Ordering::Acquire) { return Err("Detén primero el servidor activo.".into()); }
    }
    let server = Server::http(SocketAddrV4::new(direccion, puerto)).map_err(|e| format!("No se pudo abrir {ip}:{puerto}: {e}"))?;
    let clave = Uuid::new_v4().simple().to_string();
    let conexion = Conexion { ip: ip.clone(), puerto, clave: clave.clone(), url: format!("http://{ip}:{puerto}/#clave={clave}") };
    let cola: Cola = Arc::new(Mutex::new(None));
    let detener = Arc::new(AtomicBool::new(false));
    let c = cola.clone(); let d = detener.clone();
    let host = format!("{ip}:{puerto}");
    thread::Builder::new().name("inventar-io-red".into()).spawn(move || {
        while !d.load(Ordering::Acquire) {
            match server.recv_timeout(Duration::from_millis(200)) {
                Ok(Some(req)) => atender(req, &host, &clave, &c, &d),
                Ok(None) => {}, Err(_) => break,
            }
        }
        d.store(true, Ordering::Release);
    }).map_err(|e| e.to_string())?;
    *actual = Some(Activo { conexion: conexion.clone(), detener, cola });
    Ok(conexion)
}
#[tauri::command]
pub fn red_detener(state: State<'_, RedState>, datos:State<'_,crate::datos::DatosState>,token:String) -> Result<(), String> {
    crate::datos::autorizar_red(datos.inner(),Some(token.as_str()),None)?;
    let mut actual = state.inner().0.lock().map_err(|_| "Estado de red no disponible")?;
    if let Some(a) = actual.take() { a.detener.store(true, Ordering::Release); }
    Ok(())
}
#[tauri::command]
pub fn red_estado(state: State<'_, RedState>) -> Result<Option<Conexion>, String> {
    let actual = state.inner().0.lock().map_err(|_| "Estado de red no disponible")?;
    Ok(actual.as_ref().filter(|a| !a.detener.load(Ordering::Acquire)).map(|a| a.conexion.clone()))
}
#[tauri::command]
pub fn red_tomar(state: State<'_, RedState>) -> Result<Option<Solicitud>, String> {
    let actual = state.inner().0.lock().map_err(|_| "Estado de red no disponible")?;
    let Some(a) = actual.as_ref() else { return Ok(None); };
    if a.detener.load(Ordering::Acquire) { return Ok(None); }
    let mut cola = a.cola.lock().map_err(|_| "Cola no disponible")?;
    if let Some(t) = cola.as_mut() {
        if !t.tomado && Instant::now() < t.vence { t.tomado = true; return Ok(Some(t.solicitud.clone())); }
    }
    Ok(None)
}
#[tauri::command]
pub fn red_responder(state: State<'_, RedState>, id: String, respuesta: Value) -> Result<(), String> {
    let actual = state.inner().0.lock().map_err(|_| "Estado de red no disponible")?;
    if let Some(a) = actual.as_ref() {
        let mut cola = a.cola.lock().map_err(|_| "Cola no disponible")?;
        if let Some(t) = cola.as_mut() {
            if t.solicitud.id == id && t.tomado { t.respuesta = Some(respuesta); }
        }
    }
    Ok(())
}
fn enviar(req: Request, status: u16, tipo: &str, cuerpo: Vec<u8>) {
    let escritorio=req.url().starts_with("/escritorio/");
    let csp=if escritorio {"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; base-uri 'self'; frame-ancestors 'none'; form-action 'none'"} else {"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
    let mut r = Response::from_data(cuerpo).with_status_code(status);
    for (k,v) in [
        ("Content-Type", tipo), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "no-referrer"), ("X-Frame-Options", "DENY"),
        ("Content-Security-Policy", csp),
    ] { if let Ok(h) = Header::from_bytes(k.as_bytes(), v.as_bytes()) { r = r.with_header(h); } }
    let _ = req.respond(r);
}
fn json_resp(req: Request, status: u16, v: Value) { enviar(req,status,"application/json; charset=utf-8",v.to_string().into_bytes()); }
fn error(req: Request, status: u16, msg: &str) { json_resp(req,status,json!({"ok":false,"error":msg})); }
fn atender(mut req: Request, host: &str, clave: &str, cola: &Cola, detener: &AtomicBool) {
    let header = |nombre: &'static str| req.headers().iter().find(|h| h.field.equiv(nombre)).map(|h| h.value.as_str().to_owned());
    if header("Host").as_deref() != Some(host) { return error(req,403,"Host incorrecto."); }
    if let Some(origen) = header("Origin") { if origen != format!("http://{host}") { return error(req,403,"Origen no permitido."); } }
    let path = req.url().to_owned();
    if req.method() == &Method::Get {
        let archivo: Option<(&str,&[u8])> = match path.as_str() {
            "/" => Some(("text/html; charset=utf-8",include_bytes!("../red/cliente.html"))),
            "/movil" => Some(("text/html; charset=utf-8",include_bytes!("../red/index.html"))),
            "/elegir-cliente.js" => Some(("application/javascript; charset=utf-8",include_bytes!("../red/elegir-cliente.js"))),
            "/app.js" => Some(("application/javascript; charset=utf-8",include_bytes!("../red/app.js"))),
            "/style.css" => Some(("text/css; charset=utf-8",include_bytes!("../red/style.css"))),
            "/zxing.js" => Some(("application/javascript; charset=utf-8",include_bytes!("../red/zxing.js"))),
            _ => None
        };
        if let Some((tipo, bytes)) = archivo { return enviar(req,200,tipo,bytes.to_vec()); }
        if path=="/escritorio" { let _=req.respond(Response::empty(302).with_header(Header::from_bytes(&b"Location"[..],&b"/escritorio/"[..]).unwrap()));return; }
        if path.starts_with("/escritorio/") {
            if let Some((tipo,bytes))=escritorio_asset(&path){return enviar(req,200,tipo,bytes.to_vec());}
            if path=="/escritorio/" {return enviar(req,503,"text/plain; charset=utf-8",b"La version de escritorio no esta compilada. Ejecuta npm run build y reinicia Tauri.".to_vec());}
        }
        return error(req,404,"No encontrado.");
    }
    if req.method() != &Method::Post || path != "/api" { return error(req,404,"No encontrado."); }
    if header("X-Inventar-Key").as_deref() != Some(clave) { return error(req,401,"Clave incorrecta. Copia la dirección completa desde Red."); }
    if !header("Content-Type").unwrap_or_default().starts_with("application/json") { return error(req,415,"Formato incorrecto."); }
    if !matches!(req.body_length(), Some(n) if n > 0 && n <= 1048576) { return error(req,413,"Solicitud demasiado grande o sin longitud."); }
    let mut texto = String::new();
    if req.as_reader().take(1048577).read_to_string(&mut texto).is_err() || texto.len() > 1048576 { return error(req,400,"Solicitud inválida."); }
    let datos: Value = match serde_json::from_str(&texto) { Ok(v) => v, Err(_) => return error(req,400,"JSON inválido.") };
    let ip = req.remote_addr().map(|a|a.ip().to_string()).unwrap_or_default();
    let vence = Instant::now() + Duration::from_secs(15);
    {
        let Ok(mut q) = cola.lock() else { return error(req,503,"Cola no disponible."); };
        *q = Some(Trabajo { solicitud: Solicitud { id: Uuid::new_v4().to_string(), datos, ip }, tomado: false, vence, respuesta: None });
    }
    while Instant::now() < vence && !detener.load(Ordering::Acquire) {
        if let Ok(mut q) = cola.lock() {
            if let Some(r) = q.as_mut().and_then(|t| t.respuesta.take()) { *q = None; drop(q); return json_resp(req,200,r); }
        }
        thread::sleep(Duration::from_millis(40));
    }
    if let Ok(mut q) = cola.lock() { *q = None; }
    error(req,503,"La aplicación no respondió. Reintenta la misma operación; no crees otra.");
}
