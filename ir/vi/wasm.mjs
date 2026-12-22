// WebAssembly is compiled from the two audited Sigil behaviors in ../sigil/.
export async function loadSigil(bytes) {
  const {instance}=await WebAssembly.instantiate(bytes,{})
  const e=instance.exports
  const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true})
  return Object.freeze({
    frame(kind,body) {
      const payload=encoder.encode(body)
      if(payload.length<1 || payload.length>65532 || (kind!=='?'&&kind!=='!')) throw Error('Khung Sigil vượt giới hạn.')
      new Uint8Array(e.memory.buffer,e.input_buffer(),payload.length).set(payload)
      const n=e.vp_frame(payload.length,kind.charCodeAt(0))
      if(n!==payload.length+4)throw Error('Sigil từ chối khung.')
      return decoder.decode(new Uint8Array(e.memory.buffer,e.output_buffer(),n))
    },
    step(op,x,y) {
      if(typeof op!=='string' || !/^[+*mM-]$/.test(op)||x!==(x|0)||y!==(y|0))throw Error('Sai toán hạng Sigil.')
      return e.vp_step(op.charCodeAt(0),x,y)
    }
  })
}
