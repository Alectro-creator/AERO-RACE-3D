// IWER (Meta Platforms, MIT): runtime WebXR, no es un falso modo estéreo.
// Documentación: https://meta-quest.github.io/immersive-web-emulation-runtime/getting-started.html
// Carga bajo demanda para no agregar peso a la carga inicial.
export async function loadIWER(){
  const sources=['https://cdn.jsdelivr.net/npm/iwer@2.1.0/build/iwer.module.js','https://unpkg.com/iwer@2.1.0/build/iwer.module.js','https://esm.sh/iwer@2.1.0?bundle'];
  let error;
  for(const url of sources){try{const m=await import(url);if(typeof m.XRDevice==='function'&&m.metaQuest3)return m;throw Error('Exportaciones IWER no disponibles');}catch(e){error=e;}}
  throw error;
}
