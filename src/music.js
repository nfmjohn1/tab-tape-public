export const tunings = {
  Standard: [64,59,55,50,45,40],
  'Drop D': [64,59,55,50,45,38],
  'Half step down': [63,58,54,49,44,39],
  'Whole step down': [62,57,53,48,43,38],
  'Open G': [62,59,55,50,43,38],
  'Open D': [62,57,54,50,45,38],
  DADGAD: [62,57,55,50,45,38]
}
const keys = 'C C# D Eb E F F# G Ab A Bb B'.split(' ')
export const noteName = m => keys[m%12]+(Math.floor(m/12)-1)
export const labels = t => tunings[t].map((m,i)=> i===0 && m===64?'e':keys[m%12])
export const time = t => Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
export const base = song => tunings[song.tuning].map(m=>m+song.capo)
export function groups(notes) {
  const out=[]
  for(const n of [...notes].sort((a,b)=>a.t-b.t || a.m-b.m)){
    if(out.at(-1)?.t!==n.t)out.push({t:n.t,notes:[]})
    out.at(-1).notes.push(n)
  }
  return out
}

// Enumerate physically compact voicings, including alternate strings. An
// unavailable note costs more than any ordinary fret shift.
function voicings(chord,open,maxFret){
  const candidates=[]
  const walk=(i,used,shape,cost,lo=25,hi=0)=>{
    if(i===chord.length){
      candidates.push({shape,cost,hand:hi?(lo+hi)/2:0})
      return
    }
    const n=chord[i]
    open.forEach((p,s)=>{
      const fret=n.m-p
      if(fret<0||fret>maxFret||used&(1<<s))return
      const low=fret?Math.min(fret,lo):lo,high=Math.max(hi,fret)
      if(high-low>5)return
      const cross=shape.at(-1)?.s<s?2:0
      const reach=Math.max(0,high-low-3)
      walk(i+1,used|(1<<s),[...shape,{...n,s,f:fret}],cost+fret*.11+cross+reach*reach,low,high)
    })
    walk(i+1,used,shape,cost+40+10*(n.a??1),lo,hi)
  }
  walk(0,0,[],0)
  candidates.sort((a,b)=>a.cost-b.cost)
  return candidates.filter(c=>c.cost<candidates[0].cost+16).slice(0,24)
}

// Beam search over neighboring attacks avoids committing to a fingering
// before seeing which strings the rest of the phrase needs.
export function finger(notes,open,maxFret=22) {
  let states=[{hand:3,playing:[],cost:0}],last=-2
  for(const {t,notes:chord} of groups(notes)){
    const next=[]
    for(const {shape,hand,cost} of voicings(chord,open,maxFret)){
      for(const prev of states){
        const old=t-last>1.4?3:prev.hand
        const shift=hand?Math.abs(hand-old):0
        let total=prev.cost+cost+.29*shift+.35*Math.max(0,shift-3)**2
        const playing=prev.playing.slice()
        for(const n of shape){
          const prior=playing[n.s]
          if(prior&&prior.m!==n.m&&prior.t+prior.d>t+.075)total+=3.4
          if(prior&&prior.m===n.m&&t-prior.t<.8)total-=.28
          playing[n.s]=n
        }
        next.push({hand:hand||old,playing,cost:total,shape,prev})
      }
    }
    states=next.sort((a,b)=>a.cost-b.cost).slice(0,14)
    last=t
  }
  const out=[]
  for(let node=states[0];node.prev;node=node.prev)out.push(node.shape)
  return out.reverse().flat()
}

// Wrap the entire performance in attack order. Older saved songs may still
// have part markers, but they never affect line breaks or playback.
export function rows(song,count=20) {
  const events=groups(song.notes),out=[]
  for(let i=0;i<Math.max(1,events.length);i+=count){
    const cols=events.slice(i,i+count)
    const from=i?events[i].t:Math.max(0,(events[0]?.t??0)-.14)
    out.push({from,end:events[i+count]?.t??song.duration,cols,count})
  }
  return out
}

// Fractional row position follows the note timestamps, even at variable tempo.
export function rowProgress(row,column,t){
  const current=row.cols[column]
  if(!current)return 0
  const next=row.cols[column+1]?.t??row.end
  const fraction=Math.min(1,Math.max(0,(t-current.t)/Math.max(.001,next-current.t)))
  return (column+fraction)/row.count
}

export function ascii(song){
  const lines=[song.title,song.tuning+' tuning   |   Capo '+song.capo+'   |   '+time(song.duration),
    'Fret numbers relative to capo. Spacing shows attack order.','']
  for(const {cols} of rows(song)){
    labels(song.tuning).forEach((label,s)=>{
      lines.push(label.padStart(2)+' |'+cols.map(g=>String(g.notes.find(n=>n.s===s)?.f??'-').padStart(3,'-')+'-').join('')+'-|')
    })
    lines.push('')
  }
  return lines.join('\n')
}
