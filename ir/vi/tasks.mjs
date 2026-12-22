import {sample} from '../src/index.mjs'
import {VPError} from './codec.mjs'

// A deliberately small, anchored grammar. Never execute the text of a prompt.
const ints=/^-?(?:0|[1-9]\d*)$/
function list(raw){
  let s=raw.trim()
  if(s.startsWith('[')&&s.endsWith(']'))s=s.slice(1,-1).trim()
  // Vietnamese decimal commas without a space are accepted as separators only in brackets.
  if(!raw.trim().startsWith('[')&&/\d,\d/.test(s))return null
  const parts=s.split(/\s*(?:,|;|\s+và\s+)\s*/iu)
  if(!parts.length || parts.some(x=>!ints.test(x)))return null
  if(parts.length>1024)throw new VPError('Mỗi dãy cục bộ nhận tối đa 1.024 số nguyên.')
  const values=parts.map(Number)
  if(values.some(x=>x!==(x|0)))throw new VPError('Hãy dùng số nguyên từ −2.147.483.648 đến 2.147.483.647.')
  return values
}
const modes=[
  ['tổng bình phương', 'squares','1:0|svd*+','Tổng bình phương'],
  ['trung bình cộng nguyên','mean','1:0|sv+|sn/','Trung bình cộng, cắt về 0,'],
  ['trung bình cộng','average','1:0|sv+','Trung bình cộng'],
  ['tổng','sum','1:0|sv+','Tổng'],
  ['tích','product','1:1|sv*','Tích'],
  ['giá trị lớn nhất','max','1:(-2147483648)|svM','Giá trị lớn nhất'],
  ['số lớn nhất','max','1:(-2147483648)|svM','Số lớn nhất'],
  ['giá trị nhỏ nhất','min','1:(2147483647)|svm','Giá trị nhỏ nhất'],
  ['số nhỏ nhất','min','1:(2147483647)|svm','Số nhỏ nhất'],
  ['hiệu','sub','1:xy-','Hiệu']
]
function numericTask(text){
  const s=text.normalize('NFC').trim().toLocaleLowerCase('vi').replace(/[.?!]$/,'').replace(/\s+/g,' ')
    .replace(/^(?:vui lòng |hãy |giúp tôi )?(?:tính |tìm |cho biết )?(?:giúp tôi )?/,'')
    .replace(/ (?:là |bằng )bao nhiêu$/,'').trim()
  let m=/^tích vô hướng (?:của |giữa )?(?:hai (?:vectơ|vector|dãy) )?(\[[^\]]+\])\s*(?:và|với|,)\s*(\[[^\]]+\])$/u.exec(s)
  if(m){
    const a=list(m[1]),b=list(m[2])
    if(!a||!b)return null
    if(a.length!==b.length)throw new VPError('Hai dãy cần có cùng số phần tử.')
    return {mode:'dot',ir:'1:0|svu*+',args:[a,b],title:'Tích vô hướng'}
  }
  m=/^(-?\d+)\s*(\+|-|\*|×|cộng|trừ|nhân(?: với)?)\s*(-?\d+)$/u.exec(s)
  if(m){
    const op=m[2]==='+'||m[2]==='cộng'?'+':m[2]==='-'||m[2]==='trừ'?'-':'*'
    const pair=list('['+m[1]+','+m[3]+']')
    return pair&&{mode:'pair',op,ir:'1:xy'+op,args:pair,title:'Kết quả'}
  }
  for(const [prefix,mode,ir,title] of modes){
    if(!s.startsWith(prefix+' ')&&!s.startsWith(prefix+':'))continue
    const words=s.slice(prefix.length).trim().replace(/^: */,'').replace(/^(?:của |trong |giữa )?/,'')
      .replace(/^(?:các số |hai số |dãy số |dãy )?/,'').replace(/^: */,'')
    const values=list(words)
    if(!values || (mode==='sub' && values.length!==2))return null
    return {mode,ir,title,args:mode==='sub'?values:[values]}
  }
  return null
}
export function solveLocal(text,engine){
  const task=numericTask(text)
  if(!task)return null
  const {mode,ir,title,args}=task
  const step=(op,x,y)=>{
    // Fail on out-of-range math instead of reporting a wrapped value as an ordinary answer.
    const exact=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='M'?Math.max(x,y):Math.min(x,y)
    if(exact!==(exact|0)) throw new VPError('Phép tính vượt giới hạn số nguyên 32 bit. Hãy chuyển yêu cầu cho LLM.')
    const r=engine.step(op,x,y)
    if(r!==exact)throw new VPError('Kết quả Sigil không khớp. Đã dừng trả lời.')
    return r
  }
  let total
  if(mode==='pair'||mode==='sub')total=step(task.op||'-',args[0],args[1])
  else {
    const op=({min:'m',max:'M',product:'*'})[mode]||'+'
    total=({min:2147483647,max:-2147483648,product:1})[mode]??0
    for(const [i,x] of args[0].entries()){
      const v=mode==='dot'?step('*',x,args[1][i]):mode==='squares'?step('*',x,x):x
      total=step(op,total,v)
    }
    if(mode==='mean')total=Math.trunc(total/args[0].length)
  }
  if(sample(ir,args)!==total)throw new VPError('Kết quả ViPromt IR không khớp với Sigil.')
  const value=mode==='average'?total/args[0].length:total
  const shown=String(value).replace('.',',')
  return {ir,args,value,text:title+' là '+shown+'.',post:mode==='average'?'Chia tổng cho '+args[0].length:''}
}
