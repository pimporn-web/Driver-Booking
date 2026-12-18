import React,{useState as state,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {act,db,read,login,init} from './lib/supabaseClient'
import logo from '../thsg-logo.svg'
import './style.css'

const dateTime=v=>new Date(v+7*3600000).toISOString().slice(0,16)
const range=(a,b)=>({starts:a+':00+07:00',ends:b+':00+07:00'})
import {BookingFields,Schedule} from './BookingFields'
import {bookingFields} from './bookingRoute'
const words={
 confirmed:['รอรับทราบ','Confirmed'],ack:['รับทราบแล้ว','Acknowledged'],running:['กำลังทำงาน','In progress'],done:['เสร็จแล้ว','Completed'],issue:['รอจัดคนแทน','Reassign'],cancelled:['ยกเลิกแล้ว','Cancelled'],leave:['วันลา','Leave'],ot:['โอที','Overtime'],pending:['รอตรวจสอบ','Pending'],approved:['อนุมัติแล้ว','Approved'],declined:['ไม่อนุมัติ','Declined'],admin:['ผู้ดูแล','Admin'],staff:['ผู้จอง','Staff'],driver:['คนขับ','Driver'],disabled:['ปิดสิทธิ์','Disabled'],book:['จองงานใหม่','New booking'],assign:['เปลี่ยนคนขับ','Reassigned'],cancel:['ยกเลิกงาน','Cancelled'],start:['เริ่มงาน','Started'],finish:['จบงานแล้ว','Trip finished'],next:['อัปเดตงาน','Trip update']
}
function App(){
 const [en,setEn]=state(localStorage.getItem('lang')==='en'),[data,setData]=state(null),[busy,lock]=state(true),[notice,say]=state(''),[page,go]=state('trips')
 const [a,A]=state(dateTime(Math.ceil((Date.now()+3600000)/900000)*900000)),[b,B]=state(dateTime(Math.ceil((Date.now()+7200000)/900000)*900000))
 const [beneficiary,setBeneficiary]=state('')
 const [schedule,setSchedule]=state(null),[free,setFree]=state([]),[driver,pick]=state(null),[category,cat]=state('leave')
 const t=(th,english)=>en?english:th, w=k=>words[k]?.[+en]||k
 const m=data?.me,admin=m?.kind==='admin',dr=m?.kind==='driver',allowed=admin||dr||m?.kind==='staff'
 const name=id=>data.drivers.find(d=>d.id===id)?.[en?'english':'name']
 const fmt=v=>new Date(v).toLocaleString(t('th-TH','en-GB'),{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'})
 async function load(id){
 if(!id){setData(null);return}
 const me=await read(db.from('members').select('*').eq('id',id).single())
 const next={me}
 if(['staff','admin'].includes(me.kind)){
   [next.people,next.phone,next.places]=await Promise.all([
     act('people',{}),read(db.rpc('booking_phone')),read(db.from('booking_places').select('id,name').order('id'))
   ])
 }
 if(['staff','admin','driver'].includes(me.kind)){
 const tables=['drivers','trips','settings','alerts',...(me.kind==='staff'?[]:['requests']),...(me.kind==='admin'?['members']:[])]
 await Promise.all(tables.map(async table=>{
 let query=db.from(table).select('*')
 if(table==='alerts')query=query.order('created_at',{ascending:false}).limit(40)
 else if(['trips','requests'].includes(table))query=query.order('starts',{ascending:table==='trips'})
 else query=query.order('id')
 next[table]=await read(query)
 }))
 }
 setData(next)
 }
 async function run(fn){
 lock(true);say('')
 try{await fn()}catch(e){
 if(e.message==='line_retry')return say(t('ยืนยันการเข้าสู่ระบบไม่ได้ ลองกด “เข้าสู่ระบบผ่านเบราว์เซอร์” ด้านล่าง','Could not finish sign-in. Try “Sign in through browser” below.'))
 say(e.message==='setup'?t('ยังไม่ได้ตั้งค่า LINE สำหรับ URL นี้ กรุณาติดต่อผู้ดูแล','LINE is not configured for this URL. Contact your administrator.'):e.message==='busy'?t('ช่วงเวลานี้ไม่ว่าง กรุณาเลือกใหม่','Time unavailable. Choose another slot.'):e.message==='reassign_first'?t('กรุณาจัดคนแทนก่อนอนุมัติลา','Reassign overlapping trips first.'):t('ทำรายการไม่ได้ ตรวจข้อมูล สิทธิ์ หรือการเชื่อมต่อ แล้วลองใหม่','Check your details, access or connection and retry.'))
 }finally{lock(false)}
 }
 useEffect(()=>{
 let timer,ready=false,active=true,account
 run(async()=>{try{account=await init();await load(account)}finally{ready=true}})
 const {data:{subscription}}=db.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT'){clearTimeout(timer);account=null;setData(null)}
   if(ready&&event==='SIGNED_IN'&&session&&account!==session.user.id){
     clearTimeout(timer)
     account=session.user.id
     setData(null)
     timer=setTimeout(()=>{if(active)run(()=>load(account))},0)
   }
 })
 return ()=>{active=false;clearTimeout(timer);subscription.unsubscribe()}},[])
 useEffect(()=>{document.documentElement.lang=en?'en':'th'},[en])
 const reload=()=>load(m.id)
 function action(op,p,after){
 run(async()=>{await act(op,p);after?.();await reload();say(t('บันทึกแล้ว','Saved'))})
 }
 useEffect(()=>{
 setFree([]);pick(null)
 if(page!=='book'||!allowed||!a||!b||a>=b)return
 let active=true, checking=false
 async function refreshAvailability(){
   if(document.hidden||checking)return
   checking=true
   try{
     const rows=await act('free',range(a,b))
     if(!active)return
     setFree(rows)
     pick(current=>rows.includes(current)?current:null)
   }catch{
     if(active){setFree([]);pick(null);say(t('ตรวจเวลาไม่ได้','Could not load availability'))}
   }finally{checking=false}
 }
 refreshAvailability()
 const timer=setInterval(refreshAvailability,10000)
 document.addEventListener('visibilitychange',refreshAvailability)
 return ()=>{
   active=false
   clearInterval(timer)
   document.removeEventListener('visibilitychange',refreshAvailability)
 }
 },[page,a,b,data])
 const times=<><div className="times">{[[a,A,t('เริ่ม','Start')],[b,B,t('สิ้นสุด','End')]].map(([value,set,label])=><label key={label}>{label}<input type="datetime-local" required value={value} onChange={e=>set(e.target.value)}/></label>)}</div><small>{t('เวลาไทย · เวลางานปกติ','Bangkok time · Regular hours')} 08:00–17:00</small></>
 const tabs=allowed?[['trips',t('ตารางงาน','Trips')],...(!dr?[['book',t('จองใหม่','Book')]]:[]),...(dr||admin?[['requests',t('ลา / OT','Leave / OT')]]:[]),...(admin?[['members',t('จัดการ','Admin')]]:[]),['alerts',t('แจ้งเตือน','Alerts')]]:[]
 const upcoming=data?.trips?.filter(r=>!['done','cancelled'].includes(r.state))||[]
 function signout(){run(async()=>{await read(db.auth.signOut({scope:'local'}));location.replace(location.pathname)})}
 return <main>
 <header><img src={logo} alt="Thung Hua Sinn Group"/><button className="light" disabled={busy} onClick={()=>{const lang=en?'th':'en';localStorage.setItem('lang',lang);setEn(!en);if(allowed)action('language',{lang})}}>{t('English','ไทย')}</button></header>
 {notice&&<aside role="status" onClick={()=>say('')}>{notice} ×</aside>}
 {busy&&<progress/>}
 <fieldset disabled={busy}>
 {!m?<article className="login"><div className="cover"><small>THSG　 /　 STAFF SERVICES</small><h1>{t('จองคนขับรถ','Driver Booking')}</h1><p>{t('จองเวลา ดูตาราง และติดตามงาน','Book a driver and manage your schedule')}</p><svg viewBox="0 0 360 122" aria-hidden="true"><path d="M0 103H360M10 103V63H44V103M52 103V25H90V103M100 103V50H130V103M258 103V38H295V103M309 103V12H336V103" fill="none" stroke="#ffffff50" strokeWidth="2"/><path d="M79 96V77Q80 67 111 62L143 36Q151 29 198 32L239 60L267 67Q276 69 280 96Z" fill="white"/><path d="M125 60L152 38H173V60M181 38H197L230 60H181" fill="#036ca5"/>{[120,239].map(x=><g key={x}><circle cx={x} cy="94" r="17" fill="#122f56"/><circle cx={x} cy="94" r="8" fill="#b4e8f8"/></g>)}</svg></div>
 <section><h2>{t('สำหรับพนักงานและคนขับ','Staff and drivers')}</h2><p>{t('ใช้บัญชี LINE ของคุณ ไม่ต้องตั้งรหัสผ่านใหม่','Use your LINE account. No extra password needed.')}</p><button className="line" onClick={()=>run(()=>login(en?'en':'th'))}>{t('เข้าสู่ระบบด้วย LINE','Log in with LINE')}</button>
 <button className="light" onClick={()=>run(()=>login(en?'en':'th',true))}>{t('เข้าสู่ระบบผ่านเบราว์เซอร์','Sign in through browser')}</button>
 <small>{t('ครั้งแรกต้องให้ผู้ดูแลยืนยันสิทธิ์','First-time access requires administrator approval.')}</small></section></article>:
 <><div className="bar"><strong>{m.name} · {w(m.kind)}</strong><button className="light" onClick={()=>run(reload)}>↻ {t('โหลดใหม่','Refresh')}</button><button className="light" onClick={signout}>{t('ออก','Sign out')}</button></div>
 {!allowed?<section><h2>{w(m.kind)}</h2><p>{t('แจ้งรหัสนี้แก่ผู้ดูแลเพื่อยืนยันตัวตน','Share this reference with your administrator to verify your identity.')}</p><code>{m.id}</code></section>:<>
 <nav>{tabs.map(([id,label])=><button key={id} className={page===id?'active':''} onClick={()=>{go(id);say('')}}>{label}</button>)}</nav>
 {page==='book'&&!dr&&<form onSubmit={e=>{
 e.preventDefault();action('book',{...bookingFields(Object.fromEntries(new FormData(e.target))),...range(a,b),driver,beneficiary_id:beneficiary||null},()=>{go('trips');setSchedule(null);setBeneficiary('')})
 }}>
 <section><h2>{t('เลือกวันและเวลา','Choose dates and times')}</h2>{times}
 <h2>{t('คนขับ','Drivers')}</h2><small>{t('เว้นระหว่างงานที่ยังไม่เสร็จ','Buffer for open trips')} {data.settings[0].gap} {t('นาที · จบงานแล้วคืนเวลาทันที','min · Finished trips release their slots immediately')}</small>
 <div className="drivers">{data.drivers.map(d=><div key={d.id}>
   <button type="button" disabled={!free.includes(d.id)} className={driver===d.id?'active':'light'} onClick={()=>pick(d.id)}>{name(d.id)}<br/>{free.includes(d.id)?driver===d.id?'✓':t('ว่าง','Free'):t('ไม่ว่าง','Busy')}</button>
   <button type="button" className="calendarLink" aria-label={t('ตารางงาน ','Schedule for ')+name(d.id)} aria-expanded={schedule===d.id} onClick={()=>setSchedule(schedule===d.id?null:d.id)}>{schedule===d.id?t('ปิดตาราง','Close'):t('ดูตาราง','Schedule')}</button>
 </div>)}</div>
 {schedule!==null&&<div><h2>{t('ตารางของ','Schedule for')} {name(schedule)}</h2><Schedule key={schedule+a.slice(0,10)} driverId={schedule} firstDay={a.slice(0,10)||dateTime(Date.now()).slice(0,10)} t={t} fmt={fmt}/></div>}
 </section>
 <section><label>{t("จองให้","Book for")}<select value={beneficiary} onChange={e=>setBeneficiary(e.target.value)}><option value="">{t("ตัวเอง","Myself")}</option>{data.people?.filter(x=>x.id!==m.id).map(x=><option key={x.id} value={x.id}>{x.name} · {x.id.slice(0,8)}</option>)}</select></label><label>{t("ผู้เดินทาง / ผู้ติดต่อ","Passenger / contact")}<input name="passenger" required readOnly maxLength={100} value={data.people?.find(x=>x.id===beneficiary)?.name||m.name}/></label></section>
 <BookingFields places={data.places} phone={data.phone} t={t}/>
 <button disabled={!driver||!free.includes(driver)}>{t('ยืนยันการจอง','Confirm booking')}</button></form>}

 {page==='trips'&&<>
 <div className="cover"><small>DRIVER BOOKING</small><h1>{admin?t('ตารางรวม','All trips'):t('ตารางของฉัน','My trips')}</h1>{upcoming.length} {t('งานที่ยังไม่จบ','open trips')}</div>
 {!data.trips.length&&<section>{t('ยังไม่มีงาน','No trips yet')}</section>}
 {[...upcoming,...data.trips.filter(r=>!upcoming.includes(r)).reverse()].map(r=>{
 const open=upcoming.includes(r),id=r.id
 return <section key={id}><mark>{w(r.state)}</mark><h2>{name(r.driver)}</h2>
 <strong>{fmt(r.starts)} – {fmt(r.ends)}</strong><p>{t('จองโดย','Booked by')} {r.requester} · <a href={'tel:'+r.phone}>{r.phone}</a><br/>{t('ผู้เดินทาง','Passenger')} {r.passenger}</p>
 {r.stops.map((s,i)=><div className="stop" key={i}>{i<r.progress?'✓ ':''}{s.kind==='pickup'?t('รับที่','Pick up at'):s.kind==='dropoff'?t('ส่งที่','Drop off at'):i+1}　<a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.place)} target="_blank" rel="noreferrer">{s.place}</a>{(!s.kind||s.hasInstructions)&&<><br/>{s.task}</>}</div>)}
 {r.state==='done'&&r.actual_end&&<p>{t('จบงานจริง','Actual finish')} · {fmt(r.actual_end)}</p>}
 {r.problem&&<p>{r.problem}</p>}
 {dr&&open&&r.state!=='issue'&&<>
 {r.state==='running'?<>
 {r.progress+1<r.stops.length&&<button className="light" onClick={()=>action('next',{id})}>{t('เสร็จจุดที่ ','Complete stop ')+(r.progress+1)}</button>}
 <button onClick={()=>{
   if(r.progress+1<r.stops.length&&!confirm(t('ยังมีจุดที่ไม่ได้กดเสร็จ ยืนยันว่าทำครบทุกจุดและจบงานทันที?','Some stops are unchecked. Confirm all stops are complete and finish now?')))return
   action('finish',{id})
 }}>{t('จบงาน','Finish trip')}</button>
 </>:<button onClick={()=>action(r.state==='confirmed'?'ack':'start',{id})}>{r.state==='confirmed'?t('รับทราบ','Acknowledge'):t('เริ่มงาน','Start trip')}</button>}
 {r.state!=='running'&&<button className="light" onClick={()=>{const problem=prompt(t('ระบุปัญหา','Describe the issue'));if(problem?.trim())action('issue',{id,problem})}}>{t('แจ้งปัญหา','Report issue')}</button>}</>}
 {open&&r.state!=='running'&&!dr&&(admin||r.owner_id===m.id)&&<>
 {admin&&<form onSubmit={e=>{e.preventDefault();action('assign',{id,driver:+e.target.replacement.value})}}><select required name="replacement" aria-label="Replacement"><option value="">{t('เลือกคนแทน','Replacement driver')}</option>{data.drivers.filter(d=>d.id!==r.driver).map(d=><option key={d.id} value={d.id}>{name(d.id)}</option>)}</select><button>{t('เปลี่ยนคนขับ','Reassign')}</button></form>}
 <button className="light" onClick={()=>confirm(t('ยกเลิกงานนี้?','Cancel trip?'))&&action('cancel',{id})}>{t('ยกเลิกการจอง','Cancel booking')}</button></>}
 </section>})}</>}
 {page==='requests'&&(admin||dr)&&<>
 {dr&&<section><form onSubmit={e=>{e.preventDefault();const form=e.target;action(category,{...range(a,b),...Object.fromEntries(new FormData(form))},()=>form.reset())}}>
 <select aria-label="Request" value={category} onChange={e=>cat(e.target.value)}><option value="leave">{w('leave')}</option><option value="ot">{w('ot')}</option></select>
 {times}
 {category==='ot'&&<label>{t('พัก (นาที)','Break (minutes)')}<input type="number" name="pause" min="0" defaultValue="0" required/></label>}
 <label>{t('เหตุผล / รายละเอียด','Reason / details')}<input required name="note" maxLength={500}/></label><button>{t('ส่งคำขอ','Submit')}</button></form></section>}
 {!data.requests.length&&<section>{t('ไม่มีคำขอ','No requests')}</section>}
 {data.requests.map(r=>{
 const mins=Math.floor((Date.parse(r.ends)-Date.parse(r.starts))/60000)-r.pause
 return <section key={r.id}><mark>{w(r.state)}</mark><h2>{name(r.driver)} · {w(r.category)}</h2>{fmt(r.starts)} – {fmt(r.ends)}
 {r.category==='ot'&&<p>{Math.floor(mins/60)} {t('ชม.','hr')} {mins%60} {t('นาที','min')}</p>}<p>{r.note}</p>
 {admin&&r.state==='pending'&&<div className="bar">{['approved','declined'].map((op,i)=><button key={op} className={i?'light':''} onClick={()=>action(op,{id:r.id})}>{i?t('ไม่อนุมัติ','Decline'):t('อนุมัติ','Approve')}</button>)}</div>}</section>})}</>}
 {page==='members'&&admin&&<>
 <section><h2>{t('สถานที่รับ–ส่ง','Pickup and drop-off locations')}</h2>
 <form onSubmit={e=>{
  e.preventDefault()
  const form=e.currentTarget
  const place=form.elements.namedItem('place').value.trim()
  if(!place)return
  run(async()=>{
    const {error}=await db.from('booking_places').insert({name:place})
    if(error?.code==='23505')return say(t('มีสถานที่นี้แล้ว','Location already exists'))
    if(error)throw error
    form.reset();await reload();say(t('เพิ่มสถานที่แล้ว','Location added'))
  })
 }}>
 <label>{t('ชื่อสถานที่หรือที่อยู่','Location or address')}<input name="place" required maxLength={200}/></label>
 <button>{t('เพิ่มสถานที่','Add location')}</button>
 </form><details><summary>{t('รายการสถานที่','Locations')} ({data.places.length})</summary><ul>{data.places.map(p=><li key={p.id}>{p.name}</li>)}</ul></details></section>
 <section><h2>{t('เพิ่มคนขับ','Add driver')}</h2><form onSubmit={e=>{e.preventDefault();const form=e.target;action('add_driver',Object.fromEntries(new FormData(form)),()=>form.reset())}}><label>{t('ชื่อภาษาไทย','Thai name')}<input name="name" required maxLength={100}/></label><label>{t('ชื่อภาษาอังกฤษ','English name')}<input name="english" required maxLength={100}/></label><button>{t('เพิ่มคนขับ','Add driver')}</button></form></section>
 <section><form onSubmit={e=>{e.preventDefault();action('gap',{gap:+e.target.gap.value})}}><label>{t('ระยะห่างระหว่างงาน (นาที)','Buffer (minutes)')}<input type="number" min="0" max="180" required name="gap" defaultValue={data.settings[0].gap}/></label><button>{t('บันทึก','Save')}</button></form></section>
 {data.members.filter(r=>r.id!==m.id).map(r=><section key={r.id+r.kind+r.driver}><h2>{r.name} · {w(r.kind)}</h2><code>{r.id}</code>
 <form onSubmit={e=>{e.preventDefault();const v=e.target.access.value;if(confirm(t('ยืนยันตัวตนเจ้าของบัญชีและเปลี่ยนสิทธิ์?','Identity verified? Change access?')))action('access',{id:r.id,kind:+v?'driver':v,driver:+v||null})}}>
 <select name="access" aria-label="Role" defaultValue={r.driver||r.kind}>{['pending','staff','admin','disabled'].map(k=><option key={k} value={k}>{w(k)}</option>)}{data.drivers.map(d=><option key={d.id} value={d.id}>{w('driver')} · {name(d.id)}</option>)}</select><button>{t('กำหนดสิทธิ์','Set access')}</button></form></section>)}</>}
 {page==='alerts'&&<section><h2>LINE · 18:00</h2><p>{t('เพิ่มเพื่อนบัญชีบริษัทเพื่อรับข้อความทาง LINE','Add the company LINE account to receive updates.')}</p>{!data.alerts.length&&t('ยังไม่มีการแจ้งเตือน','No notifications yet')}{data.alerts.map(r=><div className="stop" key={r.id}>{r.message.startsWith('summary:')?t('สรุปงานวันถัดไป','Next-day schedule')+' · '+r.message.slice(8):w(r.message)}<br/><small>{fmt(r.created_at)}</small></div>)}</section>}
 </>}</>}
 </fieldset>
 </main>
}
createRoot(document.getElementById('root')).render(<App/>)
