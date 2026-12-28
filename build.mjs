import {build} from 'esbuild'
import fs from 'node:fs'
fs.mkdirSync('release',{recursive:true})
const read=p=>fs.readFileSync(p,'utf8')
const b64=p=>fs.readFileSync(p).toString('base64')
const bundle=async entry=>(await build({entryPoints:[entry],bundle:true,write:false,minify:true,target:'es2022',loader:{'.wasm':'binary','.bin':'binary'}})).outputFiles[0].text
const [app,worker]=await Promise.all(['src/app.js','src/worker.js'].map(bundle))
const font=b64('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')
const licenses=['@spotify/basic-pitch','@tensorflow/tfjs','@fontsource-variable/geist','lucide','fft.js','@tonejs/midi','midi-file'].map(dep=>{
  const dir='node_modules/'+dep
  const file=fs.readdirSync(dir).find(f=>/^licen[sc]e/i.test(f))
  return dep+'\n'+(file?read(dir+'/'+file):JSON.parse(read(dir+'/package.json')).license)
}).join('\n\n')
const script='window.transcriber='+JSON.stringify(worker)+';window.licenses='+JSON.stringify(licenses)+';'+app
fs.writeFileSync('release/TabTape.html',read('src/index.html')
  .replace('/*CSS*/',()=>read('src/style.css').replace('FONTDATA',font).replace('GUITARDATA',b64('src/assets/guitar.png')))
  .replace('/*SCRIPT*/',()=>script.replace(/<\/script/gi,'<\\/script')))
