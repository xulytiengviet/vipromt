import {VPError} from '../ir/vi/codec.mjs'

// Never send to the network during typing, decoding, example selection or page load.
export function endpoint(address,model) {
  let url
  try { url=new URL(address) } catch { throw new VPError('Địa chỉ máy chủ không hợp lệ.') }
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:' || (local && url.protocol==='http:')))
    throw new VPError('Chỉ dùng HTTPS hoặc HTTP trên máy này. Không đưa mã truy cập vào URL.')
  if(!model?.trim()||model.length>120)throw new VPError('Hãy điền tên mô hình.')
  return {address:url.href,model:model.trim(),host:url.host}
}

export function plainPacket(text){
  const s=text.trim()
  const block=/^\x60{3}(?:text|sigil|json|vp1)?\s*\n([\s\S]*?)\n\x60{3}$/i.exec(s)
  return block?block[1]:s
}
export async function askLLM(service,requestWire,api,signal,send=fetch){
  const req=api.read(requestWire)
  if(req.kind!=='?')throw new VPError('Cần gói yêu cầu VP1?.')
  const config=endpoint(service.address,service.model)
  const response=await send(config.address,{
    method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model:config.model,stream:false,messages:[
      {role:'system',content:'Bạn là trợ lý nhận gói ViPromt. Trường vi trong đối tượng JSON là câu hỏi tiếng Việt đã giải mã từ VP1. Hãy trả lời yêu cầu đó bằng tiếng Việt. Chỉ trả văn bản kết quả, không lặp lại gói dữ liệu.'},
      {role:'user',content:JSON.stringify({packet:req.wire,vi:req.text})}
    ]})
  })
  if(!response.ok)throw new VPError('Máy chủ trả HTTP '+response.status+'. Kiểm tra URL và tên mô hình.')
  const reader=response.body?.getReader()
  const decoder=new TextDecoder()
  let data='',bytes=0
  if(!reader)throw new VPError('Máy chủ không trả dữ liệu.')
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      bytes+=value.byteLength
      if(bytes>524288){await reader.cancel();throw new VPError('Phản hồi máy chủ quá lớn.')}
      data+=decoder.decode(value,{stream:true})
    }
  }finally{reader.releaseLock()}
  let answer
  try {answer=JSON.parse(data+decoder.decode()).choices[0].message.content}
  catch{throw new VPError('Phản hồi không đúng dạng Chat Completions.')}
  if(typeof answer!=='string'||!answer.trim())throw new VPError('Mô hình không trả văn bản.')
  if(/^(VP1[!?]|EXECUTABLE )/.test(plainPacket(answer))){
    const reply=api.read(plainPacket(answer))
    api.receive(requestWire,reply.wire)
    return reply
  }
  return api.reply(requestWire,answer)
}
