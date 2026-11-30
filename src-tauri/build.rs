use std::{env, fs, path::{Path,PathBuf}};

fn recorrer(dir:&Path, base:&Path, out:&mut Vec<(String,PathBuf)>) {
    let mut archivos:Vec<_>=fs::read_dir(dir).expect("No se pudo leer Angular").map(|r|r.expect("Asset inválido")).collect();
    archivos.sort_by_key(|e|e.file_name());
    for e in archivos {
        let tipo=e.file_type().expect("Asset inválido"); let path=e.path();
        if tipo.is_dir(){recorrer(&path,base,out);}
        else if tipo.is_file(){
            let rel=path.strip_prefix(base).unwrap().to_string_lossy().replace('\\',"/");
            if !rel.ends_with(".map") {out.push((rel,path));}
        }
    }
}
fn mime(path:&str)->&'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html"=>"text/html; charset=utf-8", "js"|"mjs"=>"application/javascript; charset=utf-8", "css"=>"text/css; charset=utf-8",
        "json"=>"application/json; charset=utf-8", "svg"=>"image/svg+xml", "png"=>"image/png", "jpg"|"jpeg"=>"image/jpeg", "webp"=>"image/webp", "ico"=>"image/x-icon", "woff"=>"font/woff", "woff2"=>"font/woff2", "ttf"=>"font/ttf", "txt"=>"text/plain; charset=utf-8", "wasm"=>"application/wasm", _=>"application/octet-stream"
    }
}
fn main() {
    // Se incluye solamente la salida compilada de Angular, no el directorio del proyecto ni AppData.
    let base=PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("../dist/inventar-io/browser");
    let out=PathBuf::from(env::var_os("OUT_DIR").unwrap());
    println!("cargo:rerun-if-changed={}",base.display());
    let mut codigo=String::from("pub fn escritorio_asset(path: &str) -> Option<(&'static str, &'static [u8])> { match path {\n");
    if base.join("index.html").is_file() {
        let base=base.canonicalize().expect("No se encontró Angular"); let mut archivos=Vec::new();recorrer(&base,&base,&mut archivos);
        for (rel,path) in archivos {
            println!("cargo:rerun-if-changed={}",path.display());
            let (ruta,asset)=if rel=="index.html" {
                let index=fs::read_to_string(&path).expect("index.html inválido");
                assert!(index.contains("<base href=\"/\""),"El base href de Angular debe ser /");
                let index=index.replace("<base href=\"/\"","<base href=\"/escritorio/\"");
                let destino=out.join("escritorio-index.html");fs::write(&destino,index).unwrap();("/escritorio/".to_owned(),destino)
            }else{(format!("/escritorio/{rel}"),path)};
            codigo.push_str(&format!("{:?} => Some(({:?}, include_bytes!({:?}))),\n",ruta,mime(&rel),asset.to_string_lossy()));
        }
    }else{println!("cargo:warning=No hay compilación web; ejecuta npm run build antes de iniciar el servidor LAN.");}
    codigo.push_str("_ => None } }\n");fs::write(out.join("escritorio-assets.rs"),codigo).expect("No se pudieron integrar los assets web");
    tauri_build::build()
}
