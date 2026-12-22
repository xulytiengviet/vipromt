// VP1 is an exchange format. Only the audited CVNSS oracle changes spelling.
const vpStart='EXECUTABLE vipromt\n\nENTRY\n  packet = '
const vpEnd='\n  CALL println packet\nEND_EXECUTABLE'
const vpEncoder=new TextEncoder()
export const VI_LIMIT=8192
export class VPError extends Error {constructor(message){super(message); this.name='VPError'}}
function requireVP(value,reason='Gói ViPromt không hợp lệ.'){
  if(!value)throw new VPError(reason)
}
function vpText(s) {
  requireVP(typeof s==='string' && s.length<=VI_LIMIT && s.trim() && !/[\uD800-\uDFFF]/u.test(s),
    'Hãy nhập văn bản hợp lệ, tối đa 8.192 đơn vị UTF-16.')
  return s
}
function vpId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>b.toString(16).padStart(2,'0')).join('')
}
function vpTokens(s){return s.match(/[\p{L}\p{M}]+|[^\p{L}\p{M}]+/gu)||[]}
function vpCorrections(raw,canonical) {
  if(raw===canonical)return []
  const a=vpTokens(raw), b=vpTokens(canonical)
  if(a.length!==b.length)return raw
  const fixes=[]
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])fixes.push(i,a[i])
  return fixes
}
function vpRestore(canonical,fix) {
  if(typeof fix==='string')return vpText(fix)
  requireVP(Array.isArray(fix)&&fix.length%2===0&&fix.length<=VI_LIMIT*2)
  if(!fix.length)return canonical
  const words=vpTokens(canonical)
  let prev=-1
  for(let i=0;i<fix.length;i+=2) {
    const n=fix[i]
    requireVP(Number.isInteger(n)&&n>prev&&n<words.length&&typeof fix[i+1]==='string')
    words[n]=fix[i+1];prev=n
  }
  return words.join('')
}
export function sigilMessage(wire) {
  requireVP(typeof wire==='string' && /^VP1[?!]\[/.test(wire) && wire.length<=65536)
  // JSON serialization here escapes quotes, slashes and controls a second time.
  // Never treat a user fragment as a Sigil identifier or instruction.
  return vpStart+JSON.stringify(wire)+vpEnd+'\n'
}
function vpUnwrap(src){
  requireVP(typeof src==='string' && src.length<=140000)
  let wire=src.trim()
  if(wire.startsWith('EXECUTABLE ')) {
    const code=wire.replace(/\r\n/g,'\n')
    requireVP(code.startsWith(vpStart)&&code.endsWith(vpEnd),'Chỉ nhận tệp .sigil theo mẫu ViPromt.')
    try {wire=JSON.parse(code.slice(vpStart.length,-vpEnd.length))}
    catch{throw new VPError('Chuỗi trong tệp Sigil không hợp lệ.')}
    requireVP(sigilMessage(wire).trim()===code,'Không nhận lệnh Sigil bổ sung.')
  }
  return wire
}
export function createVietnamese(oracle,wasm=null) {
  requireVP(oracle?.VERSION==='5.0.0-audit-safe'&&oracle.selfTest().ok&&oracle.audit().ambiguityGroups===56,
    'Bộ chuyển đổi CVNSS4.0 không đúng phiên bản.')
  function pack(kind,id,raw) {
    requireVP(typeof id==='string'&&/^[a-f0-9]{10}$/.test(id))
    vpText(raw)
    const cvss=oracle.fromCqn(raw).cvss
    const canonical=oracle.fromCvss(cvss).cqn
    const fix=vpCorrections(raw,canonical)
    const body=JSON.stringify(fix.length?[id,cvss,fix]:[id,cvss])
    const size=vpEncoder.encode(body).length
    requireVP(size<=65532,'Gói vượt giới hạn 65.532 byte. Hãy chia nhỏ văn bản.')
    const wire=wasm?wasm.frame(kind,body):'VP1'+kind+body
    requireVP(wire==='VP1'+kind+body,'Lỗi đối chiếu khung Sigil.')
    return {id,kind,text:raw,cvss,wire,bytes:size+4,fixes:typeof fix==='string'?1:fix.length/2}
  }
  function read(src){
    const wire=vpUnwrap(src)
    requireVP(/^VP1[?!]\[/.test(wire)&&vpEncoder.encode(wire).length<=65536,
      'Hãy dán gói VP1? hoặc VP1! hay tệp Sigil do ViPromt tạo.')
    let a
    try {a=JSON.parse(wire.slice(4))}catch{throw new VPError('Gói bị thiếu hoặc sai cấu trúc JSON.')}
    requireVP(Array.isArray(a)&&(a.length===2||a.length===3)&&typeof a[1]==='string'&&a[1].length<=VI_LIMIT*4)
    const raw=vpRestore(oracle.fromCvss(a[1]).cqn,a.length===3?a[2]:[])
    const restored=pack(wire[3],a[0],raw)
    requireVP(restored.wire===wire,'Nội dung và dữ liệu khôi phục không khớp. Hãy sao chép toàn bộ gói.')
    return restored
  }
  function request(text){return pack('?',vpId(),text)}
  function reply(requestWire,text) {
    const req=read(requestWire)
    requireVP(req.kind==='?','Chỉ trả lời một gói yêu cầu VP1?.')
    return pack('!',req.id,text)
  }
  function receive(requestWire,replyWire){
    const req=read(requestWire),reply=read(replyWire)
    requireVP(req.kind==='?'&&reply.kind==='!'&&req.id===reply.id,'Phản hồi không thuộc yêu cầu đang mở.')
    return reply.text
  }
  return Object.freeze({request,read,reply,receive})
}
