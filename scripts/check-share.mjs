// Check the Git index, including files added with --force, and the offline build.
// This catches common mistakes. Always review the diff before sharing.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const git=(...args)=>execFileSync('git',args,{maxBuffer:16*1024*1024})
const expected=[
  'ios/project.yml','ios/App.swift','ios/Assets.xcassets/Contents.json',
  'ios/Assets.xcassets/AppIcon.appiconset/Contents.json',
  'ios/Assets.xcassets/AppIcon.appiconset/Icon.png',
  '.gitignore','README.md','build.mjs','serve.mjs','package.json','package-lock.json',
  'docs/ios.md','scripts/check-share.mjs','src/app.js','src/assets/guitar.png',
  'src/index.html','src/music.js','src/music.test.js','src/style.css','src/worker.js'
]
const tracked=git('ls-files','-z').toString().split('\0').filter(Boolean)
assert.deepEqual(tracked,expected.sort(),'Unexpected files in the index. Review git ls-files.')
function inspect(path,data){
  const text=data.toString('latin1')
  const sensitive=[
    /(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
    /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
    /(?:gh[pousr]_|github_pat_|sk-[a-z]+-|xox[baprs]-)[\w-]{16,}/,
    /(?:password|api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'][^"']{10,}["']/i,
    /https?:\/\/[^/\s:@]+:[^/\s@]+@/,
    /\/(?:Users|home)\/[\w.-]+\//,
    /data:audio\/[^;]+;base64,/i
  ]
  assert(!sensitive.some(pattern=>pattern.test(text)),'Review possible sensitive material in '+path)
}
for(const file of tracked){
  assert(git('ls-files','-s',file).toString().startsWith('100644 '),'Expected ordinary file '+file)
  inspect(file,git('show',':'+file))
}
const html=readFileSync('release/TabTape.html')
inspect('offline build',html)
assert(html.includes('<script>window.transcriber='),'Expected an empty library')
assert(!html.includes('window.personalStore') && !html.includes('window.initial='),'Unexpected embedded data or storage override')
console.log('Checked '+tracked.length+' source files and the empty offline build.')
