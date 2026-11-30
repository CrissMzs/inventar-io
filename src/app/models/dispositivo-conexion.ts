/** Identificación visual aproximada. Nunca se utiliza para autorizar una sesión. */
export type IconoDispositivo = 'iphone' | 'ipad' | 'windows' | 'linux' | 'mac' | 'samsung' | 'flip' | 'fold' | 'android' | 'tablet' | 'chromeos' | 'movil' | 'pc';
export interface DispositivoConexion { icono: IconoDispositivo; nombre: string; }
export function identificarDispositivo(agente: string, cliente?: 'movil' | 'escritorio'): DispositivoConexion {
  const ua = agente || '';
  if (/\biPad(?:OS)?\b/i.test(ua)) return { icono:'ipad', nombre:'iPad' };
  if (/\biPhone\b/i.test(ua)) return { icono:'iphone', nombre:'iPhone' };
  if (/\biPod\b/i.test(ua)) return { icono:'movil', nombre:'iPod touch' };
  if (/Windows Phone/i.test(ua)) return { icono:'movil', nombre:'Windows Phone' };
  // Los modelos solo se clasifican si aparecen explícitamente en el User-Agent.
  if (/\bSM-F(?:700|707|711|721|731|741|761|766|776)[A-Z0-9]*\b|\bGalaxy\s+Z\s+Flip\b/i.test(ua)) return { icono:'flip', nombre:'Samsung Galaxy Z Flip' };
  if (/\bSM-F(?:900|907|916|926|936|946|956|966|971|976)[A-Z0-9]*\b|\bGalaxy\s+(?:Z\s+)?Fold\b/i.test(ua)) return { icono:'fold', nombre:'Samsung Galaxy Z Fold' };
  if (/\bSM-[TX]\d{3,4}[A-Z0-9]*\b|\bGalaxy\s+Tab\b/i.test(ua)) return { icono:'tablet', nombre:'Samsung Galaxy Tab' };
  if (/\bSM-[A-Z]\d{3,4}[A-Z0-9]*\b|\bSAMSUNG\b|\bGalaxy\s+[AS]\d+\b/i.test(ua)) return { icono:'samsung', nombre:'Samsung Galaxy' };
  if (/Android/i.test(ua)) {
    if (/\bTablet\b/i.test(ua) || !/\bMobile\b/i.test(ua)) return { icono:'tablet', nombre:'Android · Tablet o dispositivo sin identificar' };
    return { icono:'android', nombre:'Android' };
  }
  if (/Windows/i.test(ua)) return { icono:'windows', nombre:'Windows' };
  if (/Macintosh|Mac OS X/i.test(ua)) return { icono:'mac', nombre:'macOS' };
  if (/\bCrOS\b/i.test(ua)) return { icono:'chromeos', nombre:'ChromeOS' };
  if (/Linux|X11/i.test(ua)) return { icono:'linux', nombre:'Linux' };
  if (cliente === 'movil' || /Mobile/i.test(ua)) return { icono:'movil', nombre:'Dispositivo móvil' };
  return { icono:'pc', nombre:'Computadora' };
}
