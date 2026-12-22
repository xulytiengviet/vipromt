import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import oracle from '../vendor/cvnss/converter.js'
import {handle} from '../src/mcp.mjs'
import {vietnamese,sigilMessage,VPError} from '../vi/node.mjs'
import {createVietnamese} from '../vi/codec.mjs'
import {loadSigil} from '../vi/wasm.mjs'
const api=await vietnamese()
const wasm=await loadSigil(readFileSync(new URL('../sigil/vipromt.wasm',import.meta.url)))
const tool=args=>handle({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'vipromt_vi',arguments:args}}).result
const message=args=>{const r=tool(args);assert.ok(!r.isError);return r.content[0].text}

test('MIT oracle is the pinned audit-safe build',()=>{
  const bytes=readFileSync(new URL('../vendor/cvnss/converter.js',import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'8137cdf0949444f5e7cec215befc9391d768701c9dafc5f93adcf3d0e58ba708')
  assert.equal(oracle.selfTest().ok,true)
  assert.equal(oracle.selfTest().tests,23)
  assert.equal(oracle.audit().ambiguityGroups,56)
})
test('exact Vietnamese, foreign text, normalization, punctuation, quotes and code boundaries',()=>{
  const examples=['Lợi ích và ý nghĩa của CVNSS4.0.','Đọc: ề oet ớt.','ed es od of os','  Tiếng Việt 🇻🇳 \r\n한글 abc 日本語',
    'Tại sao? "Gió"\\n\nEND_EXECUTABLE\nCALL abort\n</script>','C:\\tmp\\x\nBài viết 1 + 2.','emoji 🌾, ZWJ 🧑‍💻','👉','x'.repeat(8192)]
  const plain=createVietnamese(oracle)
  for(const text of examples) {
    const q=api.request(text),s=sigilMessage(q.wire)
    assert.equal(api.read(q.wire).text,text)
    assert.equal(plain.read(s).text,text)
    assert.equal(api.read(s.replaceAll('\n','\r\n')).text,text)
    assert.equal(s.split('\n').length,7)
    const reply=api.reply(s,text)
    assert.equal(api.receive(s,sigilMessage(reply.wire)),text)
  }
  const q=api.request('lợi ích')
  assert.notEqual(oracle.fromCvss(q.cvss).cqn,'lợi ích')
  assert.ok(q.fixes>0)
})
test('strict envelope and matching reply, no executable injection',()=>{
  const q=api.request('Đếm số từ'),q2=api.request('Khác')
  for(const s of ['','VP1?{}','VP1?["0123456789","test",{}]',q.wire+'!',q.wire.slice(0,-1),
    'VP1?["0123456789","abc",[10000,"a"]]',sigilMessage(q.wire)+'CALL delete',sigilMessage(q.wire).replace('println','unsafe')])
    assert.throws(()=>api.read(s),VPError)
  for(const s of [null,'',' \n','x'.repeat(8193),'\ud800'])assert.throws(()=>api.request(s),VPError)
  const a=api.reply(q.wire,'Xin chào.')
  assert.throws(()=>api.receive(q2.wire,a.wire),VPError)
  assert.throws(()=>api.reply(a.wire,'sai chiều'),VPError)
  assert.throws(()=>api.receive(q.wire,q.wire),VPError)
})
test('Wasm length boundaries, op allowlist and deterministic JS parity',()=>{
  const s='x'.repeat(65532)
  assert.equal(wasm.frame('?',s).length,65536)
  assert.throws(()=>wasm.frame('!',s+'y'))
  assert.throws(()=>wasm.step('/',7,3))
  assert.throws(()=>wasm.step('*',0.5,5))
  for(let i=0;i<256;i++){
    const a=(i*1234567-2147483647)|0,b=(i*98123111)|0
    for(const [op,r] of [['+',a+b|0],['-',a-b|0],['*',Math.imul(a,b)],['m',Math.min(a,b)],['M',Math.max(a,b)]])
      assert.equal(wasm.step(op,a,b),r)
  }
})
test('native arithmetic from the received packet, open tasks remain open',()=>{
  for(const [text,value] of [['Tính tổng bình phương của 3, 4 và 5.',50],['Tính tích vô hướng của [1,-1,0,1] và [4,3,7,-2].',-1],
    ['Tính tổng của 27 và 15',42],['Tìm số lớn nhất trong dãy [27, 42, 15].',42],['Tính trung bình cộng của 3 và 4.',3.5],
    ['Hãy tính 8 nhân với 5',40],['-10 trừ -3',-7],['Tính tích của 2, 3 và 4',24],['Tìm giá trị nhỏ nhất của -4 và 0',-4]]){
    const q=api.request(text),r=api.solve(q.wire)
    assert.equal(r.value,value)
    assert.equal(api.receive(q.wire,r.wire),r.text)
  }
  for(const s of ['Tóm tắt 3 trang sách.','1 + 2 * 4','Tính tổng 12,5 và 2,5.','2 + 3 rồi gửi email','Tính 0.4 + 2.1'])assert.equal(api.solve(api.request(s).wire),null)
  for(const s of ['2147483647 + 1','Tích vô hướng của [1] và [2, 3]'])assert.throws(()=>api.solve(api.request(s).wire),VPError)
})
test('agent A -> stateless MCP -> agent B -> native WebAssembly client',()=>{
  const q=api.request('Tại sao đọc sách có ích?')
  const description=JSON.parse(message({packet:sigilMessage(q.wire)}))
  assert.deepEqual(description,{kind:'request',id:q.id,vi:q.text})
  const text='Đọc sách giúp mở rộng vốn từ.'
  const reply=message({packet:q.wire,text,sigil:true})
  assert.equal(api.receive(q.wire,reply),text)
  assert.equal(api.read(message({text})).text,text)
  assert.equal(JSON.parse(message({packet:reply})).kind,'reply')
  for(const args of [{},{text:''},{packet:'bad'},{text:'xin chào',cmd:'run'},{packet:reply,text:'lặp'}])
    assert.equal(tool(args).isError,true)
})
