import * as tf from '@tensorflow/tfjs'
import {setWasmPaths} from '@tensorflow/tfjs-backend-wasm'
import {outputToNotesPoly} from '@spotify/basic-pitch'
import FFT from 'fft.js'
import {finger} from './music.js'
import graph from '../node_modules/@spotify/basic-pitch/model/model.json'
import weights from '../node_modules/@spotify/basic-pitch/model/group1-shard1of1.bin'
import plain from '../node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm'
import simd from '../node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm'

const rate=22050
const url=data=>URL.createObjectURL(new Blob([data],{type:'application/wasm'}))
const fast=url(simd)
setWasmPaths({'tfjs-backend-wasm.wasm':url(plain),'tfjs-backend-wasm-simd.wasm':fast,'tfjs-backend-wasm-threaded-simd.wasm':fast})
// Circular mean of detuning across the strongest spectral peaks.
// Skip ambiguous estimates and quiet windows.
function detune(x){
  const N=8192,fft=new FFT(N),bins=fft.createComplexArray(),buf=new Float32Array(N)
  const power=i=>bins[i*2]**2+bins[i*2+1]**2
  let cx=0,cy=0,sum=0
  for(let t=0;t+4096<x.length;t+=Math.max(4096,Math.floor(x.length/500))){
    for(let j=0;j<4096;j++)buf[j]=x[t+j]*(.5-.5*Math.cos(2*Math.PI*j/4096))
    fft.realTransform(bins,buf)
    let k=29
    for(let j=30;j<450;j++)if(power(j)>power(k))k=j
    const a=power(k-1),b=power(k),c=power(k+1)
    if(b<.001||a>=b||c>=b)continue
    const hz=(k+.5*(a-c)/(a-2*b+c))*rate/N
    const angle=2*Math.PI*12*Math.log2(hz/440),w=Math.pow(b,.25)
    cx+=Math.cos(angle)*w;cy+=Math.sin(angle)*w;sum+=w
  }
  return Math.hypot(cx,cy)>.42*sum?Math.round(Math.atan2(cy,cx)*100/(2*Math.PI)):0
}

async function analyze({samples,open,threshold,maxFret}){
  const cents=detune(samples), ratio=2**(-cents/1200)
  const x=new Float32Array(Math.floor(samples.length/ratio))
  for(let i=0;i<x.length;i++){
    const pos=i*ratio,j=Math.floor(pos)
    x[i]=samples[j]+((samples[j+1]??samples[j])-samples[j])*(pos-j)
  }
  if(!await tf.setBackend('wasm').catch(()=>false))await tf.setBackend('cpu')
  const model=await tf.loadGraphModel(tf.io.fromMemory({
    modelTopology:graph.modelTopology,weightSpecs:graph.weightsManifest[0].weights,weightData:weights.buffer
  }))
  // Basic Pitch uses 172 frames per window, with 15 frames of context at each edge.
  const f=[],o=[],hop=36164,step=hop/142/rate*ratio
  for(let start=-3840;start<x.length-3840;start+=hop){
    const block=new Float32Array(43844)
    block.set(x.subarray(Math.max(start,0),start+43844),Math.max(0,-start))
    tf.tidy(()=>{
      const [frames,onsets]=model.execute(tf.tensor3d(block,[1,43844,1]),['Identity_1','Identity_2'])
      f.push(...frames.arraySync()[0].slice(15,-15))
      o.push(...onsets.arraySync()[0].slice(15,-15))
    })
    postMessage({progress:Math.min(.95,(start+hop)/x.length)})
  }
  const raw=outputToNotesPoly(f,o,.44,.27,6,true,1350,65,false,5)
    .filter(n=>n.amplitude>=threshold && n.startFrame*step<samples.length/rate)
    .sort((a,b)=>a.startFrame-b.startFrame)
  // Suppress weaker harmonics and re-detections in a fading sustain.
  const notes=[],last=new Map()
  function energy(t){
    let total=0
    for(let i=Math.max(0,Math.floor(t*rate));i<Math.min(samples.length,(t+.06)*rate);i++)
      total+=samples[i]**2
    return total
  }
  for(let i=0;i<raw.length;){
    const t=raw[i].startFrame*step,cluster=[]
    while(i<raw.length && raw[i].startFrame*step-t<.072)cluster.push(raw[i++])
    const keep=[]
    for(const n of cluster.sort((a,b)=>b.amplitude-a.amplitude)){
      const prior=last.get(n.pitchMidi),lower=last.get(n.pitchMidi-12)
      if(lower && lower.t+lower.d>t && lower.a>n.amplitude*1.1)continue
      if(prior && Math.abs(prior.t+prior.d-t)<.05 && energy(t+.01)<energy(t-.075)*.72){
        prior.d=t+n.durationFrames*step-prior.t
        continue
      }
      if(keep.length===6 || keep.some(p=>p.pitchMidi===n.pitchMidi ||
        ([12,19,24].includes(n.pitchMidi-p.pitchMidi)&&p.amplitude>n.amplitude*1.08)))continue
      keep.push(n)
      const note={t,m:n.pitchMidi,a:n.amplitude,d:Math.min(n.durationFrames*step,samples.length/rate-t)}
      notes.push(note);last.set(note.m,note)
    }
  }
  const tab=finger(notes,open,maxFret)
  postMessage({notes:tab,cents})
}
self.onmessage=({data})=>analyze(data).catch(e=>postMessage({error:e.message}))
