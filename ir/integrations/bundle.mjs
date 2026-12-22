// Produce a self-contained authenticated Worker. The official converter is
// statically included and checked at build time. No runtime code generation.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const raw=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const read=p=>raw(p).replace(/^import .*$/gm,'')
const src=raw('../vendor/cvnss/converter.js')
if(createHash('sha256').update(src).digest('hex')!=='8137cdf0949444f5e7cec215befc9391d768701c9dafc5f93adcf3d0e58ba708')
  throw Error('Unexpected converter bytes')
const oracle='/*\n'+raw('../vendor/cvnss/LICENSE')+'\n*/\nconst vpOracle=(()=>{const module={exports:{}};\n'+src+'\nreturn module.exports})()'
const worker=[oracle,...['../src/core.mjs','../src/emit.mjs','../vi/codec.mjs','../vi/tool.mjs','../src/mcp.mjs','worker.mjs'].map(read)].join('\n')
if(!process.argv[2])throw Error('Expected Worker output path')
writeFileSync(process.argv[2],worker)
