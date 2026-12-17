import {createClient} from '@supabase/supabase-js'
import {pruneFlows,saveFlow,takeFlow} from './lineFlow'
export const db=createClient('https://flattuhwjbjtotelwmxe.supabase.co','sb_publishable_d79FGBu0lbISy2-L4DB6-g_FTn3pbWB',{auth:{detectSessionInUrl:false}})
export async function read(q){
 const {data,error}=await q
 if(error)throw error
 return data
}
export const act=(op,p={})=>read(db.rpc('dispatch_action',{op,p}))
const invoke=body=>read(db.functions.invoke('driver-line',{body}))
export async function login(lang,browserOnly=false){
 const {app,client}=await invoke({action:'config'})
 if(!client||app!==location.origin+location.pathname)throw Error('setup')
 const state=crypto.randomUUID(),nonce=crypto.randomUUID(),verifier=crypto.randomUUID()+crypto.randomUUID()
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))
 const challenge=btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
 saveFlow(localStorage,{state,nonce,verifier,lang})
 const params=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:app,state,nonce,scope:'openid profile',bot_prompt:'normal',code_challenge:challenge,code_challenge_method:'S256'})
 if(browserOnly)params.set('disable_auto_login','true')
 location.assign('https://access.line.me/oauth2/v2.1/authorize?'+params)
}
export async function init(){
 const q=new URLSearchParams(location.search)
 pruneFlows(localStorage)
 if(q.has('code')||q.has('error')){
 history.replaceState(null,'',location.pathname)
 const ctx=takeFlow(localStorage,q.get('state'))
 if(q.has('error')||!q.get('code'))throw Error('line_retry')
 const result=await invoke({nonce:ctx.nonce,lang:ctx.lang,verifier:ctx.verifier,action:'login',code:q.get('code')})
 await read(db.auth.setSession(result))
 }
 return (await read(db.auth.getSession())).session?.user.id
}
