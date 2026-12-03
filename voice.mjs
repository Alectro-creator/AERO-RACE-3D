// Reconocimiento de voz opt-in. No se guarda audio ni se envían transcripciones desde la app.
export function parseCommand(raw){
 let s=String(raw).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
 s=s.replace(/^(?:por favor|aero race)\s+/,'').replace(/\s+por favor$/,'');
 const result={plane:null,view:null,action:null};
 const prefix=s.match(/^(?:(?:seleccionar|selecciona|cambiar a)\s+)?(?:el )?(?:avion )?(azul|amarillo)(?:\s+|$)/);
 if(prefix){result.plane=prefix[1]==='azul'?0:1;s=s.slice(prefix[0].length).trim();}
 s=s.replace(/^(?:y|luego)\s+/,'');
 const view=s.match(/^(?:vista (?:desde la )?|camara )?(exterior|cabina|interior)(?:\s+|$)/);
 if(view){result.view=view[1]==='exterior'?false:true;s=s.slice(view[0].length).trim().replace(/^(?:y|luego)\s+/,'');}
 const aliases={
  start:/^(?:iniciar|inicia|comenzar|comienza|continuar|continua|reanudar|reanuda)(?: (?:la )?carrera)?$/,
  pause:/^(?:pausar|pausa|detener|deten)(?: (?:la )?carrera)?$/,
  reset:/^(?:reiniciar|reinicia|restablecer)(?: (?:la )?carrera)?$/,
  roll:/^(?:giro completo|giro 360(?: grados)?|giro de 360(?: grados)?|giro de trescientos sesenta(?: grados)?|girar|gira|giro)$/,
  bank:/^(?:balanceo|balancear|balancea)$/,
  pitch:/^(?:cabeceo|cabecear|cabecea)$/,
  mute:/^(?:silenciar|silencia|desactivar sonido|apagar sonido)$/,
  unmute:/^(?:activar sonido|enciende el sonido|restaurar sonido)$/,
  left:/^(?:mirar|mira) (?:a la )?izquierda$/,
  right:/^(?:mirar|mira) (?:a la )?derecha$/,
  up:/^(?:mirar|mira) (?:hacia )?arriba$/,
  down:/^(?:mirar|mira) (?:hacia )?abajo$/,
  center:/^(?:centrar|centra)(?: (?:la )?vista)?$/,
  stopVoice:/^(?:desactivar microfono|apagar microfono|dejar de escuchar)$/,
  exitXR:/^salir (?:de )?(?:vr|v r|realidad virtual)$/
 };
 if(s){result.action=Object.keys(aliases).find(k=>aliases[k].test(s))||null;if(!result.action)return null;}
 return result.plane!==null||result.view!==null||result.action?result:null;
}
export class VoiceControl{
 constructor({onCommand,onState,onTranscript,onListening,canStart,Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition}){
  Object.assign(this,{onCommand,onState,onTranscript,onListening,canStart,Recognition});this.rec=null;this.phase='off';this.supported=!!Recognition;this.setState('off',this.supported?'Micrófono desactivado.':'Reconocimiento no disponible en este navegador. Usa los controles manuales.');
 }
 setState(phase,msg){this.phase=phase;this.onState(phase,msg);}
 toggle(){if(this.rec)this.stop();else this.start();}
 start(){if(!this.supported||this.rec||!this.canStart())return;let r;try{r=new this.Recognition();}catch(e){this.setState('off','No se pudo crear el reconocimiento: '+e.message);return;}
  this.rec=r;r.lang='es-PE';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;
  this.setState('starting','Solicitando permiso del micrófono…');this.onListening(true);
  r.onstart=()=>{if(this.rec===r&&this.phase==='starting')this.setState('listening','Escuchando comandos en español…');};
  r.onresult=e=>{if(this.rec!==r||this.phase!=='listening')return;for(let i=e.resultIndex;i<e.results.length;i++){if(!e.results[i].isFinal)continue;const text=e.results[i][0].transcript.trim();const cmd=parseCommand(text);let message;try{message=cmd?this.onCommand(cmd):'Comando no reconocido. Usa las frases de ayuda.';}catch(err){message='No se pudo ejecutar: '+err.message;}this.onTranscript(text,message);if(this.phase!=='listening')break;}};
  r.onerror=e=>{if(this.rec!==r)return;const errors={'not-allowed':'Permiso de micrófono denegado. Habilítalo en Chrome.','service-not-allowed':'Servicio de voz no autorizado.','audio-capture':'No se detectó un micrófono disponible.','network':'Error de red del servicio de voz. Comprueba Internet.','no-speech':'No se detectó voz. Activa el micrófono e inténtalo otra vez.','aborted':'Reconocimiento interrumpido.','language-not-supported':'Idioma no disponible en el servicio de reconocimiento.'};this.finish(r,errors[e.error]||'Error de voz: '+e.error);try{r.abort();}catch{}};
  r.onend=()=>{if(this.rec===r)this.finish(r,'Micrófono desactivado. Pulsa Activar para volver a escuchar.');};
  try{r.start();}catch(e){this.finish(r,'No se pudo iniciar el micrófono: '+e.message);}
 }
 finish(r,msg){if(this.rec!==r)return;this.rec=null;this.onListening(false);this.setState('off',msg);}
 stop(msg='Micrófono desactivado.'){const r=this.rec;if(!r)return;this.finish(r,msg);try{r.abort();}catch{}}
}
