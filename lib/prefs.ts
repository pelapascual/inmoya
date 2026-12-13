// Preferencias de letra y modo (claro/oscuro), guardadas en el dispositivo.
export const PREF_KEY = 'iy_pref';
/** Se corre en el <head> antes de pintar, así no hay parpadeo al cargar. */
export const PREF_SCRIPT = `try{var p=JSON.parse(localStorage.getItem('${PREF_KEY}')||'{}'),d=document.documentElement;if(p.fs&&p.fs!=='m')d.dataset.fs=p.fs;if(p.th==='light'||p.th==='dark')d.dataset.theme=p.th}catch(e){}`;

// Propiedades por fila (3, 4 o 5): ver lib/cols.ts.
export const COLS_KEY = 'iy_cols';
export const COLS_SCRIPT = `try{var c=localStorage.getItem('${COLS_KEY}');if(c==='3'||c==='4'||c==='5')document.documentElement.dataset.cols=c}catch(e){}`;
