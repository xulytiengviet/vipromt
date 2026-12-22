import {readFile} from 'node:fs/promises'
import converter from '../vendor/cvnss/converter.js'
import {createVietnamese} from './codec.mjs'
import {loadSigil} from './wasm.mjs'
import {solveLocal} from './tasks.mjs'
export {sigilMessage,createVietnamese,VPError} from './codec.mjs'

export async function vietnamese(){
  const engine=await loadSigil(await readFile(new URL('../sigil/vipromt.wasm',import.meta.url)))
  const api=createVietnamese(converter,engine)
  return {...api, solve(wire){const q=api.read(wire)
    if(q.kind!=='?')throw new Error('Cần một gói yêu cầu VP1?.')
    const result=solveLocal(q.text,engine)
    if(!result)return null
    const answer=api.reply(q.wire,result.text)
    return {...result,wire:answer.wire,text:api.receive(q.wire,answer.wire)}
  }}
}
