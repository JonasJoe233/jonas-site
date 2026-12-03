import test from "node:test";
import assert from "node:assert/strict";
import { createHomepageLoop, arrangementAt, MUSIC_SECONDS, normalizeStems } from "../public/music/homepage.js";
import { bendCurve } from "../public/music/endless-loop.js";
import { homepagePointerBend } from "../public/music/interaction.js";

class Param {
  value=0;
  setValueAtTime(v){this.value=v;}
  linearRampToValueAtTime(v){this.value=v;}
  exponentialRampToValueAtTime(v){this.value=v;}
  setTargetAtTime(v){this.value=v;}
  cancelScheduledValues(){}
}
class Node {
  gain=new Param(); frequency=new Param(); playbackRate=new Param(); detune=new Param();
  connect(next){return next;}
  start(at){this.startedAt=at;}
  stop(){this.stopped=true;}
}
class Buffer {
  constructor(channels,length,rate){this.numberOfChannels=channels;this.length=length;this.sampleRate=rate;this.data=Array.from({length:channels},()=>new Float32Array(length));}
  getChannelData(channel){return this.data[channel];}
}
class Context {
  currentTime=10;destination=new Node();voices=[];state="suspended";
  createGain(){return new Node();}
  createOscillator(){return new Node();}
  createBuffer(channels,length,rate){return new Buffer(channels,length,rate);}
  createBufferSource(){const n=new Node();this.voices.push(n);return n;}
  async resume(){this.state="running";}
  async suspend(){this.state="suspended";}
  async close(){this.state="closed";}
}
class Offline extends Context {
  constructor(channels,length,rate){super();this.result=new Buffer(channels,length,rate);}
  async startRendering(){return this.result;}
}
test("Homepage stems share one loop clock and support crossfades without restart",async t=>{
  const keys=["AudioContext","OfflineAudioContext","document"];
  const original=keys.map(key=>Object.getOwnPropertyDescriptor(globalThis,key));
  t.after(()=>keys.forEach((key,i)=>original[i]?Object.defineProperty(globalThis,key,original[i]):delete globalThis[key]));
  globalThis.AudioContext=Context;globalThis.OfflineAudioContext=Offline;
  const doc=new EventTarget();doc.hidden=false;globalThis.document=doc;
  const loop=await createHomepageLoop();
  assert.equal(loop.playing,false);
  assert.equal(loop.ctx.voices.length,0,"no source starts before user activation");
  await loop.start();
  const voices=loop.ctx.voices;
  assert.equal(voices.length,4);
  assert.equal(voices[0].startedAt,voices[1].startedAt);
  assert.equal(voices[0].buffer.length,voices[1].buffer.length);
  assert.equal(voices[0].buffer.length,Math.round(24000*MUSIC_SECONDS),"release tails fold into a complete sixteen-bar phrase");
  assert.deepEqual(loop.arrangement,[1,0,0,0],"entrance starts with harmony only");
  loop.ctx.currentTime=70;
  loop.setReadingDepth(.8);
  assert.ok(loop.arrangement[1]>0&&loop.arrangement[2]>0&&loop.arrangement[3]>0);
  assert.ok(voices.every(v=>v.detune.value===0&&v.playbackRate.value===1),"reading never detunes or slows the track");
  loop.mute(true);
  const paused=loop.elapsed;
  loop.ctx.currentTime=130;
  assert.equal(loop.elapsed,paused,"muted time does not advance musical arrangement");
  loop.mute(false);
  assert.equal(loop.elapsed,paused);
  await loop.start();
  assert.equal(loop.ctx.voices.length,4,"resume never duplicates sources");
  doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(loop.ctx.state,"running","homepage music continues when its tab is hidden");
  doc.hidden=false;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(loop.ctx.state,"running");
  await loop.destroy();
  assert.equal(loop.ctx.state,"closed");
});
test("Quiet stems gain usable headroom without destroying the mix balance",()=>{
  const buffers=Array.from({length:4},()=>new Buffer(1,4,24000));
  buffers.forEach((buffer,i)=>buffer.data[0].set([.01*(i+1),-.02*(i+1),.005*(i+1),0]));
  const before=buffers.map(b=>b.data[0][0]);
  const result=normalizeStems(buffers);
  assert.ok(result.gain>1);
  assert.ok(result.peakBound<=.85+1e-7);
  buffers.forEach((buffer,i)=>assert.ok(Math.abs(buffer.data[0][0]/before[i]-result.gain)<1e-5));
  const large=Array.from({length:4},()=>new Buffer(1,2,24000));
  large.forEach(b=>b.data[0].set([1,-1]));
  assert.ok(normalizeStems(large).gain<1,"already loud stems are reduced to leave peak room");
});
test("Musical layers enter progressively and breathe without a boundary jump",()=>{
  assert.deepEqual(arrangementAt(0),[1,0,0,0]);
  assert.equal(arrangementAt(15)[2],0);
  assert.equal(arrangementAt(30)[3],0);
  assert.ok(arrangementAt(50)[2]>arrangementAt(30)[2]);
  for(const seconds of [10,24,30,44,58,80]){
    const before=arrangementAt(seconds-.001),after=arrangementAt(seconds+.001);
    assert.ok(before.every((gain,i)=>Math.abs(gain-after[i])<.001));
  }
  assert.deepEqual(arrangementAt(90,0).slice(0,3),arrangementAt(90,1).slice(0,3));
  assert.ok(arrangementAt(90,1)[3]<arrangementAt(90,0)[3]);
});
test("Pointer pitch has a quiet middle and symmetric two-semitone limits",()=>{
  assert.equal(bendCurve(.5),0);assert.equal(bendCurve(.4),0);
  assert.equal(bendCurve(0),200);assert.equal(bendCurve(1),-200);
  assert.ok(Math.abs(bendCurve(.2)+bendCurve(.8))<1e-10,"symmetric within floating-point rounding");
});
test("Homepage pointer bend matches the reference range and preserves its central dead zone",()=>{
  for(const y of [340,400,500,600,660])assert.ok(Math.abs(homepagePointerBend(y,1000))<1e-10);
  assert.equal(homepagePointerBend(0,1000),200);
  assert.equal(homepagePointerBend(1000,1000),-200);
  assert.equal(homepagePointerBend(0,0),0);
  for(let y=0;y<=1000;y+=10)assert.ok(Math.abs(homepagePointerBend(y,1000))<=200);
});
