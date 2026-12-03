import test from "node:test";
import assert from "node:assert/strict";
import { createHomepageLoop } from "../public/music/homepage.js";
import { bendCurve } from "../public/music/endless-loop.js";

class Param {
  value=0;
  setValueAtTime(v){this.value=v;}
  linearRampToValueAtTime(v){this.value=v;}
  exponentialRampToValueAtTime(v){this.value=v;}
  setTargetAtTime(v){this.value=v;}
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
  assert.equal(voices.length,2);
  assert.equal(voices[0].startedAt,voices[1].startedAt);
  assert.equal(voices[0].buffer.length,voices[1].buffer.length);
  assert.equal(voices[0].buffer.length,441000,"release tails fold into the ten-second loop");
  loop.setScene([1,.7]);loop.setBend(-150);
  assert.equal(voices[0].detune.value,-150);
  assert.equal(voices[1].detune.value,-150);
  await loop.start();
  assert.equal(loop.ctx.voices.length,2,"resume never duplicates sources");
  doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(loop.ctx.state,"suspended");
  doc.hidden=false;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(loop.ctx.state,"running");
  await loop.destroy();
  assert.equal(loop.ctx.state,"closed");
});
test("Pointer pitch has a quiet middle and symmetric two-semitone limits",()=>{
  assert.equal(bendCurve(.5),0);assert.equal(bendCurve(.4),0);
  assert.equal(bendCurve(0),200);assert.equal(bendCurve(1),-200);
  assert.ok(Math.abs(bendCurve(.2)+bendCurve(.8))<1e-10,"symmetric within floating-point rounding");
});
