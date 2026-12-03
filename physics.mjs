// Modelo longitudinal, unidades SI. Sin viento; sustentación = peso.
export const DISTANCE = 1800, DT = 1/120, RHO = 1.225;
export const CONFIG = [
 {name:'Azul', mass:3200, thrust:21500, cd:0.085, area:12, initialV:85, lane:-15},
 {name:'Amarillo', mass:3000, thrust:19800, cd:0.078, area:12, initialV:85, lane:15}
];
export function initial(c){return {s:0,v:c.initialV,a:0,drag:0,finish:null};}
export function step(p,c,t,dt=DT){
 if(p.finish!==null)return false;
 const drag=0.5*RHO*c.cd*c.area*p.v*p.v;
 p.drag=drag; p.a=(c.thrust-drag)/c.mass;
 p.v+=p.a*dt; const prev=p.s; p.s+=p.v*dt;
 if(p.s>=DISTANCE){p.finish=t+dt*(DISTANCE-prev)/(p.s-prev);p.s=DISTANCE;return true;}
 return false;
}

// Condiciones de competición: cada avión tiene una variación independiente
// de empuje de ±8 %. CONFIG permanece intacta para validar y auditar.
export function raceConfig(random=Math.random){
 return CONFIG.map(c=>({...c,thrust:c.thrust*(.92+.16*random())}));
}
