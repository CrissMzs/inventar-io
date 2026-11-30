import { Injectable, signal, NgZone, inject } from '@angular/core';
import { invoke, isTauri } from '@tauri-apps/api/core';
export interface InterfazRed { nombre: string; ip: string; }
export interface ConexionRed { ip: string; puerto: number; clave: string; url: string; }
type Solicitud = { id: string; datos: unknown };
export interface PreferenciaRed { ip: string; puerto: number; activo: boolean; }
@Injectable({providedIn:'root'})
export class RedService {
  private readonly zone = inject(NgZone);
  readonly disponible = isTauri();
  readonly interfaces = signal<InterfazRed[]>([]);
  readonly conexion = signal<ConexionRed | null>(null);
  readonly error = signal('');
  readonly ocupado = signal(false);
  readonly ip = signal('');
  readonly puerto = signal(8765);
  private procesar?: (datos: unknown) => Promise<unknown>;
  private leerPref?: () => PreferenciaRed | undefined;
  private guardarPref?: (p: PreferenciaRed) => Promise<void>;
  private iniciado = false;
  conectar(procesar: (datos: unknown) => Promise<unknown>, leer: () => PreferenciaRed | undefined, guardar: (p: PreferenciaRed) => Promise<void>): void {
    this.procesar = procesar; this.leerPref=leer; this.guardarPref=guardar;
    if (!this.disponible || this.iniciado) return;
    this.iniciado = true;
    void this.restaurar();
    this.zone.runOutsideAngular(() => void this.sondear());
  }
  private async restaurar(): Promise<void> {
    try {
      const p = this.leerPref?.();
      if (p && typeof p.ip === 'string' && Number.isInteger(p.puerto)) { this.ip.set(p.ip); this.puerto.set(p.puerto); }
      await this.refrescar();
      const actual = await invoke<ConexionRed | null>('red_estado');
      if (actual) { this.conexion.set(actual); this.ip.set(actual.ip); this.puerto.set(actual.puerto); }
      else if (p?.activo) {
        if (this.interfaces().some(i => i.ip === p.ip)) await this.iniciar();
        else this.error.set('La red guardada no está disponible. Activa tu punto de acceso, actualiza la lista y vuelve a iniciar.');
      }
    } catch(e) { this.error.set(String(e)); }
  }
  async refrescar(): Promise<void> {
    if (!this.disponible) return;
    try {
      const lista = await invoke<InterfazRed[]>('red_interfaces');
      this.interfaces.set(lista);
      if (!this.ip() && lista.length) this.ip.set(lista[0].ip);
    } catch(e) { this.error.set(String(e)); }
  }
  private async guardar(activo: boolean): Promise<void> { await this.guardarPref?.({ip:this.ip(),puerto:this.puerto(),activo}); }
  async iniciar(): Promise<void> {
    if (!this.disponible || this.ocupado() || this.conexion()) return;
    this.error.set('');
    if (!this.interfaces().some(i=>i.ip===this.ip()) || !Number.isInteger(this.puerto()) || this.puerto()<1024 || this.puerto()>65535) { this.error.set('Selecciona una red y un puerto válido (1024–65535).'); return; }
    this.ocupado.set(true);
    try { this.conexion.set(await invoke<ConexionRed>('red_iniciar',{ip:this.ip(),puerto:this.puerto()})); await this.guardar(true); }
    catch(e) { this.error.set(String(e)); }
    finally { this.ocupado.set(false); }
  }
  async detener(): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true); this.error.set('');
    try { await invoke('red_detener'); this.conexion.set(null); await this.guardar(false); }
    catch(e) { this.error.set(String(e)); }
    finally { this.ocupado.set(false); }
  }
  async copiar(): Promise<void> {
    const c=this.conexion(); if (!c) return;
    try { await navigator.clipboard.writeText(c.url); }
    catch { this.error.set('Selecciona y copia la dirección manualmente.'); }
  }
  private async sondear(): Promise<void> {
    try {
      if (this.conexion() && this.procesar) {
        const s=await invoke<Solicitud|null>('red_tomar');
        if (s) {
          const respuesta=await this.zone.run(async ()=>{
            try { return {ok:true,datos:await this.procesar!(s.datos)}; }
            catch(e) { return {ok:false,error:e instanceof Error?e.message:String(e)}; }
          });
          await invoke('red_responder',{id:s.id,respuesta});
        }
      }
    } catch(e) { this.error.set('Error de comunicación interna: '+String(e)); }
    finally { setTimeout(()=>void this.sondear(),this.conexion()?180:1000); }
  }
}
