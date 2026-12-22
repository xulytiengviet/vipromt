import {createVietnamese,sigilMessage,VPError,VI_LIMIT} from '../ir/vi/codec.mjs'
import {loadSigil} from '../ir/vi/wasm.mjs'
import {solveLocal} from '../ir/vi/tasks.mjs'
import {askLLM,endpoint,plainPacket} from './agent.mjs'

const $=id=>document.getElementById(id)
const put=(id,s)=>{$(id).textContent=s}
const show=(id,yes)=>{$(id).hidden=!yes}
const listen=(id,fn)=>$(id).addEventListener('click',fn)
const samples={
  sq:'Tính tổng bình phương của 3, 4 và 5.',
  dot:'Tính tích vô hướng của [1, -1, 0, 1] và [4, 3, 7, -2].',
  max:'Tìm số lớn nhất trong dãy [27, 15, 42, -3].',
  avg:'Tính trung bình cộng của 12, 18 và 24.',
  ask:'Giải thích ngắn gọn vì sao bầu trời có màu xanh.',
  story:'Viết một đoạn văn ngắn về lợi ích của rừng ngập mặn ở Bến Tre.'
}
let api,engine,request,response,received,outgoing,connection,controller,timer,notice
let outputType='source',display=''
function problem(err) {
  const box=document.querySelector('dialog[open] .fail')||$('problem')
  box.textContent=err instanceof VPError?err.message:(err?.message||String(err))
  box.hidden=false
}
function dismiss(){
  document.querySelectorAll('.problem,.fail').forEach(el=>el.hidden=true)
}
function flash(text){
  const active=document.querySelector('dialog[open]')
  if(active){active.append($('toast'))}else{document.body.append($('toast'))}
  put('toast',text);show('toast',true)
  clearTimeout(notice);notice=setTimeout(()=>show('toast',false),1800)
}
function openBox(id){
  dismiss()
  document.querySelector('dialog[open]')?.close()
  $(id).showModal()
}
for(const d of document.querySelectorAll('dialog')){
  const button=document.createElement('button')
  button.type='button';button.setAttribute('aria-label','Đóng');button.className='icon exit'
  button.innerHTML='<svg><use href="#close"/></svg>'
  button.onclick=()=>d.close()
  const p=document.createElement('p')
  p.className='fail';p.hidden=true;p.setAttribute('role','alert')
  d.append(button,p)
}
for(const el of document.querySelectorAll('[data-open]'))el.onclick=()=>openBox(el.dataset.open)
function route(){
  const inbox=location.hash==='#nhan-goi'
  show('editMode',!inbox);show('readMode',inbox);show('titleEdit',!inbox);show('titleRead',inbox)
  $('navEdit').removeAttribute('aria-current');$('navRead').removeAttribute('aria-current')
  $(inbox?'navRead':'navEdit').setAttribute('aria-current','page')
  put('lead',inbox?'Đọc yêu cầu hoặc phản hồi của AI và gửi lại câu trả lời bằng tiếng Việt.':'Biên dịch qua CVNSS4.0, trao đổi giữa các AI và nhận lại tiếng Việt.')
  if(api)dismiss()
}
window.addEventListener('hashchange',route)
route()
async function copy(text){
  if(!text)return flash('Chưa có nội dung để sao chép.')
  try{await navigator.clipboard.writeText(text);flash('Đã sao chép')}
  catch{
    const area=document.createElement('textarea')
    area.value=text;area.setAttribute('readonly','')
    ;(document.querySelector('dialog[open]')||document.body).append(area)
    area.select()
    const ok=document.execCommand('copy')
    if(ok){area.remove();flash('Đã sao chép')}
    else{area.className='field';area.focus();area.select();flash('Dùng Ctrl+C để sao chép nội dung đã chọn.')}
  }
}
for(const b of document.querySelectorAll('[data-copy]'))b.onclick=()=>{
  const id=b.dataset.copy
  copy(id==='output'?display:$(id).value??$(id).textContent)
}
function download(name,value){
  if(!value)return
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}))
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function renderCode(){
  const source=outputType==='source'
  $('tabSource').setAttribute('aria-pressed',String(source))
  $('tabWire').setAttribute('aria-pressed',String(!source))
  display=request?(source?sigilMessage(request.wire):request.wire):''
  const box=$('output');box.replaceChildren()
  const lines=display?display.trimEnd().split('\n'):['Đang chờ yêu cầu…']
  lines.forEach((s,index)=>{
    const row=document.createElement('div');row.dataset.n=index+1
    const span=(cls,t)=>{const el=document.createElement('span');el.className=cls;el.textContent=t;row.append(el)}
    if(!source&&display){span('kw',s.slice(0,4));span('lit',s.slice(4))}
    else if(s.startsWith('EXECUTABLE ')){span('kw','EXECUTABLE');span('name',' vipromt')}
    else if(s.startsWith('  packet = ')){span('name','  packet');span('',' = ');span('lit',s.slice(11))}
    else if(s.startsWith('  CALL ')){span('kw','  CALL ');span('func','println');span('name',' packet')}
    else span(display?'kw':'',s)
    box.append(row)
  })
  box.scrollTop=0
  put('size',request?(source?'yeu-cau.sigil':'yeu-cau.vp1')+' · '+new TextEncoder().encode(display).length+' B':'')
  $('downloadCode').disabled=!display
  $('send').disabled=!request
  $('importReply').disabled=!request
}
listen('tabSource',()=>{outputType='source';renderCode()})
listen('tabWire',()=>{outputType='wire';renderCode()})
listen('downloadCode',()=>download(outputType==='source'?'yeu-cau.sigil':'yeu-cau.vp1',display))
listen('replyDownload',()=>response&&download('phan-hoi.sigil',sigilMessage(response.wire)))
listen('myDownload',()=>outgoing&&download('phan-hoi.sigil',sigilMessage(outgoing.wire)))
function resetResult(message){
  response=null
  put('result',message);$('result').classList.remove('numeric')
  put('answerMeta','');put('reply','');put('cvBack','');put('irSummary','')
  show('returnBox',false);show('showReturn',false)
  $('showReturn').setAttribute('aria-expanded','false')
  document.querySelector('[data-copy="result"]').hidden=true
}
function answer(msg,meta,calc){
  const result=api.receive(request.wire,msg.wire)
  resetResult(result);response=msg
  if(calc){
    $('result').classList.add('numeric')
    const num=String(calc.value).replace('.',',')
    const tag=document.createElement('strong');tag.textContent=num
    $('result').replaceChildren(result.slice(0,-num.length-1),tag,'.')
    put('irSummary','ViPromt IR  '+calc.ir+'   '+JSON.stringify(calc.args)+(calc.post?'  ·  '+calc.post:''))
  }
  put('answerMeta',meta);put('reply',msg.wire);put('cvBack',msg.cvss)
  show('showReturn',true);document.querySelector('[data-copy="result"]').hidden=false
}
listen('showReturn',()=>{
  const next=$('returnBox').hidden
  show('returnBox',next);$('showReturn').setAttribute('aria-expanded',String(next))
})
function cancel(){
  if(controller){controller.abort();controller=null;updateConnection()}
}
function clearRequest(){
  clearTimeout(timer);cancel();request=null;put('cv','');put('note','Xử lý tại trình duyệt')
  renderCode();resetResult('Nhập yêu cầu để bắt đầu.')
}
function prepare(local){
  clearTimeout(timer)
  if(!api)return
  const text=$('prompt').value
  dismiss()
  if(!text.trim()){clearRequest();return}
  try{
    if(!request||request.text!==text)request=api.request(text)
    put('cv',request.cvss)
    put('note',request.fixes?'Đã giữ '+request.fixes+' phần cần khôi phục':'Khôi phục đúng nguyên văn')
    renderCode()
    if(!local){resetResult('Chọn Biên dịch để chạy yêu cầu.');return}
    cancel()
    const incoming=api.read(sigilMessage(request.wire))
    const task=solveLocal(incoming.text,engine)
    if(task)answer(api.reply(request.wire,task.text),'Sigil · Tại máy',task)
    else{
      resetResult(connection?'Gói đã sẵn sàng. Chọn Gửi tới LLM để yêu cầu máy chủ trả lời.':'Gói đã sẵn sàng. Chọn Chuyển cho AI để nhận câu trả lời từ một mô hình ngôn ngữ.')
      put('answerMeta','Chờ AI')
    }
  }catch(e){resetResult('Chưa có kết quả.');problem(e)}
}
function count(){put('count',$('prompt').value.length.toLocaleString('vi-VN')+' / '+VI_LIMIT.toLocaleString('vi-VN'))}
$('prompt').addEventListener('input',()=>{
  count();dismiss();clearRequest()
  if($('prompt').value.trim())timer=setTimeout(()=>prepare(false),180)
})
$('prompt').addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();prepare(true)}
})
$('examples').addEventListener('change',e=>{
  $('prompt').value=samples[e.target.value];e.target.selectedIndex=0
  count();clearRequest();prepare(true)
})
listen('clear',()=>{$('prompt').value='';count();dismiss();clearRequest();$('prompt').focus()})
listen('compile',()=>{prepare(true);if(request&&response)flash('Đã biên dịch và đối chiếu kết quả')})

function paste(){
  if(!request)return
  put('matchId','Chỉ nhận câu trả lời cho yêu cầu '+request.id+'.')
  $('response').value='';openBox('receiveBox');$('response').focus()
}
listen('importReply',paste);listen('directPaste',paste)
listen('accept',()=>{
  dismiss()
  try{
    const msg=api.read(plainPacket($('response').value))
    answer(msg,'Phản hồi VP1!')
    $('receiveBox').close();flash('Đã đối chiếu mã yêu cầu')
  }catch(e){problem(e)}
})
function updateConnection(){
  put('connLabel',connection?'Đã cấu hình LLM':'Kết nối LLM')
  put('sendLabel',controller?'Dừng gửi':connection?'Gửi tới LLM':'Chuyển cho AI')
  $('send').title=connection?'Gửi đến '+connection.host:'Chuyển bằng ChatGPT và MCP'
}
listen('useServer',()=>openBox('config'))
$('settings').onsubmit=e=>{
  e.preventDefault();dismiss()
  try{
    cancel();connection=endpoint($('url').value,$('model').value)
    updateConnection();$('config').close();flash('Đã cấu hình '+connection.host)
  }catch(err){problem(err)}
}
listen('disconnect',()=>{
  cancel();connection=null;$('settings').reset();updateConnection();$('config').close()
  if(!response)resetResult('Đã ngắt kết nối máy chủ.')
})
listen('send',async()=>{
  if(!request)return
  if(controller){cancel();resetResult('Đã dừng gửi.');return}
  if(!connection){
    $('instructions').value='Dùng công cụ vipromt_vi của plugin ViPromt IR để đọc packet dưới đây. Giải quyết yêu cầu tiếng Việt trong phạm vi được phép. Gọi lại vipromt_vi với packet gốc và text là câu trả lời bằng tiếng Việt. Chỉ trả nguyên gói VP1! để tôi dán vào trang.\\n\\n'.replaceAll('\\n','\n')+request.wire
    openBox('handoff');return
  }
  dismiss()
  const active=controller=new AbortController()
  const timeout=setTimeout(()=>active.abort(),90000)
  resetResult('Đang chờ '+connection.host+' trả lời…');updateConnection()
  try{
    const msg=await askLLM(connection,request.wire,api,active.signal)
    if(controller===active)answer(msg,'LLM · '+connection.model)
  }catch(err){
    if(controller!==active)return
    resetResult('Chưa nhận được câu trả lời.')
    problem(err instanceof VPError?err:active.signal.aborted?'Máy chủ chưa trả lời sau 90 giây.':'Không kết nối được. Kiểm tra URL, CORS và quyền truy cập mạng của trình duyệt.')
  }finally{clearTimeout(timeout);if(controller===active){controller=null;updateConnection()}}
})

function clearInbox(){
  received=null;outgoing=null;show('replyForm',false);show('sent',false)
  put('inMeta','Chưa nhận gói');put('inText','');put('myWire','');$('myReply').value=''
}
$('inbox').oninput=()=>{clearInbox();dismiss()}
$('myReply').oninput=()=>{outgoing=null;show('sent',false)}
function read(){
  if(!api)return
  clearInbox();dismiss()
  try{
    received=api.read(plainPacket($('inbox').value))
    put('inText',received.text)
    put('inMeta',(received.kind==='?'?'Yêu cầu':'Phản hồi')+' · '+received.id+' · '+received.bytes+' B')
    show('replyForm',received.kind==='?')
  }catch(e){problem(e)}
}
listen('openFile',()=>$('file').click())
$('file').onchange=async e=>{
  const f=e.target.files?.[0]
  if(!f)return
  try{
    if(f.size>160000)throw new VPError('Tệp vượt giới hạn 160.000 byte.')
    $('inbox').value=await f.text();read()
  }catch(err){problem(err)}
  finally{e.target.value=''}
}
listen('readBtn',read)
listen('makeReply',()=>{
  dismiss()
  try{
    outgoing=api.reply(received.wire,$('myReply').value)
    put('myWire',outgoing.wire);show('sent',true);$('sent').scrollIntoView({block:'nearest'})
  }catch(e){problem(e)}
})

async function init(){
  count();renderCode();updateConnection()
  const res=await fetch(new URL('../ir/sigil/vipromt.wasm',import.meta.url))
  if(!res.ok)throw new Error('wasm')
  const bytes=await res.arrayBuffer()
  engine=await loadSigil(bytes)
  api=createVietnamese(globalThis.CVNSSConverter,engine)
  if(engine.step('+',27,15)!==42)throw new Error('Sigil')
  $('light').classList.add('ok');put('status','Sigil · WebAssembly')
  $('compile').disabled=false
  prepare(true)
}
init().catch(()=>{put('status','Chưa nạp được Sigil');problem('Không nạp được CVNSS4.0 hoặc WebAssembly. Hãy tải lại trang và kiểm tra cài đặt trình duyệt.');resetResult('Bộ biên dịch chưa sẵn sàng.')})
