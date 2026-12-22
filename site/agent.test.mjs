import {test} from 'node:test'
import assert from 'node:assert/strict'
import {endpoint,askLLM,plainPacket} from './agent.mjs'
import {vietnamese} from '../ir/vi/node.mjs'
const api=await vietnamese()
const q=api.request('Giải thích vì sao cây cần nước.')
const service=endpoint('https://example.org/v1/chat/completions','vi-model')
test('optional endpoint restrictions',()=>{
  for (const url of ['http://server.com','file:///test','https://a:b@site.dev/path','https://test.dev?a=key','data:text/plain,hi'])
    assert.throws(()=>endpoint(url,'m'))
  assert.equal(endpoint('http://127.0.0.1:11434/v1/chat/completions','test').host,'127.0.0.1:11434')
  assert.equal(plainPacket('\x60\x60\x60text\n'+q.wire+'\n\x60\x60\x60'),q.wire)
})
test('mock chat endpoint receives the correct message, validates the response',async()=>{
  const answer='Nước giúp cây vận chuyển chất dinh dưỡng.'
  const mock=s=>async(url,opts)=>{
    assert.equal(url,service.address)
    assert.equal(opts.credentials,'omit')
    const body=JSON.parse(opts.body)
    assert.deepEqual(JSON.parse(body.messages[1].content),{packet:q.wire,vi:q.text})
    return Response.json({choices:[{message:{content:s}}]})
  }
  const response=await askLLM(service,q.wire,api,undefined,mock(answer))
  assert.equal(api.receive(q.wire,response.wire),answer)
  assert.deepEqual(await askLLM(service,q.wire,api,undefined,mock(response.wire)),response)
  const wrong=api.reply(api.request('Khác').wire,answer)
  await assert.rejects(askLLM(service,q.wire,api,undefined,mock(wrong.wire)))
  await assert.rejects(askLLM(service,q.wire,api,undefined,async()=>Response.json({})))
  await assert.rejects(askLLM(service,q.wire,api,undefined,async()=>new Response('',{status:403})))
})
