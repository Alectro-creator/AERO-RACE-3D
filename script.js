import * as THREE from 'three';
import prior from './baseline.mjs';
import verified from './verified.mjs';
import {particleCloud, brute, spatial, equalPairs} from './proximity.mjs';
import {DISTANCE,DT,CONFIG,initial,step,raceConfig} from './physics.mjs';
import {RaceAudio} from './audio.mjs';
import {VoiceControl} from './voice.mjs';
const sound=new RaceAudio();
const $=id=>document.getElementById(id), host=$('scene');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9acbf0);scene.fog=new THREE.FogExp2(0xaacbe3,0.00065);
const camera=new THREE.PerspectiveCamera(65,1,0.3,4000);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));host.prepend(renderer.domElement);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
scene.add(new THREE.HemisphereLight(0xd8ecff,0x99775a,2));const sun=new THREE.DirectionalLight(0xffe6c1,3);sun.position.set(-100,200,50);scene.add(sun);
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.52,metalness:.12,...extra});
const dark=mat(0x162b42), silver=mat(0xc7d8e5,{metalness:.65}), glass=mat(0x14364a,{metalness:.6,roughness:.19});
const add=(parent,g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;};
// Forma alar procedural: contorno de 2D extruido a una placa 3D.
function wing(points,depth){const s=new THREE.Shape();points.forEach(([x,z],i)=>i?s.lineTo(x,z):s.moveTo(x,z));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false});g.rotateX(Math.PI/2);g.translate(0,depth/2,0);return g;}
function aircraft(color){const root=new THREE.Group(), body=mat(color), accent=mat(0xf0f6ff);scene.add(root);
 const hull=new THREE.LatheGeometry([[-7,0],[-6.2,.45],[-3.5,1.05],[0,1.25],[3.8,1.05],[6.2,.82],[7,0]].map(([y,r])=>new THREE.Vector2(r,y)),24);hull.rotateX(Math.PI/2);add(root,hull,body);
 add(root,wing([[-1,-2],[-6.8,2.7],[-6.4,3.5],[-1,2.6],[1,2.6],[6.4,3.5],[6.8,2.7],[1,-2]],.3),body,0,-.1,0);
 add(root,wing([[-.6,3.6],[-3.2,5.9],[-3.0,6.4],[3,6.4],[3.2,5.9],[.6,3.6]],.22),accent,0,.15,0);
 const fin=wing([[0,2.4],[3,5.3],[3,6.1],[0,5.7]],.2);fin.rotateZ(Math.PI/2);add(root,fin,body,0,.5,0);
 const canopy=add(root,new THREE.SphereGeometry(1,24,14),glass,0,.95,-2.1);canopy.scale.set(.79,.77,1.85);
 for(const x of [-.64,.64]){const g=new THREE.CylinderGeometry(.52,.54,1.4,18);g.rotateX(Math.PI/2);add(root,g,silver,x,0,6.25);const nozzle=new THREE.CircleGeometry(.43,18);add(root,nozzle,new THREE.MeshBasicMaterial({color:0x9ce8ff}),x,0,7);}
 return {root,canopy};}
const planes=[aircraft(0x1688ef),aircraft(0xffce19)];
// Cañón provisional: relieve generado matemáticamente, sin descargar modelos.
const terrainGeo=new THREE.PlaneGeometry(1100,2600,100,200);terrainGeo.rotateX(-Math.PI/2);terrainGeo.translate(0,0,-950);
const pos=terrainGeo.attributes.position, colors=[];const sand=new THREE.Color(0xb58b62), rock=new THREE.Color(0x8e553a), peak=new THREE.Color(0xd0a27a), col=new THREE.Color();
for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i);const wall=Math.max(0,Math.abs(x)-76-13*Math.sin(z*.012));const y=Math.min(240,wall*.86)*(0.77+.21*Math.sin(z*.023)+.12*Math.cos(x*.11+z*.018))+4*Math.sin(x*.1)*Math.cos(z*.055);pos.setY(i,y);col.copy(sand).lerp(rock,Math.min(1,y/85)).lerp(peak,Math.max(0,(y-110)/160));colors.push(col.r,col.g,col.b);}terrainGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));terrainGeo.computeVertexNormals();const terrainMesh=add(scene,terrainGeo,mat(0xffffff,{vertexColors:true,roughness:1,metalness:0}));
const ringmat=new THREE.MeshBasicMaterial({color:0x6cf0ff});for(let s=225;s<DISTANCE;s+=225)add(scene,new THREE.TorusGeometry(46,.65,6,48),ringmat,0,120,-s);
const finish=add(scene,new THREE.TorusGeometry(49,1.9,10,64),new THREE.MeshBasicMaterial({color:0xfff1a0}),0,120,-DISTANCE);
// Partículas: versión inicial sin optimizar (una Mesh por partícula).
const rainbow=[0xff354f,0xff9d20,0xffeb38,0x52f87f,0x3ec9ff,0x795cff,0xf25dff], pink=[0xff328e,0xff8dca,0xffc5e7];
const particleGeometry=new THREE.IcosahedronGeometry(.55,0), palettes=[rainbow,pink].map(p=>p.map(color=>new THREE.MeshBasicMaterial({color})));
const bursts=[], batches=[];let particleMode='instanced';
const instancedMaterial=new THREE.MeshBasicMaterial({color:0xffffff});
function burst(i){const {root}=planes[i];let batch=null;
 if(particleMode==='instanced'){const mesh=new THREE.InstancedMesh(particleGeometry,instancedMaterial,350);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);batch={mesh,items:[]};batches.push(batch);}
 for(let j=0;j<350;j++){const a=j*2.399963,u=1-2*(j+.5)/350,r=Math.sqrt(1-u*u),speed=12+((j*71)%50);const p=batch?new THREE.Object3D():add(scene,particleGeometry,palettes[i][j%palettes[i].length],root.position.x,root.position.y,root.position.z);p.position.copy(root.position);const x={p,v:new THREE.Vector3(Math.cos(a)*r,u,Math.sin(a)*r).multiplyScalar(speed),age:0,batch,color:palettes[i][j%palettes[i].length].color};bursts.push(x);if(batch)batch.items.push(x);}
 syncBatches();}
function syncBatches(){for(const b of batches){let n=0;for(const x of b.items){if(x.age>=3)continue;x.p.updateMatrix();b.mesh.setMatrixAt(n,x.p.matrix);b.mesh.setColorAt(n,x.color);n++;}b.mesh.count=n;b.mesh.instanceMatrix.needsUpdate=true;if(b.mesh.instanceColor)b.mesh.instanceColor.needsUpdate=true;}}
function clearBursts(){for(const b of bursts)if(!b.batch)scene.remove(b.p);bursts.length=0;for(const b of batches){scene.remove(b.mesh);b.mesh.dispose();}batches.length=0;}
function pruneBatches(){for(let i=batches.length-1;i>=0;i--){const b=batches[i];if(b.items.every(x=>x.age>=3)){scene.remove(b.mesh);b.mesh.dispose();batches.splice(i,1);}}}
let activeConfig=CONFIG, racePrepared=false, states=CONFIG.map(initial), moves=[null,null], selected=0, inside=false, running=false,t=0,acc=0, winner=null, last=performance.now(), samples=[];
const notice=s=>{$('notice').textContent=s;$('notice').hidden=!s;$('xrRaceStatus').textContent=s||'Carrera en curso';};
function reset(){sound.stop();running=false;t=0;acc=0;winner=null;racePrepared=false;activeConfig=CONFIG;states=CONFIG.map(initial);moves=[null,null];clearBursts();notice('Preparados para la carrera');updatePlanes();telemetry();updateCamera();updateRaceInfo();}
function updatePlanes(){planes.forEach(({root,canopy},i)=>{root.position.set(CONFIG[i].lane,120,-states[i].s);root.rotation.set(0,0,0);const m=moves[i];if(m){const f=Math.min(1,(t-m.start)/2.2);if(m.kind==='roll')root.rotation.z=2*Math.PI*f;else if(m.kind==='bank')root.rotation.z=.65*Math.sin(f*2*Math.PI);else root.rotation.x=.3*Math.sin(f*2*Math.PI);if(f>=1)moves[i]=null;}canopy.visible=!((inside||renderer.xr.isPresenting)&&i===selected);});}
const camPos=new THREE.Vector3(), target=new THREE.Vector3(), up=new THREE.Vector3();
function updateCamera(){const p=planes[selected].root;p.updateMatrixWorld(true);if(inside){camPos.set(0,1.38,-2.4);target.set(0,1.38,-80);p.localToWorld(camPos);p.localToWorld(target);up.set(0,1,0).applyQuaternion(p.quaternion);}else{camPos.copy(p.position).add(new THREE.Vector3(8,12,30));target.copy(p.position).add(new THREE.Vector3(0,0,-38));up.set(0,1,0);}camera.position.copy(camPos);camera.up.copy(up);camera.lookAt(target);}
function telemetry(){states.forEach((p,i)=>{$('speed'+i).textContent=(p.v*3.6).toFixed(0)+' km/h';$('data'+i).textContent=`${p.s.toFixed(0)} m · alt. 120 m · a ${p.a.toFixed(2)} m/s²`+(p.finish===null?'':` · meta ${p.finish.toFixed(2)} s`);$('progress'+i).value=p.s;});$('clock').textContent=t.toFixed(2)+' s';$('hudread').textContent=`${(states[selected].v*3.6).toFixed(0)} km/h  /  ALT 120 m`;}
function tick(){const crossed=[];states.forEach((p,i)=>{if(step(p,activeConfig[i],t))crossed.push(i);});t+=DT;updatePlanes();for(const i of crossed){burst(i);sound.burst(i);}if(winner===null&&crossed.length){winner=crossed.sort((a,b)=>states[a].finish-states[b].finish)[0];notice('¡Ganador: avión '+CONFIG[winner].name+'!');}if(states.every(p=>p.finish!==null)&&bursts.length===0){running=false;acc=0;sound.stop();}}
function animate(now,xrFrame){if(bench){benchmarkFrame(now);return;}const delta=Math.min(.1,Math.max(0,(now-last)/1000));const frame=now-last;last=now;if(frame>0&&frame<1000)samples.push(frame);
 if(running){acc+=delta;while(acc>=DT){acc-=DT;tick();if(!running)break;}for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.age+=delta;b.v.y-=9.81*delta;b.p.position.addScaledVector(b.v,delta);b.p.scale.setScalar(Math.max(.05,1-b.age/3));if(b.age>=3){if(!b.batch)scene.remove(b.p);bursts.splice(i,1);}}pruneBatches();syncBatches();telemetry();}if(running&&states.some(p=>p.finish===null)){sound.update(states[selected].v);}else sound.stop();updateCamera();if(renderer.xr.isPresenting){updateXR();renderer.render(scene,xrCamera);recordXR(xrFrame);}else renderer.render(scene,camera);
 if(samples.length>=120){const s=samples.slice().sort((a,b)=>a-b), p50=s[Math.ceil(.5*s.length)-1],p95=s[Math.ceil(.95*s.length)-1];const r=renderer.info.render,m=renderer.info.memory;const vals=[(1000/p50).toFixed(1),`${p50.toFixed(1)} / ${p95.toFixed(1)} ms`,r.calls,r.triangles,`${m.geometries} / ${m.textures}`];$('metrics').querySelectorAll('dd').forEach((e,i)=>e.textContent=vals[i]);samples=[];}
}
function updateRaceInfo(){
 $('raceConditions').textContent=racePrepared?`Empuje de esta carrera: Azul ${(activeConfig[0].thrust/1000).toFixed(2)} kN · Amarillo ${(activeConfig[1].thrust/1000).toFixed(2)} kN`:'Nueva carrera: empuje variable ±8 % por avión.';
 $('xrAircraft').textContent=`Cabina: avión ${CONFIG[selected].name}`;
 for(const b of document.querySelectorAll('[data-xr-plane]'))b.setAttribute('aria-pressed',String(Number(b.dataset.xrPlane)===selected));
}
function beginRace(){if(bench||busy)return;if(states.every(p=>p.finish!==null))reset();if(running)return;const fresh=!racePrepared;if(fresh){activeConfig=raceConfig();states=activeConfig.map(initial);racePrepared=true;updateRaceInfo();telemetry();}running=true;if(winner===null)notice('');sound.unlock().then(ok=>{if(ok&&running&&!bench&&states.some(p=>p.finish===null)){sound.start();if(fresh)sound.launch();}});}
function pauseRace(){if(bench||busy)return;running=false;acc=0;sound.stop();notice('Carrera en pausa');}
function selectView(i,v){selected=i;inside=!!v;for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===`${i},${Number(inside)}`));$('hud').hidden=!inside;$('viewLabel').textContent=`A0${i+1} · ${inside?'CABINA':'EXTERIOR'}`;updatePlanes();updateCamera();updateRaceInfo();if(renderer.xr.isPresenting)updateXR();}
function acrobat(kind){if(!running||states[selected].finish!==null||moves[selected])return;moves[selected]={kind,start:t};sound.whoosh(kind);}
function toggleSound(){sound.setEnabled(!sound.enabled);for(const id of ['soundToggle','xrSound']){const b=$(id);b.textContent=sound.enabled?'Sonido: activado':'Sonido: silenciado';b.setAttribute('aria-pressed',String(sound.enabled));}if(sound.enabled)sound.unlock().then(ok=>{if(ok&&running&&!bench&&states.some(p=>p.finish===null))sound.start();});}
$('start').onclick=beginRace;$('pause').onclick=pauseRace;$('reset').onclick=reset;$('soundToggle').onclick=toggleSound;
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>selectView(...btn.dataset.view.split(',').map(Number));
for(const b of document.querySelectorAll('[data-move]'))b.onclick=()=>acrobat(b.dataset.move);
new ResizeObserver(()=>{if(renderer.xr.isPresenting)return;const w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}}).observe(host);
// Instrumentación de línea base: sin optimizar ni cambiar la carga gráfica.
let bench=null, evidence=null, paired=verified.baselineRepetida, optimized=verified.optimizada, diagnostic=verified.algoritmos, disposal=verified.dispose, busy=false;
const fmt=n=>Number(n).toFixed(3);
function countGeometry(root,unique=false){let V=0,T=0;const seen=new Set();root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry;if(unique&&seen.has(g))return;seen.add(g);V+=g.attributes.position.count;T+=(g.index?g.index.count:g.attributes.position.count)/3;});return {V,T};}
function simulate(c,dt){const p=initial(c);let k=0;while(p.finish===null&&k*dt<120){step(p,c,k*dt,dt);k++;}if(p.finish===null)throw Error('No llegó a meta');return p;}
let geoRows=[], physicsRows=[];
function geometryAndPhysics(){
 geoRows=[['Avión azul',countGeometry(planes[0].root)],['Avión amarillo',countGeometry(planes[1].root)],['Terreno',{V:terrainGeo.attributes.position.count,T:terrainGeo.index.count/3}],['Escena sin partículas (mallas)',countGeometry(scene)],['Escena sin partículas (recursos únicos)',countGeometry(scene,true)]];
 $('geometryReport').innerHTML=geoRows.map(([name,x])=>`<tr><td>${name}</td><td>${x.V}</td><td>${x.T}</td></tr>`).join('');
 physicsRows=CONFIG.map(c=>{const a=simulate(c,DT),b=simulate(c,DT/2);return {avion:c.name,dt120:a.finish,dt240:b.finish,diferencia:Math.abs(a.finish-b.finish),velocidadFinalMS:a.v};});
 $('physicsReport').innerHTML=physicsRows.map(x=>`<tr><td>${x.avion}</td><td>${fmt(x.dt120)} s</td><td>${fmt(x.dt240)} s</td><td>${fmt(x.diferencia)} s</td></tr>`).join('');
}
function setBenchControls(active){document.querySelectorAll('.controls button,#baseline,#optimized,#algorithm,#disposeTest,#dracoTest,#dracoToggle').forEach(b=>b.disabled=active);if(!active&&typeof dracoDecoded!=='undefined')$('dracoToggle').disabled=!dracoDecoded;}
function startBaseline(mode='mesh'){if(bench||busy||renderer.xr.isPresenting)return;voice.stop('Micrófono desactivado para la auditoría.');terrainMesh.geometry=terrainGeo;if(dracoDecoded)$('dracoToggle').textContent='Usar terreno Draco';reset();particleMode=mode;running=false;states=CONFIG.map(c=>simulate(c,DT));t=Math.max(...states.map(p=>p.finish));updatePlanes();telemetry();$('hud').hidden=true;planes.forEach(p=>p.canopy.visible=true);camera.position.set(0,152,-1700);camera.up.set(0,1,0);camera.lookAt(0,120,-1800);notice('Auditoría: 700 partículas');$('viewLabel').textContent='CÁMARA DE PRUEBA';burst(0);burst(1);bench={mode,n:0,frames:[],calls:[],tris:[],cpu:[],last:null,viewport:[renderer.domElement.width,renderer.domElement.height],hidden:false};setBenchControls(true);$('exportAudit').disabled=true;$('auditStatus').textContent='Midiendo: calentamiento y 180 frames…';}
function restoreAfterBench(){bench=null;setBenchControls(false);reset();particleMode='instanced';$('hud').hidden=!inside;$('viewLabel').textContent=`A0${selected+1} · ${inside?'CABINA':'EXTERIOR'}`;last=performance.now();samples=[];}
function benchmarkFrame(now){const b=bench;const dt=b.last===null?null:now-b.last;b.last=now;if(document.hidden||b.hidden||renderer.domElement.width!==b.viewport[0]||renderer.domElement.height!==b.viewport[1]){restoreAfterBench();$('auditStatus').textContent='Prueba cancelada: mantén visible la pestaña y el tamaño fijo.';$('exportAudit').disabled=!(paired||optimized||diagnostic||disposal);return;}
 const cpuStart=performance.now();const phase=.35+.6*(b.n%180)/179;bursts.forEach((x,i)=>{const origin=planes[i<350?0:1].root.position;x.p.position.copy(origin).addScaledVector(x.v,phase);x.p.position.y-=.5*9.81*phase*phase;x.p.scale.setScalar(1-phase/3);});syncBatches();renderer.render(scene,camera);const cpuMs=performance.now()-cpuStart;const r=renderer.info.render,m=renderer.info.memory;
 if(b.n>=30&&dt!==null){b.frames.push(dt);b.calls.push(r.calls);b.tris.push(r.triangles);b.cpu.push(cpuMs);}b.n++;
 if(b.frames.length<180)return;
 const sorted=b.frames.slice().sort((a,c)=>a-c),q=p=>sorted[Math.ceil(p*sorted.length)-1];const avg=x=>x.reduce((a,c)=>a+c,0)/x.length;
 const result={cpuUpdateRenderMediaMs:avg(b.cpu),fpsP50:1000/q(.5),frameP50ms:q(.5),frameP95ms:q(.95),drawCallsMedia:avg(b.calls),drawCallsMin:Math.min(...b.calls),drawCallsMax:Math.max(...b.calls),triangulosMedia:avg(b.tris),geometrias:m.geometries,texturas:m.textures,particulas:bursts.length,frames:b.frames.length};
 const run={version:'07-'+b.mode,fecha:new Date().toISOString(),navegador:navigator.userAgent,viewportPx:b.viewport,pixelRatio:renderer.getPixelRatio(),warmupFrames:30,modelo:CONFIG,geometria:geoRows,fisica:physicsRows,resultado:result,frameTimesMs:b.frames,drawCalls:b.calls,triangulos:b.tris,cpuUpdateRenderMs:b.cpu};
 if(b.mode==='mesh')paired=run;else optimized=run;refreshComparison();
 restoreAfterBench();$('auditStatus').textContent='Medición '+b.mode+' registrada. Guarda la evidencia JSON.';$('exportAudit').disabled=false;
}
function refreshComparison(){const before=paired||prior;const after=optimized;const keys=Object.keys(before.resultado);if(after&&!keys.includes('cpuUpdateRenderMediaMs'))keys.push('cpuUpdateRenderMediaMs');const cell=(r,k)=>r?.resultado[k]===undefined?'—':fmt(r.resultado[k]);$('baselineReport').innerHTML=keys.map(k=>`<tr><td>${k}</td><td>${cell(prior,k)}</td><td>${cell(paired,k)}</td><td>${cell(after,k)}</td></tr>`).join('');if(after){const same=JSON.stringify(before.viewportPx)===JSON.stringify(after.viewportPx)&&before.pixelRatio===after.pixelRatio&&before.navegador===after.navegador;const drop=100*(1-after.resultado.drawCallsMedia/before.resultado.drawCallsMedia);$('comparisonStatus').textContent=`Reducción de draw calls: ${drop.toFixed(2)} %. ${same?'Viewport, pixelRatio y navegador coinciden.':'ATENCIÓN: las condiciones registradas difieren; repite las dos pruebas V03 sin cambiar la ventana.'} El instancing agrupa el culling: el total de triángulos visibles puede variar levemente. CPU = actualización y envío de comandos, no tiempo GPU.`;}}
$('baseline').onclick=()=>startBaseline('mesh');$('optimized').onclick=()=>startBaseline('instanced');
document.addEventListener('visibilitychange',()=>{if(bench&&document.hidden)bench.hidden=true;});
$('exportAudit').onclick=()=>{const data={version:'07',baselineOriginal:prior,baselineRepetida:paired,optimizada:optimized,algoritmos:diagnostic,dispose:disposal,draco:dracoEvidence};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='aero_race_evidencia_v07.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function runWorker(points,start,end){return new Promise((resolve,reject)=>{const w=new Worker('./proximity-worker.mjs',{type:'module'});const timeout=setTimeout(()=>{w.terminate();reject(Error('Tiempo de espera excedido'));},20000);w.onmessage=e=>{clearTimeout(timeout);w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(timeout);w.terminate();reject(Error(e.message));};w.postMessage({points,start,end});});}
$('algorithm').onclick=async()=>{if(bench||busy)return;voice.stop('Micrófono desactivado para la prueba.');busy=true;setBenchControls(true);$('algorithmStatus').textContent='Calculando proximidad y verificando pares…';try{const points=particleCloud(), n=points.length/3;const timed=fn=>{const t=performance.now(),r=fn();return {...r,ms:performance.now()-t};};brute(points);spatial(points);const repeat=fn=>{const runs=Array.from({length:7},()=>timed(fn));return {...runs[0],ms:runs.map(x=>x.ms).sort((a,b)=>a-b)[3]};};const a=repeat(()=>brute(points)),b=repeat(()=>spatial(points));const start=performance.now();const parts=await Promise.all([runWorker(points,0,n/2),runWorker(points,n/2,n)]);const workerMs=performance.now()-start;const workerPairs=parts.flatMap(x=>x.pairs).sort((a,b)=>a-b);diagnostic={N:n,radiusM:3,repeticiones:7,brute:{ms:a.ms,checks:a.checks,pairs:a.pairs.length},spatial:{ms:b.ms,checks:b.checks,pairs:b.pairs.length},worker:{ms:workerMs,checks:parts.reduce((s,x)=>s+x.checks,0),pairs:workerPairs.length,workers:2},sameAlgorithms:equalPairs(a.pairs,b.pairs),sameWorkers:equalPairs(b.pairs,workerPairs)};$('algorithmReport').innerHTML=[['Fuerza bruta',diagnostic.brute],['Spatial hash',diagnostic.spatial],['Spatial hash · 2 Workers',diagnostic.worker]].map(([k,v])=>`<tr><td>${k}</td><td>${v.checks}</td><td>${v.pairs}</td><td>${fmt(v.ms)}</td></tr>`).join('');$('algorithmStatus').textContent=`Pares idénticos (bruta/hash): ${diagnostic.sameAlgorithms?'SÍ':'NO'} · Pares idénticos (hash/Workers): ${diagnostic.sameWorkers?'SÍ':'NO'}. Worker incluye creación, mensajes y combinación.`;$('exportAudit').disabled=false;}catch(e){$('algorithmStatus').textContent='Error: '+e.message;}finally{busy=false;setBenchControls(false);}};
$('disposeTest').onclick=()=>{if(bench||busy)return;voice.stop('Micrófono desactivado para la prueba.');reset();renderer.render(scene,camera);const before=renderer.info.memory.geometries;const g=new THREE.Group();scene.add(g);const materials=[];for(let i=0;i<12;i++){const m=new THREE.MeshBasicMaterial({color:0xffffff});materials.push(m);const o=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),m);o.position.copy(camera.position).add(new THREE.Vector3(i*.1,-2,-8));o.frustumCulled=false;g.add(o);}renderer.render(scene,camera);const allocated=renderer.info.memory.geometries;scene.remove(g);renderer.render(scene,camera);const removed=renderer.info.memory.geometries;g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});materials.forEach(m=>m.dispose());renderer.render(scene,camera);const freed=renderer.info.memory.geometries;disposal={before,allocated,removed,freed,pass:freed===before&&allocated>before&&removed===allocated};$('disposeStatus').textContent=`Geometrías: inicial ${before} → creadas ${allocated} → solo remove ${removed} → dispose ${freed}. ${disposal.pass?'Recursos liberados correctamente.':'Revisa el resultado.'}`;$('exportAudit').disabled=false;};
refreshComparison();
$('algorithmReport').innerHTML=[['Fuerza bruta',diagnostic.brute],['Spatial hash',diagnostic.spatial],['Spatial hash · 2 Workers',diagnostic.worker]].map(([k,v])=>`<tr><td>${k}</td><td>${v.checks}</td><td>${v.pairs}</td><td>${fmt(v.ms)}</td></tr>`).join('');
$('algorithmStatus').textContent='Resultados reales V03: pares idénticos en los tres métodos. Con 700 partículas, el costo de construir la cuadrícula y crear Workers supera el ahorro de comparaciones.';
$('disposeStatus').textContent=`Evidencia V03: inicial ${disposal.before} → creadas ${disposal.allocated} → remove ${disposal.removed} → dispose ${disposal.freed}. Recursos liberados: SÍ.`;
$('auditStatus').textContent='Evidencias V03 restauradas (mediciones reales del 02/12/2026).';$('exportAudit').disabled=false;



// Criterio 7: exportación, compresión, lectura y sustitución opcional del mismo terreno.
let dracoEvidence=null, dracoDecoded=null, dracoOriginalFile=null, dracoCompressedFile=null;
const DRACO_BASE='https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/';
function loadEncoder(){if(typeof window.DracoEncoderModule==='function')return Promise.resolve();return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=DRACO_BASE+'draco_encoder.js';script.onload=()=>typeof window.DracoEncoderModule==='function'?resolve():reject(Error('El codificador no se inicializó'));script.onerror=()=>{script.remove();reject(Error('No se pudo descargar el codificador Draco. Comprueba Internet.'));};document.head.appendChild(script);});}
function downloadFile(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('dracoTest').onclick=async()=>{
 if(bench||busy||renderer.xr.isPresenting)return;
 voice.stop('Micrófono desactivado para la compresión.');busy=true;setBenchControls(true);$('dracoTest').disabled=true;$('dracoToggle').disabled=true;$('dracoOriginal').disabled=true;$('dracoCompressed').disabled=true;
 $('dracoStatus').textContent='Cargando el codificador y comprimiendo el terreno…';
 let decoder=null, decoded=null;
 try{
  // Exporta siempre el original procedural, no una geometría ya cuantizada.
  const source=new THREE.Mesh(terrainGeo,terrainMesh.material);
  const [{GLTFExporter},{DRACOExporter},{DRACOLoader}]=await Promise.all([import('three/addons/exporters/GLTFExporter.js'),import('three/addons/exporters/DRACOExporter.js'),import('three/addons/loaders/DRACOLoader.js'),loadEncoder()]);
  const original=await new GLTFExporter().parseAsync(source,{binary:true,onlyVisible:true});
  if(!(original instanceof ArrayBuffer))throw Error('La exportación GLB no produjo datos binarios');
  const t0=performance.now();const compressed=new DRACOExporter().parse(source,{quantization:[16,10,10,12,12],exportUvs:true,exportNormals:true,exportColor:true});const encodingMs=performance.now()-t0;
  decoder=new DRACOLoader();decoder.setDecoderPath(DRACO_BASE);decoder.setDecoderConfig({type:'js'});
  const t1=performance.now();decoded=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('La decodificación excedió el tiempo de prueba')),30000);decoder.parse(compressed.buffer.slice(compressed.byteOffset,compressed.byteOffset+compressed.byteLength),g=>{clearTimeout(timer);resolve(g);},e=>{clearTimeout(timer);reject(e);});});const decodingMs=performance.now()-t1;
  const originalTriangles=terrainGeo.index.count/3,decodedTriangles=decoded.index?decoded.index.count/3:decoded.attributes.position.count/3;
  if(decodedTriangles!==originalTriangles||!['position','normal','color','uv'].every(k=>decoded.getAttribute(k)))throw Error('La geometría decodificada no conserva los atributos o triángulos requeridos');
  terrainMesh.geometry=terrainGeo;if(dracoDecoded)dracoDecoded.dispose();dracoDecoded=decoded;decoded=null;
  dracoOriginalFile=new Blob([original],{type:'model/gltf-binary'});dracoCompressedFile=new Blob([compressed],{type:'application/octet-stream'});
  dracoEvidence={fecha:new Date().toISOString(),originalBytes:dracoOriginalFile.size,compressedBytes:dracoCompressedFile.size,reduccionPct:100*(1-dracoCompressedFile.size/dracoOriginalFile.size),originalTriangles,decodedTriangles,originalVertices:terrainGeo.attributes.position.count,decodedVertices:dracoDecoded.attributes.position.count,encodingMs,decodingMs,formatos:['GLB sin compresión','DRC'],atributos:['posición','normal','color','UV','índices'],decodificacionCorrecta:true};
  $('dracoReport').innerHTML=`<tr><td>GLB original</td><td>${dracoEvidence.originalBytes.toLocaleString('es-PE')}</td><td>${originalTriangles}</td></tr><tr><td>DRC comprimido</td><td>${dracoEvidence.compressedBytes.toLocaleString('es-PE')}</td><td>${decodedTriangles}</td></tr>`;
  $('dracoStatus').textContent=`Reducción: ${dracoEvidence.reduccionPct.toFixed(2)} %. Decodificación verificada: ${decodedTriangles} triángulos. Codificación ${encodingMs.toFixed(1)} ms; lectura y decodificación ${decodingMs.toFixed(1)} ms (incluye carga inicial del decodificador). La cuantización puede alterar ligeramente las coordenadas y colores.`;
  $('dracoToggle').textContent='Usar terreno Draco';$('exportAudit').disabled=false;
 }catch(e){if(decoded)decoded.dispose();$('dracoStatus').textContent='No se completó la prueba: '+e.message+' No se registraron datos nuevos.';}finally{if(decoder)decoder.dispose();busy=false;setBenchControls(false);$('dracoTest').disabled=false;$('dracoToggle').disabled=!dracoDecoded;$('dracoOriginal').disabled=!dracoOriginalFile;$('dracoCompressed').disabled=!dracoCompressedFile;}
};
$('dracoToggle').onclick=()=>{if(bench||busy||renderer.xr.isPresenting||!dracoDecoded)return;const useDraco=terrainMesh.geometry!==dracoDecoded;terrainMesh.geometry=useDraco?dracoDecoded:terrainGeo;$('dracoToggle').textContent=useDraco?'Restaurar terreno original':'Usar terreno Draco';};
$('dracoOriginal').onclick=()=>{if(dracoOriginalFile)downloadFile(dracoOriginalFile,'terreno_original.glb');};
$('dracoCompressed').onclick=()=>{if(dracoCompressedFile)downloadFile(dracoCompressedFile,'terreno_draco.drc');};

// Criterio 8: WebXR nativo o emulación IWER integrada, cargada bajo demanda.
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
const xrRig=new THREE.Group(),xrCamera=new THREE.PerspectiveCamera(65,1,.3,4000);xrRig.add(xrCamera);scene.add(xrRig);
let xrSession=null,emulatedDevice=null,xrLoading=false,xrStarting=false,xrFrames=0,xrViews=0,xrStartTime=0,yaw=0,pitch=0;
const headEuler=new THREE.Euler(0,0,0,'YXZ'),headQuaternion=new THREE.Quaternion();
function updateXR(){planes.forEach((p,i)=>p.canopy.visible=i!==selected);const plane=planes[selected].root;plane.updateMatrixWorld(true);xrRig.position.set(0,1.38,-2.4);plane.localToWorld(xrRig.position);xrRig.quaternion.copy(plane.quaternion);xrRig.updateMatrixWorld(true);planes[selected].canopy.visible=false;}
function rotateHead(dx,dy,center=false){if(!emulatedDevice||!xrSession)return;yaw=center?0:yaw+dx;pitch=center?0:THREE.MathUtils.clamp(pitch+dy,-1.2,1.2);headEuler.set(pitch,yaw,0,'YXZ');headQuaternion.setFromEuler(headEuler);emulatedDevice.quaternion.set(headQuaternion.x,headQuaternion.y,headQuaternion.z,headQuaternion.w);}
function recordXR(frame){if(!xrSession||!frame)return;try{const ref=renderer.xr.getReferenceSpace();const pose=ref&&frame.getViewerPose(ref);if(!pose)return;xrFrames++;xrViews=pose.views.length;if(xrFrames===1||xrFrames%30===0){const mode=emulatedDevice?'IWER emulado':'WebXR externo/nativo';const msg=`Sesión immersive-vr activa · ${mode} · ${xrViews} vista(s) XR · ${xrFrames} frames con pose válida · ${((performance.now()-xrStartTime)/1000).toFixed(1)} s`; $('xrProof').textContent=msg;$('xrLive').textContent=msg;}}catch(e){console.warn('Pose XR:',e);}}
async function checkXR(){if(xrSession||xrLoading||xrStarting)return;const b=$('vr');try{const supported=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr');b.disabled=!supported;b.textContent=supported?'Entrar en VR':'VR no disponible';$('vrEmulator').disabled=!!emulatedDevice;$('vrStatus').textContent=supported?(emulatedDevice?'Emulador IWER listo. Pulsa Entrar en VR.':'Sesión immersive-vr disponible.'):'Sin visor detectado. Pulsa Activar emulador integrado.';}catch(e){b.disabled=true;$('vrEmulator').disabled=false;$('vrStatus').textContent='Soporte no detectado. Puedes activar el emulador: '+e.message;}}
$('vrEmulator').onclick=async()=>{if(bench||busy||xrLoading||xrSession||xrStarting)return;xrLoading=true;$('vrEmulator').disabled=true;$('vr').disabled=true;$('vrStatus').textContent='Cargando IWER…';try{const {XRDevice,metaQuest3}=await import('./xr-emulator.mjs').then(m=>m.loadIWER());const device=new XRDevice(metaQuest3);device.installRuntime({forceInstall:true});device.stereoEnabled=true;device.fovy=Math.PI/2;device.position.set(0,1.6,0);device.quaternion.set(0,0,0,1);if(!await navigator.xr.isSessionSupported('immersive-vr'))throw Error('El runtime no ofrece immersive-vr');emulatedDevice=device;}catch(e){$('vrStatus').textContent='No se pudo cargar IWER: '+e.message+'. Comprueba Internet y vuelve a intentar.';$('vrEmulator').disabled=false;xrLoading=false;return;}xrLoading=false;await checkXR();};
function restoreXR(){voice.stop('Micrófono desactivado al salir de VR.');xrSession=null;xrStarting=false;const result=xrFrames?`Última sesión finalizada · ${emulatedDevice?'IWER emulado':'WebXR externo/nativo'} · ${xrViews} vista(s) · ${xrFrames} frames con pose válida.`:'Sesión finalizada sin fotogramas XR verificados.';$('xrOverlay').hidden=true;$('xrProof').textContent=result;updatePlanes();$('hud').hidden=!inside;updateRaceInfo();setBenchControls(false);$('dracoTest').disabled=false;$('vrEmulator').disabled=!!emulatedDevice;$('vr').disabled=false;$('vr').textContent='Entrar en VR';$('vrStatus').textContent='Sesión immersive-vr finalizada.';if(renderer.domElement.parentNode!==host)host.prepend(renderer.domElement);renderer.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();last=performance.now();samples=[];}
$('vr').onclick=async()=>{if(bench||busy||xrLoading||xrStarting)return;if(xrSession){await xrSession.end();return;}xrStarting=true;$('vr').disabled=true;$('vrEmulator').disabled=true;try{const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});xrSession=session;xrFrames=0;xrViews=0;xrStartTime=performance.now();yaw=0;pitch=0;if(emulatedDevice)emulatedDevice.quaternion.set(0,0,0,1);updateXR();await renderer.xr.setSession(session);session.addEventListener('end',()=>setTimeout(restoreXR,0),{once:true});setBenchControls(true);$('dracoTest').disabled=true;$('vr').textContent='Salir de VR';$('vr').disabled=false;$('vrStatus').textContent='Sesión immersive-vr activa; comprobando poses XR.';$('xrProof').textContent='Esperando fotogramas XR…';$('xrOverlay').hidden=!emulatedDevice;updateRaceInfo();last=performance.now();samples=[];}catch(e){if(xrSession){try{await xrSession.end();}catch{}restoreXR();}xrSession=null;$('vr').disabled=false;$('vrEmulator').disabled=!!emulatedDevice;$('vrStatus').textContent='No se pudo iniciar VR: '+e.message;}finally{xrStarting=false;}};
$('xrStart').onclick=beginRace;$('xrPause').onclick=pauseRace;$('xrReset').onclick=reset;$('xrSound').onclick=toggleSound;for(const b of document.querySelectorAll('[data-xr-plane]'))b.onclick=()=>selectView(Number(b.dataset.xrPlane),true);for(const b of document.querySelectorAll('[data-xr-move]'))b.onclick=()=>acrobat(b.dataset.xrMove);$('xrExit').onclick=()=>xrSession?.end();$('xrLeft').onclick=()=>rotateHead(.15,0);$('xrRight').onclick=()=>rotateHead(-.15,0);$('xrUp').onclick=()=>rotateHead(0,.12);$('xrDown').onclick=()=>rotateHead(0,-.12);$('xrCenter').onclick=()=>rotateHead(0,0,true);
window.addEventListener('keydown',e=>{if(!xrSession||!emulatedDevice)return;const moves={ArrowLeft:[.08,0],ArrowRight:[-.08,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]};if(moves[e.key]){e.preventDefault();rotateHead(...moves[e.key]);}else if(e.key==='Escape'){e.preventDefault();xrSession.end();}else if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();running?pauseRace():beginRace();}else if(!e.repeat){if(e.key==='1'||e.key==='2')selectView(Number(e.key)-1,true);else if(['q','w','e'].includes(e.key.toLowerCase()))acrobat({q:'roll',w:'bank',e:'pitch'}[e.key.toLowerCase()]);}});
checkXR();navigator.xr?.addEventListener('devicechange',()=>{if(!xrSession)checkXR();});

// Voz: se reutilizan las mismas acciones de los botones, sin alterar la física.
function executeVoice(cmd){
 if(bench||busy||xrStarting||xrLoading)return 'Acción no disponible durante una prueba o transición.';
 if(xrSession&&cmd.view===false)return 'En VR se utiliza la cabina. Sal de VR para usar la vista exterior.';
 if(cmd.plane!==null||cmd.view!==null)selectView(cmd.plane??selected,xrSession?true:(cmd.view??inside));
 const label=CONFIG[selected].name;
 switch(cmd.action){
 case 'start':beginRace();return 'Carrera en marcha.';
 case 'pause':pauseRace();return 'Carrera en pausa.';
 case 'reset':reset();return 'Carrera reiniciada. Di Iniciar carrera.';
 case 'roll':case 'bank':case 'pitch':
  if(!running||states[selected].finish!==null)return 'El avión '+label+' debe estar compitiendo.';
  if(moves[selected])return 'Espera a que termine la acrobacia actual.';
  acrobat(cmd.action);return ({roll:'Giro completo',bank:'Balanceo',pitch:'Cabeceo'}[cmd.action])+' · avión '+label+'.';
 case 'mute':if(sound.enabled)toggleSound();return 'Sonido silenciado.';
 case 'unmute':if(!sound.enabled)toggleSound();return 'Sonido activado (atenuado mientras escucha).';
 case 'left':case 'right':case 'up':case 'down':case 'center':
  if(!xrSession||!emulatedDevice)return 'La orientación por voz está disponible en VR emulada.';
  rotateHead(...({left:[.15,0],right:[-.15,0],up:[0,.12],down:[0,-.12],center:[0,0,true]}[cmd.action]));return 'Orientación de cabina actualizada.';
 case 'stopVoice':voice.stop();return 'Micrófono desactivado.';
 case 'exitXR':if(!xrSession)return 'No hay una sesión VR activa.';xrSession.end().catch(e=>{$('xrVoiceFeedback').textContent=e.message;});return 'Saliendo de VR.';
 default:return 'Avión '+label+' · '+(xrSession||inside?'cabina':'exterior')+'.';
 }
}
const voice=new VoiceControl({
 canStart:()=>!bench&&!busy&&!xrStarting&&!xrLoading,
 onCommand:executeVoice,
 onState:(phase,message)=>{for(const id of ['voiceToggle','xrVoice']){const b=$(id);b.textContent=phase==='off'?'Activar micrófono':'Desactivar micrófono';b.setAttribute('aria-pressed',String(phase!=='off'));b.disabled=!(globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition);}for(const id of ['voiceStatus','xrVoiceStatus'])$(id).textContent=message;},
 onTranscript:(text,message)=>{for(const id of ['voiceLast','xrVoiceLast'])$(id).textContent='«'+text.slice(0,200)+'»';for(const id of ['voiceFeedback','xrVoiceFeedback'])$(id).textContent=message;},
 onListening:on=>sound.setDucked(on)
});
for(const id of ['voiceToggle','xrVoice'])$(id).onclick=()=>{if(bench||busy||xrStarting||xrLoading){$('voiceStatus').textContent='Espera a que termine la prueba o transición.';return;}if(!voice.rec)sound.unlock();voice.toggle();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)voice.stop('Micrófono desactivado al ocultar la página.');});
window.addEventListener('pagehide',()=>voice.stop());
reset();$('loading').hidden=true;geometryAndPhysics();renderer.setAnimationLoop(animate);
