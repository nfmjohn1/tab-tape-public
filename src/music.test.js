import test from 'node:test'
import assert from 'node:assert/strict'
import {finger,base,groups,rows,rowProgress,ascii} from './music.js'

const standard=base({tuning:'Standard',capo:0})
test('picking leaves room for the next note on an adjacent string',()=>{
  const notes=[55,59,64,59,55,64].map((m,i)=>({t:i*.25,m,d:.5}))
  const tab=finger(notes,standard)
  assert.deepEqual(tab.map(n=>n.s),[2,1,0,1,2,0])
})
test('chords have distinct strings and preserve pitches across setups',()=>{
  for(const tuning of ['Standard','Drop D','DADGAD']){
    for(const capo of [0,2,4]){
      const open=base({tuning,capo})
      const chord=[62,65,71].map(m=>({t:2,d:.25,m}))
      const tab=finger(chord,open)
      assert.equal(new Set(tab.map(n=>n.s)).size,3)
      assert.deepEqual(tab.map(n=>n.f+open[n.s]),[62,65,71])
    }
  }
})
test('rows retain all chords across line breaks, silence and capo changes',()=>{
  const notes=Array.from({length:49},(_,i)=>({m:i%2?59:64,d:.4,t:Math.floor(i/2)+2}))
  const tab=finger(notes,standard)
  const song={title:'Demo',tuning:'Standard',capo:0,notes:tab,duration:30}
  for(const count of [6,16,24]){
    const rs=rows(song,count)
    assert.deepEqual(rs.flatMap(r=>r.cols),groups(tab))
    for(const r of rs)assert.ok(r.cols.length<=count)
  }
  assert.match(ascii(song),/e \|--0/)
  assert.equal(finger([{m:39,t:0,d:.2}],standard).length,0)
})

test('legacy markers and silence do not break the continuous score',()=>{
  const notes=[1,1.3,1.9,8,8.4,9.5].map(t=>({t,s:0,f:5}))
  const song={title:'Demo',duration:10,tuning:'Standard',capo:0,notes,
    parts:[{name:'Opening',t:0},{name:'Solo',t:1.9}]}
  const [first,second]=rows(song,4)
  assert.deepEqual(first.cols.map(g=>g.t),[1,1.3,1.9,8])
  assert.equal(first.end,second.from)
  assert.equal(rowProgress(first,0,.5),0)
  assert.ok(Math.abs(rowProgress(first,1,1.6)-.375)<1e-6)
  assert.equal(rowProgress(first,3,second.from),1)
  assert.equal(rowProgress(second,0,second.from),0)
  assert.doesNotMatch(ascii(song),/Opening|Solo/)
})

test('each double stop stays together when wrapped onto its own line',()=>{
  const notes=[0,1,2].flatMap(t=>[{s:2,f:0,d:.4,m:55,t},{s:1,f:0,d:.4,m:59,t}])
  const song={title:'Demo',duration:3,tuning:'Standard',capo:0,notes}
  assert.deepEqual(rows(song,1).map(r=>r.cols[0].notes.map(n=>n.m)),[[55,59],[55,59],[55,59]])
})
