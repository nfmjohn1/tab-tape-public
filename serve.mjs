import http from 'node:http'
import fs from 'node:fs'
if(!fs.existsSync('release/TabTape.html'))throw new Error('Run npm run build first.')
const port=Number(process.env.PORT||4187)
http.createServer((req,res)=>{
  if(!['/','/TabTape.html'].includes(req.url)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  fs.createReadStream('release/TabTape.html').pipe(res)
}).listen(port,'127.0.0.1',()=>console.log('Tab Tape at http://127.0.0.1:'+port))
