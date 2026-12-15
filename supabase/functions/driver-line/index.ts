import {createClient} from "npm:@supabase/supabase-js@2.120.0"
const env=(k:string)=>Deno.env.get(k)||""
const app=env("APP_URL"), client=env("LINE_CHANNEL_ID"), secret=env("LINE_CHANNEL_SECRET")
const url=env("SUPABASE_URL"), key=env("SUPABASE_SERVICE_ROLE_KEY")
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
const headers={"Access-Control-Allow-Origin":app?new URL(app).origin:"*", "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Cache-Control":"no-store"}
const reply=(data:unknown,status=200)=>Response.json(data,{headers,status})
async function post(path:string,fields:Record<string,string>){
 const r=await fetch("https://api.line.me/oauth2/v2.1/"+path,{method:"POST",body:new URLSearchParams(fields)})
 if(!r.ok)throw Error()
 return r.json()
}
async function deliver(token:string){
 const {data}=await admin.from("delivery_keys").delete().eq("token",token).gt("expires",new Date().toISOString()).select().single()
 if(!data)return reply({},403)
 const bearer=env("LINE_MESSAGING_TOKEN")
 if(!bearer||!app)return reply({configured:false})
 const {data:rows}=await admin.from("alerts").select("*,members!inner(kind,lang)").is("sent_at",null).lt("attempts",5).gt("created_at",new Date(Date.now()-86400000).toISOString()).order("created_at").limit(25)
 await Promise.all((rows||[]).map(async row=>{
 const {data:identity}=await admin.from("identities").select("line_id").eq("id",row.recipient).single()
 if(!identity||["pending","disabled"].includes(row.members.kind)){
 await admin.from("alerts").update({attempts:5}).eq("id",row.id);return
 }
 const en=row.members.lang==="en", [event,count,h,m]=row.message.split(":")
 const text=event==="summary"?(en?"Trips tomorrow: "+count+". First trip at ":"พรุ่งนี้มี "+count+" งาน เริ่ม ")+h+":"+m:
 (en?"Your schedule or request has been updated.":"มีการอัปเดตงานหรือคำขอของคุณ")
 const r=await fetch("https://api.line.me/v2/bot/message/push",{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json","X-Line-Retry-Key":row.id},body:JSON.stringify({to:identity.line_id,messages:[{type:"text",text:text+"\n"+app}]}),signal:AbortSignal.timeout(8000)}).catch(()=>null)
 await admin.from("alerts").update({attempts:row.attempts+1,...(r?.ok||r?.status===409?{sent_at:new Date().toISOString()}:{})}).eq("id",row.id)
 }))
 return reply({ok:true})
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers})
 if(req.method!=="POST")return reply({},405)
 try{
 const body=await req.json()
 if(body.action==="deliver")return await deliver(body.key)
 if(!app||!client||!secret)return reply({configured:false})
 if(req.headers.get("origin")!==new URL(app).origin)return reply({},403)
 if(body.action==="config")return reply({client,app})
 if(body.action!=="login"||!body.code||!body.nonce||!body.verifier)return reply({},400)
 const tokens=await post("token",{grant_type:"authorization_code",code:body.code,redirect_uri:app,client_id:client,client_secret:secret,code_verifier:body.verifier})
 const profile=await post("verify",{id_token:tokens.id_token,client_id:client,nonce:body.nonce})
 if(profile.nonce!==body.nonce||profile.aud!==client||!profile.sub||profile.iss!=="https://access.line.me")throw Error()
 const {data:identity,error}=await admin.from("identities").select("id").eq("line_id",profile.sub).maybeSingle()
 if(error)throw error
 let id=identity?.id
 if(!id){
 const {data:{user}}=await admin.auth.admin.createUser({email:crypto.randomUUID()+"@accounts.invalid",email_confirm:true})
 if(!user)throw Error()
 id=user.id
 const {error}=await admin.from("members").insert({id,name:String(profile.name||"LINE").slice(0,100),lang:body.lang==="en"?"en":"th"})
 if(error)throw error
 const link=await admin.from("identities").insert({id,line_id:profile.sub})
 if(link.error)throw link.error
 }
 const {data:member}=await admin.from("members").select("kind").eq("id",id).single()
 if(!member||member.kind==="disabled")return reply({},403)
 const {data:{user}}=await admin.auth.admin.getUserById(id)
 if(!user?.email?.endsWith("@accounts.invalid"))throw Error()
 const {data:link}=await admin.auth.admin.generateLink({type:"magiclink",email:user.email})
 if(link.user?.id!==id)throw Error()
 const auth=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data:{session}}=await auth.auth.verifyOtp({token_hash:link.properties.hashed_token,type:"email"})
 if(session?.user.id!==id)throw Error()
 return reply({access_token:session.access_token,refresh_token:session.refresh_token})
 }catch{return reply({error:"Request failed"},400)}
})
