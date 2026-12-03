// Síntesis original Web Audio: no archivos ni descargas externas.
export class RaceAudio {
  constructor(){this.enabled=true;this.ducked=false;this.ctx=null;this.engine=null;this.noise=null;this.master=null;}
  async unlock(){if(!this.enabled)return false;try{
    if(!this.ctx){const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)return false;const c=this.ctx=new C();this.master=c.createGain();this.master.gain.value=this.ducked?.05:.28;this.master.connect(c.destination);
      this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }if(this.ctx.state!=='running')await this.ctx.resume();return this.enabled&&this.ctx.state==='running';
  }catch{return false;}}
  setEnabled(on){this.enabled=on;if(this.master)this.master.gain.setTargetAtTime(on?(this.ducked?.05:.28):0,this.ctx.currentTime,.025);if(!on)this.stop();}
  setDucked(on){this.ducked=on;if(this.master)this.master.gain.setTargetAtTime(this.enabled?(on?.05:.28):0,this.ctx.currentTime,.025);}
  start(){if(!this.enabled||!this.ctx||this.ctx.state!=='running'||this.engine)return;const c=this.ctx, n=c.createBufferSource(), f=c.createBiquadFilter(), o=c.createOscillator(), og=c.createGain(), g=c.createGain();n.buffer=this.noise;n.loop=true;f.type='lowpass';f.frequency.value=450;o.type='triangle';o.frequency.value=70;og.gain.value=.16;g.gain.value=0;n.connect(f);f.connect(g);o.connect(og);og.connect(g);g.connect(this.master);n.start();o.start();g.gain.setTargetAtTime(.32,c.currentTime,.09);this.engine={n,f,o,g};}
  update(v){if(!this.engine)return;const c=this.ctx,e=this.engine;e.f.frequency.setTargetAtTime(250+v*4,c.currentTime,.12);e.o.frequency.setTargetAtTime(45+v*.55,c.currentTime,.12);}
  stop(){if(!this.engine)return;const e=this.engine;this.engine=null;const t=this.ctx.currentTime;e.g.gain.setTargetAtTime(0,t,.04);e.n.stop(t+.18);e.o.stop(t+.18);}
  tone(hz,delay,length,type='sine',volume=.23){const c=this.ctx;if(!this.enabled||!c||c.state!=='running')return;const t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+length);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+length+.02);}
  whoosh(kind){if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;const c=this.ctx,t=c.currentTime,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();n.buffer=this.noise;f.type='bandpass';f.Q.value=.7;f.frequency.setValueAtTime(kind==='roll'?650:380,t);f.frequency.exponentialRampToValueAtTime(1400,t+.22);f.frequency.exponentialRampToValueAtTime(220,t+.6);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.6,t+.12);g.gain.exponentialRampToValueAtTime(.001,t+.65);n.connect(f);f.connect(g);g.connect(this.master);n.start(t);n.stop(t+.7);}
  burst(i){if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;const c=this.ctx,t=c.currentTime,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();n.buffer=this.noise;f.type='lowpass';f.frequency.setValueAtTime(i===0?1900:2600,t);f.frequency.exponentialRampToValueAtTime(100,t+.75);g.gain.setValueAtTime(.85,t);g.gain.exponentialRampToValueAtTime(.001,t+.85);n.connect(f);f.connect(g);g.connect(this.master);n.start();n.stop(t+.88);(i===0?[523,659,784,1047]:[440,660,880]).forEach((hz,j)=>this.tone(hz,.08+j*.07,.32,'sine',.18));}
  launch(){this.tone(440,0,.16);this.tone(660,.17,.22);}
}
