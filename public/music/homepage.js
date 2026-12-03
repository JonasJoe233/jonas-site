import { createEndlessLoop, wrapTail } from "./endless-loop.js";

// An original 16-bar composition: Dm9 / Bbmaj7 / Fmaj9 / Cadd9,
// then Gm9 / Bbmaj7 / Em7b5 / A7sus4-A7, resolving across the seam.
// No recordings, game assets, or code from the reference site.
export const MUSIC_BPM = 72;
export const MUSIC_SECONDS = 64 * 60 / MUSIC_BPM;
// One gain for all stems preserves their musical balance. Bound the complete
// mix at its maximum layer gains, rather than boosting four tracks separately.
export function normalizeStems(buffers, maxGains=[1,.64,.64,.38], targetPeak=.85) {
  if (!buffers.length || buffers.length!==maxGains.length) throw new Error("Invalid stem mix");
  const length=buffers[0].length;
  if (buffers.some(buffer=>buffer.length!==length)) throw new Error("Stems must be synchronized");
  const channels=buffers.map(buffer=>buffer.getChannelData(0));
  let bound=0;
  for (let i=0;i<length;i++) {
    let sum=0;
    for (let stem=0;stem<channels.length;stem++) sum+=Math.abs(channels[stem][i])*maxGains[stem];
    bound=Math.max(bound,sum);
  }
  const gain=bound>0 ? Math.min(8,targetPeak/bound) : 1;
  for (const buffer of buffers) for (let ch=0;ch<buffer.numberOfChannels;ch++) {
    const data=buffer.getChannelData(ch);
    for (let i=0;i<data.length;i++) data[i]*=gain;
  }
  return {gain,peakBound:bound*gain};
}
const ease = (a,b,value) => {
  const t=Math.min(1,Math.max(0,(value-a)/(b-a)));
  return t*t*(3-2*t);
};
export function arrangementAt(seconds,depth=0) {
  const t=Math.max(0,seconds);
  // The first minute builds; subsequent passages breathe rather than climb forever.
  const breathe=t<80?1:.78+.22*Math.cos((t-80)*Math.PI*2/180);
  const reading=Math.min(1,Math.max(0,depth));
  return [
    1,
    ease(10,30,t)*.64,
    ease(24,58,t)*(.4+.24*breathe),
    ease(44,80,t)*(.26+.12*breathe)*(1-reading*.3),
  ];
}
export async function createHomepageLoop() {
  const sampleRate = 24000;
  const beat = 60 / MUSIC_BPM;
  const duration = MUSIC_SECONDS;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  function tone(ctx, at, frequency, length, type, peak,attack=.05) {
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at); oscillator.stop(at + length + 0.05);
  }
  async function render(write) {
    const ctx = new OfflineAudioContext(1, Math.round((duration + 3) * sampleRate), sampleRate);
    write(ctx);
    return ctx.startRendering();
  }
  const chords = [
    [53,57,60,64],[53,57,62,65],[52,57,60,67],[52,55,60,62],
    [53,57,62,65],[53,57,62,65],[55,58,62,64],[55,57,62,64],
  ];
  const roots=[38,34,41,36,43,34,40,33];
  const pad = await render(ctx => chords.forEach((chord,i) => {
    if(i===7){
      chord.forEach(midi=>tone(ctx,56*beat,hz(midi),4*beat,"sine",.045,.5));
      [55,57,61,64].forEach(midi=>tone(ctx,60*beat,hz(midi),4*beat+1.3,"sine",.045,.5));
    }else chord.forEach(midi => tone(ctx,i*8*beat,hz(midi),8*beat+2.2,"sine",.045,.8));
  }));
  const bass=await render(ctx=>roots.forEach((midi,i)=>{
    tone(ctx,i*8*beat,hz(midi),6*beat,"sine",.11,.16);
    tone(ctx,(i*8+6)*beat,hz(midi+12),1.8*beat,"sine",.035,.09);
  }));
  // Restful motifs with answers and rests, not a high-register note every half-beat.
  const phrases=[
    [[1,69,1],[3,72,2],[6,76,1]], [[1,74,2],[5,72,1],[7,69,.8]],
    [[2,69,1],[4,67,2],[7,64,.8]], [[1,67,1],[3,69,2],[6,64,1]],
    [[1,69,2],[4,74,1],[6,77,1]], [[2,74,1],[4,72,2],[7,69,.8]],
    [[1,67,1],[4,70,1],[6,76,1]], [[1,74,1],[5,73,.8],[6,69,1.5]],
  ];
  const melody=await render(ctx=>phrases.forEach((phrase,i)=>phrase.forEach(([offset,midi,length])=>{
    const at=(i*8+offset)*beat;
    tone(ctx,at,hz(midi),length*beat+1.1,"sine",.1,.035);
    tone(ctx,at,hz(midi)*2,length*beat*.45,"sine",.012,.018);
    tone(ctx,at,hz(midi)*3,length*beat*.16,"sine",.005,.009);
    tone(ctx,at+.25,hz(midi),length*beat+1.5,"sine",.025,.05);
    tone(ctx,at+.5,hz(midi),length*beat+1.8,"sine",.011,.05);
  })));
  const pulse=await render(ctx=>{
    for(let bar=0;bar<16;bar++){
      tone(ctx,bar*4*beat,hz(26),.35,"sine",.075,.015);
      tone(ctx,(bar*4+2)*beat,hz(38),.16,"sine",.025,.012);
      for(const offset of [.5,1.5,2.5,3.5]){
        tone(ctx,(bar*4+offset)*beat,hz(86),.045,"triangle",.009,.008);
      }
    }
  });
  const scratch=new OfflineAudioContext(1,1,sampleRate);
  const buffers=[pad,bass,melody,pulse].map(buffer=>wrapTail(scratch,buffer,duration));
  normalizeStems(buffers);
  const loop=await createEndlessLoop({
    stems: buffers.map((buffer,i)=>({buffer,gain:i===0?1:0})),
    rate:1,volume:.85,range:0,fade:2,fadeIn:2.4,pauseWhenHidden:false,
  });
  let startTime;
  let pausedAt;
  let pausedSeconds=0;
  let depth=0;
  let timer;
  let disposed=false;
  const elapsed=()=>startTime===undefined?0:Math.max(0,(pausedAt??loop.ctx.currentTime)-startTime-pausedSeconds);
  const update=()=>loop.setScene(arrangementAt(elapsed(),depth));
  const start=async()=>{
    await loop.start();
    if(disposed)return;
    if(startTime===undefined)startTime=loop.ctx.currentTime;
    else if(pausedAt!==undefined){pausedSeconds+=loop.ctx.currentTime-pausedAt;pausedAt=undefined;}
    if(!timer)timer=setInterval(update,500);
    update();
  };
  const mute=on=>{
    if(on&&pausedAt===undefined&&startTime!==undefined)pausedAt=loop.ctx.currentTime;
    if(!on&&pausedAt!==undefined){pausedSeconds+=loop.ctx.currentTime-pausedAt;pausedAt=undefined;}
    loop.mute(on);
  };
  return {...loop,start,mute,
    get playing(){return loop.playing;},
    get cents(){return loop.cents;},
    setReadingDepth(value){depth=Math.min(1,Math.max(0,value));update();},
    get arrangement(){return arrangementAt(elapsed(),depth);},
    get elapsed(){return elapsed();},
    async destroy(){disposed=true;clearInterval(timer);await loop.destroy();},
  };
}
