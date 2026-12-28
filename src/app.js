import {AudioLines,Check,ChevronDown,ChevronsDown,CircleHelp,Download,Guitar,Library,Pause,Pencil,PencilLine,Play,Plus,Redo2,Repeat2,SkipBack,SkipForward,Undo2,X,FileText,Printer,Music,HardDrive,SlidersHorizontal} from 'lucide'
import {Midi} from '@tonejs/midi'
import {tunings,noteName,labels,time,base,groups,finger,rows,rowProgress,ascii} from './music.js'
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const icons={AudioLines,Check,ChevronDown,ChevronsDown,CircleHelp,Download,Guitar,Library,Pause,Pencil,PencilLine,Play,Plus,Redo2,Repeat2,SkipBack,SkipForward,Undo2,X,FileText,Printer,Music,HardDrive,SlidersHorizontal}
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+icons[name].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
$$('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const btn=(id,txt,cls='')=>'<button type="button" '+(id?'id="'+id+'"':'')+' class="'+cls+'">'+txt+'</button>'
const submit=txt=>'<button type="submit" class="primary">'+txt+'</button>'
const select=(id,label,options,value)=>'<label>'+label+'<select id="'+id+'">'+options.map(([k,v])=>'<option value="'+k+'" '+(k==value?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
const modal=$('dialog'),body=$('#body')
let toastTimer
function toast(text){
  clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3500)
}
function show(title,html,handler){
  pause()
  $('.modalTitle h2').textContent=title
  body.innerHTML=html
  $('form').onsubmit=e=>{e.preventDefault();handler?.()}
  if(!modal.open)modal.showModal()
}
$('#close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal)modal.close()}

let song,db,editing=false,history=[],future=[],events=[],lines=[]
const library=new Map()
const libraryName='tab-tape-public'
const currentKey=libraryName+'-current'
const audio=new Audio()
let mode='recording',playing=false,position=0,loop=null,rate=1,frame,origin,index,ctx,voices=[],generation=0
const storageStatus=saved=>$('#status').innerHTML=saved?icon('Check')+'Saved on this device':icon('HardDrive')+'Session only'
function save(){
  library.set(song.id,song)
  try{localStorage.setItem(currentKey,song.id)}catch{}
  if(!db)return storageStatus(false)
  try{
    const tx=db.transaction('songs','readwrite')
    tx.objectStore('songs').put(song)
    tx.oncomplete=()=>storageStatus(true)
    tx.onabort=()=>{storageStatus(false);toast('Storage unavailable. Export your edits before closing.')}
  }catch{storageStatus(false)}
}
function openSong(s){
  pause()
  if(audio.src)URL.revokeObjectURL(audio.src)
  song=s;audio.src=URL.createObjectURL(s.blob);audio.preservesPitch=true
  editing=false;history=[];future=[];loop=null
  $('#empty').hidden=true;$('main').hidden=false;$('#export').hidden=false
  position=rows(s)[0].from
  window.scrollTo(0,0)
  save();render();paint();update()
}
async function init(){
  let last
  try{
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(libraryName,1)
      req.onupgradeneeded=()=>req.result.createObjectStore('songs',{keyPath:'id'})
      req.onsuccess=()=>resolve(req.result);req.onerror=reject
    })
    const saved=await new Promise((resolve,reject)=>{
      const req=db.transaction('songs').objectStore('songs').getAll()
      req.onsuccess=()=>resolve(req.result);req.onerror=reject
    })
    saved.forEach(s=>library.set(s.id,s))
    last=localStorage.getItem(currentKey)
  }catch{db=null}
  const chosen=library.get(last)||library.values().next().value
  if(chosen)openSong(chosen)
  else $('#empty').hidden=false
}
async function decode(blob){
  const raw=await new OfflineAudioContext(1,1,22050).decodeAudioData(await blob.arrayBuffer())
  const samples=raw.getChannelData(0)
  for(let ch=1;ch<raw.numberOfChannels;ch++){
    const more=raw.getChannelData(ch)
    for(let i=0;i<samples.length;i++)samples[i]+=more[i]
  }
  for(let i=0;i<samples.length;i++)samples[i]/=raw.numberOfChannels
  return samples
}
function peaks(samples){
  const step=Math.ceil(samples.length/2400),out=[]
  for(let i=0;i<samples.length;i+=step){
    let v=0
    for(let j=i;j<Math.min(samples.length,i+step);j++)v+=samples[j]**2
    out.push(Math.sqrt(v/step))
  }
  const ref=[...out].sort((a,b)=>a-b)[Math.floor(out.length*.994)]||1
  return out.map(v=>Math.min(1,(v/ref)**.58))
}
const wave=$('#wave'),canvas=$('canvas')
const palette=$$('#palette button')
let accent
function coverColor(s){
  return palette.some(button=>button.dataset.color===s.cover)?s.cover:'ochre'
}
function applyColor(){
  const color=coverColor(song)
  document.body.dataset.color=color
  for(const b of palette)b.setAttribute('aria-pressed',String(b.dataset.color===color))
  accent=getComputedStyle(document.body).getPropertyValue('--honey').trim()
}
for(const b of palette)b.onclick=()=>{
  song.cover=b.dataset.color
  applyColor();paint();save()
}
function paint(){
  const w=wave.clientWidth,h=wave.clientHeight,dpr=devicePixelRatio
  if(!w)return
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=w*dpr;canvas.height=h*dpr}
  const g=canvas.getContext('2d'),frac=position/song.duration
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
  if(loop){g.fillStyle='#ffffff16';g.fillRect(w*loop.from/song.duration,0,w*(loop.end-loop.from)/song.duration,h)}
  const count=Math.floor(w/3.7),p=song.peaks
  for(let i=0;i<count;i++){
    const y=Math.max(2.5,h*Math.max(...p.slice(Math.floor(p.length*i/count),Math.ceil(p.length*(i+1)/count))))
    g.fillStyle=i/count<=frac?accent:'#a19b8b'
    g.beginPath();g.roundRect(w*i/count,(h-y)/2,2.4,y,2);g.fill()
  }
  $('#scrub').style.left=frac*100+'%'
}
const followButton=$('#follow'),sticky=$('#sticky')
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
let following=true,activeRow,dragging=false
// Anchor the current line below the player. As each note passes, move just
// its share of one line so the following line arrives without a page jump.
function followNote(row,column,immediate=false){
  if(!following||!row||dragging)return
  const rect=row.el.getBoundingClientRect()
  const top=sticky.offsetHeight
  const room=innerHeight-top
  const travel=clamp(room-rect.height,0,rect.height)
  const progress=reducedMotion.matches||loop?.from===row.from?0:rowProgress(row,column,position)
  const anchor=top+Math.max(0,room-rect.height-travel)*.36+travel*(1-progress)
  const delta=rect.top-anchor
  if(Math.abs(delta)<.5)return
  const jump=immediate||reducedMotion.matches||rect.bottom<top||rect.top>innerHeight
  window.scrollBy(0,jump?delta:Math.sign(delta)*Math.min(Math.abs(delta),Math.max(1,Math.abs(delta)*.18)))
}
function revealNote(){
  if(!activeRow)return
  followNote(activeRow,Number(activeRow.cursor.dataset.col)||0,true)
}
followButton.onclick=()=>{
  following=!following
  followButton.setAttribute('aria-pressed',String(following))
  if(following)revealNote()
}
function update(){
  $('#now').textContent=time(position)
  wave.setAttribute('aria-valuenow',position.toFixed(2))
  if($('#play').dataset.playing!==String(playing)){
    $('#play').dataset.playing=playing;$('#play').innerHTML=icon(playing?'Pause':'Play')
  }
  $('#play').setAttribute('aria-label',playing?'Pause':'Play')
  $('#play').title=playing?'Pause (Space)':'Play (Space)'
  for(const id of ['recording','tab','loop']){
    const on=id==='loop'?!!loop:mode===id
    $('#'+id).classList.toggle('active',on);$('#'+id).setAttribute('aria-pressed',on)
  }
  const l=lines.find(r=>position<r.end)||lines.at(-1)
  if(!l)return
  if(activeRow!==l){
    activeRow?.el.classList.remove('current')
    activeRow=l
    l.el.classList.add('current')
  }
  const col=l.cols.findLastIndex(c=>c.t<=position+.018)
  const key=col<0?0:col
  if(playing)followNote(l,key)
  if($('.cursor')!==l.cursor||l.cursor.dataset.col!=key){
    $('.cursor')?.remove()
    if(!$('#neck').hidden)highlight(l.cols[key]?.notes||[])
    $$('.lit').forEach(el=>el.classList.remove('lit'))
    if(l.cols.length){
      l.staff.append(l.cursor);l.cursor.dataset.col=key
      l.cursor.style.left=(key+.5)*100/l.count+'%'
      l.staff.querySelectorAll('[data-col="'+key+'"].note').forEach(n=>n.classList.add('lit'))
    }
  }
}
function hush(){
  for(const v of voices)try{v.stop()}catch{}
  voices=[]
}
function pluck(n,when,duration){
  const osc=ctx.createOscillator(),gain=ctx.createGain()
  osc.type='triangle';osc.frequency.value=440*2**((n.m-69+(song.cents||0)/100)/12)
  const t=Math.max(ctx.currentTime,when)
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.14,t+.006)
  gain.gain.exponentialRampToValueAtTime(.028,t+duration)
  gain.gain.linearRampToValueAtTime(0,t+duration+.04)
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+duration+.05)
  voices.push(osc);osc.onended=()=>voices=voices.filter(v=>v!==osc)
}
function tick(){
  if(!playing)return
  position=mode==='recording'?audio.currentTime:(ctx.currentTime-origin)*rate
  if(position>=(loop?.end??song.duration)||mode==='recording'&&audio.ended){
    pause();position=loop?.from??song.duration;paint();update()
    if(loop)start()
    return
  }
  if(mode==='tab'){
    while(index<events.length&&events[index].t<position+.12){
      const g=events[index++]
      if(g.t<(loop?.end??song.duration))for(const n of g.notes)pluck(n,origin+n.t/rate,n.d/rate)
    }
  }
  paint();update();frame=requestAnimationFrame(tick)
}
async function start(){
  if(playing)return
  if(loop&&(position<loop.from||position>=loop.end))position=loop.from
  if(position>=song.duration-.01)position=lines[0].from
  const token=++generation;playing=true
  try{
    if(mode==='recording'){
      audio.currentTime=position;audio.playbackRate=rate;await audio.play()
    }else{
      ctx??=new AudioContext();await ctx.resume()
      origin=ctx.currentTime-position/rate
      index=events.findIndex(g=>g.t>=position-.012)
      if(index<0)index=events.length
    }
    if(token===generation)tick()
  }catch{
    if(token===generation){pause();toast('Playback failed. Try a browser that supports this audio format.')}
  }
}
function pause(){
  playing=false;generation++;cancelAnimationFrame(frame);audio.pause();hush()
  if(song)update()
}
function seek(t,resume=playing,reveal=true){
  pause();position=clamp(t,0,song.duration)
  if(loop&&(position<loop.from||position>=loop.end))loop=null
  paint();update()
  if(reveal&&!dragging)revealNote()
  if(resume)start()
}
function toggleLoop(r){
  if(loop?.from===r.from){loop=null;paint();update()}
  else{loop=r;seek(r.from)}
}
$('#loop').onclick=()=>toggleLoop(activeRow)
$('#play').onclick=()=>playing?pause():start()
$('#rate').onchange=e=>{rate=Number(e.target.value);seek(position)}
for(const id of ['recording','tab'])$('#'+id).onclick=()=>{mode=id;seek(position)}
$('#back').onclick=()=>seek(events.findLast(g=>g.t<position-.065)?.t??0)
$('#next').onclick=()=>seek(events.find(g=>g.t>position+.02)?.t??song.duration)
let resume=false
function scrub(e){seek((e.clientX-wave.getBoundingClientRect().left)/wave.clientWidth*song.duration,false)}
wave.onpointerdown=e=>{dragging=true;resume=playing;wave.setPointerCapture(e.pointerId);scrub(e)}
wave.onpointermove=e=>{if(wave.hasPointerCapture(e.pointerId))scrub(e)}
wave.onlostpointercapture=()=>{
  dragging=false;revealNote()
  if(resume)start()
}
document.onkeydown=e=>{
  if(!song||modal.open||e.target.matches('input,select'))return
  if(e.code==='Space'&&!e.target.matches('button:focus-visible')){e.preventDefault();$('#play').click()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(position+(e.key==='ArrowLeft'?-2:2))}
  if((e.metaKey||e.ctrlKey)&&e.key==='z'){e.preventDefault();$(e.shiftKey?'#redo':'#undo').click()}
}

function highlight(notes){
  $$('.spot').forEach(el=>el.classList.remove('spot'))
  for(const n of notes){
    const el=$('#pos'+n.s+'-'+n.f)
    if(!el)continue
    el.classList.add('spot')
    const neck=$('#neck')
    if(el.offsetLeft<neck.scrollLeft||el.offsetLeft+el.offsetWidth>neck.scrollLeft+neck.clientWidth)
      neck.scrollLeft=Math.max(0,el.offsetLeft-neck.clientWidth/2)
  }
}
function fretboard(){
  const neck=$('#neck'),board=$('#board')
  const count=25-song.capo
  board.style.gridTemplateColumns='repeat('+count+',minmax(35px,1fr))'
  board.replaceChildren()
  for(let fret=0;fret<count;fret++){
    const label=document.createElement('span')
    label.textContent=fret;board.append(label)
  }
  base(song).forEach((pitch,s)=>{
    for(let f=0;f<count;f++){
      const b=document.createElement('button')
      b.id='pos'+s+'-'+f
      b.title='String '+(s+1)+', fret '+f+' · '+noteName(pitch+f)
      b.textContent=f||labels(song.tuning)[s]
      b.className=f?'':'nut'
      b.onclick=async()=>{
        pause();ctx??=new AudioContext();await ctx.resume()
        pluck({m:pitch+f},ctx.currentTime,.65)
      }
      board.append(b)
    }
  })
}
$('#fretboard').onclick=()=>{
  const neck=$('#neck')
  neck.hidden=!neck.hidden
  $('#fretboard').classList.toggle('active',!neck.hidden)
  $('#fretboard').setAttribute('aria-pressed',!neck.hidden)
  if(!neck.hidden){
    fretboard()
    highlight(activeRow?.cols[Number(activeRow.cursor.dataset.col)]?.notes||[])
  }
}
function render(){
  applyColor()
  if(!$('#neck').hidden)fretboard()
  $('#printNote').textContent='Draft · Frets relative to capo · Vertical lines group four attacks for readability.'

  events=groups(song.notes)
  $('h1').textContent=song.title;document.title=song.title+' | Tab Tape'
  $('#details').textContent=song.notes.length+' notes'
  $('#total').textContent=time(song.duration)
  wave.setAttribute('aria-valuemax',song.duration)
  $('#setup').innerHTML=icon('SlidersHorizontal')+song.tuning+(song.tuning==='Standard'?' tuning':'')+'<span>'+(song.capo?'Capo '+song.capo:'No capo')+'</span>'+icon('ChevronDown')
  $('#guide').hidden=!editing;$('#sheet').classList.toggle('editing',editing)
  $('#edit').classList.toggle('active',editing)
  $('#edit').innerHTML=editing?icon('Check')+'Done':icon('PencilLine')+'Edit tab'
  $('#undo').disabled=!history.length;$('#redo').disabled=!future.length
  $('#summary').textContent='Draft tab · '+(song.cents>0?'+':'')+song.cents+' cents'
  $('#rows').replaceChildren()
  lines=rows(song,Math.min(20,Math.max(6,4*Math.floor(($('#rows').clientWidth-90)/128))))
  for(const r of lines){
    const el=r.el=document.createElement('div')
    el.className='tabLine'
    const staff=r.staff=document.createElement('div')
    staff.className='staff'
    el.append(staff)
    r.cursor=document.createElement('div');r.cursor.className='cursor'
    staff.innerHTML=labels(song.tuning).map((s,i)=>'<div class="string" style="top:'+i*20+'%"><span>'+s+'</span></div>').join('')
    r.cols.forEach((g,i)=>{
      if(i&&i%4===0){
        const bar=document.createElement('div');bar.className='bar';bar.style.left=i*100/r.count+'%';staff.append(bar)
      }
      for(const n of g.notes){
        const b=document.createElement('button')
        b.className='note';b.dataset.col=i;b.textContent=n.f
        b.style.top=n.s*20+'%';b.style.left=(i+.5)*100/r.count+'%'
        b.title=noteName(n.m)+' · '+n.t.toFixed(2)+'s · String '+(n.s+1)+', fret '+n.f
        b.onclick=e=>{e.stopPropagation();seek(n.t,editing?false:playing,false);if(editing)editNote(n)}
        staff.append(b)
      }
    })
    staff.onclick=e=>{
      const rect=staff.getBoundingClientRect(),p=clamp((e.clientX-rect.left)/rect.width,0,1)
      const s=clamp(Math.round((e.clientY-rect.top)*5/rect.height),0,5)
      const g=r.cols[Math.min(r.cols.length-1,Math.floor(p*r.count))]
      const t=g?.t??r.from+p*(r.end-r.from)
      if(editing)editNote(g?.notes.find(n=>n.s===s),s,t)
      else seek(t,playing,false)
    }
    $('#rows').append(el)
  }
  update();paint()
}
function snap(){return {...song,notes:song.notes.map(n=>({...n}))}}
function commit(patch){
  pause();history.push(snap());if(history.length>60)history.shift();future=[]
  song={...song,...patch};loop=null;modal.close();save();render()
}
function restore(from,to){
  if(!from.length)return
  pause();to.push(snap());song=from.pop();loop=null;save();render()
}
$('#undo').onclick=()=>restore(history,future)
$('#redo').onclick=()=>restore(future,history)
$('#edit').onclick=()=>{pause();editing=!editing;render()}
$('#rename').onclick=()=>{
  show('Rename song','<label>Song name<input id="name" maxlength="90" required value="'+esc(song.title)+'"></label>'+submit('Save name'),()=>{
    const title=$('#name').value.trim()
    if(title)commit({title})
  });$('#name').select()
}
function editNote(note,s=note?.s,t=note?.t){
  const fields=select('string','String',labels(song.tuning).map((v,i)=>[i,(i+1)+' ('+v+')']),s)
  const num=(id,label,val,max,step='1',min=0)=>'<label>'+label+'<input required type="number" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"></label>'
  show(note?'Edit note':'Add note','<div class="flex">'+fields+num('fret','Fret',note?.f??0,24-song.capo)+'</div><div class="flex">'+num('start','Start (seconds)',t.toFixed(3),song.duration,'any')+num('duration','Length (seconds)',(note?.d??.35).toFixed(3),song.duration,'any',.01)+'</div><p id="warning"></p><div class="flex">'+(note?btn('remove','Delete','danger'):'')+submit('Save note')+'</div>',()=>{
    const f=+$('#fret').value,string=+$('#string').value
    let at=+$('#start').value
    if(at>=song.duration){$('#warning').textContent='Start before the recording ends.';return}
    at=events.find(g=>Math.abs(g.t-at)<.005)?.t??at
    const others=song.notes.filter(n=>n!==note)
    if(others.some(n=>n.s===string&&n.t===at)){$('#warning').textContent='That string already has a note here. Choose a different time or string.';return}
    position=at
    commit({notes:[...others,{s:string,f,m:base(song)[string]+f,t:at,d:Math.min(+$('#duration').value,song.duration-at)}]})
  })
  const preview=()=>$('#warning').textContent='Pitch '+noteName(base(song)[+$('#string').value]+Number($('#fret').value))
  $('#fret').oninput=preview
  $('#string').onchange=()=>{
    const pitch=note?.m??base(song)[s]
    const fret=pitch-base(song)[+$('#string').value]
    if(fret>=0&&fret<=24-song.capo)$('#fret').value=fret
    preview()
  }
  preview();$('#fret').select()
  if(note)$('#remove').onclick=()=>commit({notes:song.notes.filter(n=>n!==note)})
}
const settings=s=>'<div class="flex">'+select('tuning','Guitar tuning',Object.keys(tunings).map(v=>[v,v]),s?.tuning??'Standard')+select('capo','Capo',Array.from({length:13},(_,i)=>[i,i?'Fret '+i:'None']),s?.capo??0)+'</div>'
const getSettings=()=>({tuning:$('#tuning').value,capo:Number($('#capo').value)})
$('#setup').onclick=()=>show('Guitar setup',settings(song)+'<p id="warning">Changing the tuning or capo recalculates finger positions for the same pitches. You can undo this change.</p>'+submit('Apply setup'),()=>{
  const conf=getSettings()
  if(song.capo===conf.capo&&song.tuning===conf.tuning)return modal.close()
  const notes=finger(song.notes,base(conf),24-conf.capo)
  if(notes.length<song.notes.length){$('#warning').textContent='Some pitches won’t fit this setup. Try a lower capo or a different tuning.';return}
  commit({...conf,notes})
})
$('#library').onclick=()=>{
  const all=[...library.values()]
  show('Your library',all.map((s,i)=>btn('lib'+i,'<span class="miniCover" data-color="'+esc(coverColor(s))+'"></span>'+esc(s.title)+'<small>'+time(s.duration)+'</small>','item')).join('')+'<p>Recordings and edits are stored in this browser. Clearing browser data removes saved imports.</p>'+btn('new',icon('Plus')+'Import audio','primary'))
  all.forEach((s,i)=>$('#lib'+i).onclick=()=>{modal.close();openSong(s)})
  $('#new').onclick=importFile
}
let worker
modal.addEventListener('close',()=>{worker?.terminate();worker=null})
function importFile(){
  show('Import audio','<label>Recording<input required id="file" type="file" accept="audio/*,.m4a,.mp3,.wav,.aac,.flac"></label>'+settings()+
  select('threshold','Detection sensitivity',[[.51,'Lower, for noisy rooms'],[.41,'Balanced'],[.32,'Higher, for quiet picking']],.41)+
  '<p>Choose a voice memo or guitar recording. Transcription runs on this device.</p>'+submit('Create tablature'),async()=>{
    const file=$('#file').files[0],conf=getSettings(),threshold=+$('#threshold').value
    const url=URL.createObjectURL(new Blob([window.transcriber],{type:'text/javascript'}))
    show('Listening for notes','<p></p><progress max="1"></progress>'+btn('cancel','Cancel'))
    $('#body p').textContent=file.name;$('#cancel').onclick=()=>modal.close()
    const fail=msg=>{worker?.terminate();worker=null;show('Couldn’t create a tab','<p>'+esc(msg)+'</p>'+btn('retry','Try again','primary'));$('#retry').onclick=importFile}
    try{
      const job=worker=new Worker(url)
      job.onerror=e=>{if(job===worker)fail(e.message||'The transcription engine could not start. Try Chrome or Safari.')}
      URL.revokeObjectURL(url)
      const samples=await decode(file)
      if(job!==worker)return
      if(samples.length<2205)return fail('Choose a longer recording.')
      const duration=samples.length/22050,overview=peaks(samples)
      job.onmessage=({data})=>{
        if(job!==worker)return
        if(data.error)return fail(data.error)
        if(data.progress!=null){$('progress').value=data.progress;return}
        if(!data.notes.length)return fail('No playable notes found. Try higher sensitivity, a clearer recording or a lower capo.')
        job.terminate();worker=null;modal.close()
        openSong({...data,...conf,duration,peaks:overview,blob:file,title:file.name.replace(/\.[^.]+$/,'')||'Recording',id:crypto.randomUUID()})
        window.scrollTo(0,0)
      }
      const copy=samples.slice()
      job.postMessage({samples:copy,open:base(conf),maxFret:24-conf.capo,threshold},[copy.buffer])
    }catch{if(modal.open&&$('progress'))fail('Unable to read the audio in this browser. Try a WAV, MP3 or M4A file in Chrome or Safari.')}
  })
}
$('#import').onclick=$('#empty button').onclick=importFile

const nativeExport=window.webkit?.messageHandlers?.tabExport
if(nativeExport){
  // Audio opened from Files arrives as a user-selected local document.
  window.openAudio=(name,encoded)=>{
    const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0))
    const transfer=new DataTransfer()
    transfer.items.add(new File([bytes],name))
    importFile()
    $('#file').files=transfer.files
  }
}
function download(contents,ext,type){
  if(nativeExport){
    const reader=new FileReader()
    reader.onload=()=>nativeExport.postMessage({ext,title:song.title,data:reader.result.split(',')[1]})
    reader.readAsDataURL(new Blob([contents],{type}))
    modal.close()
    return
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([contents],{type}));a.download=song.title+'.'+ext;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);modal.close()
}
$('#export').onclick=()=>{
  show('Export tablature',btn('print',icon('Printer')+'Print or save PDF','item')+btn('text',icon('FileText')+'Plain text tab','item')+btn('midi',icon('Music')+'MIDI notes','item'))
  $('#text').onclick=()=>download(ascii(song),'txt','text/plain')
  $('#print').onclick=()=>{modal.close();if(nativeExport)nativeExport.postMessage({ext:'print'});else window.print()}
  $('#midi').onclick=()=>{
    const midi=new Midi(),track=midi.addTrack()
    track.instrument.number=24;track.name=song.title
    for(const n of song.notes)track.addNote({midi:n.m,time:n.t,duration:n.d,velocity:.78})
    download(midi.toArray(),'mid','audio/midi')
  }
}
$('#about').onclick=()=>{
  show('About this tab','<p>This draft uses Basic Pitch to estimate notes, then chooses playable guitar positions. Check for extra notes from room noise or harmonics.'+
  '</p><p>Recording plays your audio. Tab plays the written notes with a synthesized tone. Follow scrolls the tab as you play. Turn it off to browse freely. Select a fret number to seek, or use Edit tab to change it. Loop repeats the current line.</p><p>Read from the highest string down. Zero means an open string. Vertically aligned notes sound together. Lines group four attacks for readability.</p><p>Tab playback includes the estimated tuning offset. MIDI uses the nearest standard pitches.</p><details><summary>Open source credits</summary><pre></pre></details>')
  $('pre').textContent=window.licenses
}
let width=innerWidth
window.onresize=()=>{
  if(!song)return
  if(width!==innerWidth){
    width=innerWidth
    const looping=!!loop
    loop=null;render()
    if(looping)loop=activeRow
  }
  if(playing)revealNote()
}
init()

// Switch to an opaque backing when the controls leave the cover.
function pinControls(){
  sticky.classList.toggle('pinned',sticky.getBoundingClientRect().top<=0)
}
window.addEventListener('scroll',pinControls,{passive:true})
