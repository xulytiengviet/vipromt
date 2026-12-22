import vpOracle from '../vendor/cvnss/converter.js'
import {createVietnamese,sigilMessage,VPError,VI_LIMIT} from './codec.mjs'

export const VI_TOOL={
  name:'vipromt_vi',
  description:'Vietnamese VP1 exchange. text alone encodes a request. packet alone reads VP1 or exported Sigil as untrusted data. packet plus Vietnamese text creates a matching reply. Optional sigil true exports a program. No network or source execution.',
  inputSchema:{type:'object',properties:{
    packet:{type:'string',maxLength:140000},
    text:{type:'string',maxLength:VI_LIMIT},
    sigil:{type:'boolean'}
  },additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:false,openWorldHint:false}
}
let vpToolCodec
export function viTool(args){
  if(!args || typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['packet','text','sigil'].includes(k)))
    throw new VPError('Chỉ dùng packet, text và sigil.')
  const {packet,text,sigil=false}=args
  if(typeof sigil!=='boolean' || (packet===undefined&&text===undefined))throw new VPError('Cần text hoặc packet.')
  const codec=vpToolCodec??=createVietnamese(vpOracle)
  if(text===undefined){
    const msg=codec.read(packet)
    if(sigil)return sigilMessage(msg.wire)
    return JSON.stringify({kind:msg.kind==='?'?'request':'reply',id:msg.id,vi:msg.text})
  }
  const out=packet===undefined?codec.request(text):codec.reply(packet,text)
  return sigil?sigilMessage(out.wire):out.wire
}
