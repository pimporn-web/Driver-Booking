import test from 'node:test'
import assert from 'node:assert/strict'
import {saveFlow, takeFlow, pruneFlows} from '../src/lib/lineFlow.js'

function tab(shared) {
  return {
    get length(){return shared.size},
    key:i=>[...shared.keys()][i],
    getItem:k=>shared.get(k)??null,
    setItem:(k,v)=>shared.set(k,v),
    removeItem:k=>shared.delete(k)
  }
}
const ctx={state:'first',nonce:'nonce',verifier:'verifier',lang:'th'}
test('LINE returns to a new tab without losing PKCE or accepting replays',()=>{
  const shared=new Map()
  saveFlow(tab(shared),ctx)
  assert.throws(()=>takeFlow(tab(new Map()),ctx.state))
  assert.throws(()=>takeFlow(tab(shared),'wrong'))
  assert.equal(takeFlow(tab(shared),ctx.state).verifier,ctx.verifier)
  assert.throws(()=>takeFlow(tab(shared),ctx.state))
})
test('parallel login attempts remain independent and expire after ten minutes',()=>{
  const s=tab(new Map())
  s.setItem('lang','en')
  saveFlow(s,ctx,0)
  saveFlow(s,{...ctx,state:'second'},5000)
  pruneFlows(s,600000)
  assert.throws(()=>takeFlow(s,'first',600000))
  assert.equal(takeFlow(s,'second',600000).nonce,'nonce')
  assert.equal(s.getItem('lang'),'en')
})
