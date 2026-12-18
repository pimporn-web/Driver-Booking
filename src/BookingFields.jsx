import React, {useEffect, useState} from 'react'
import {db,read} from './lib/supabaseClient'

function Place({label,field,places,t}){
 const [choice,choose]=useState('')
 return <div>
   <label>{label}
    <select required name={choice==='custom'?undefined:field} value={choice} onChange={e=>choose(e.target.value)}>
     <option value="" disabled>{t('เลือกสถานที่','Choose a location')}</option>
     {places.map(p=><option key={p.id} value={'place:'+p.name}>{p.name}</option>)}
     <option value="custom">{t('ระบุเอง','Enter manually')}</option>
    </select>
   </label>
   {choice==='custom'&&<label>{label} · {t('ระบุเอง','Enter manually')}
     <input name={field+'Text'} required pattern=".*\S.*" maxLength={200} placeholder={t('พิมพ์ชื่อสถานที่หรือที่อยู่','Place or address')}/>
   </label>}
 </div>
}

export function BookingFields({places,phone,t}){
 return <section>
  <label>{t('เบอร์โทรผู้จอง','Requester phone')}
   <input name="phone" autoComplete="tel" type="tel" required minLength={7} maxLength={20} defaultValue={phone||''}/>
  </label>
  <small>{t('แก้ไขได้ ระบบจะใช้เบอร์ที่จองสำเร็จล่าสุดในครั้งถัดไป','Editable. Your last confirmed booking supplies the next default.')}</small>
  <hr/>
  <Place label={t('รับที่','Pick up at')} field="pickup" places={places} t={t}/>
  <Place label={t('ส่งที่','Drop off at')} field="dropoff" places={places} t={t}/>
  <label>{t('คำสั่งอื่น ๆ (ไม่บังคับ)','Additional instructions (optional)')}
   <textarea name="instructions" maxLength={500} rows={3}/>
  </label>
 </section>
}

export function Schedule({driverId,firstDay,t,fmt}){
 const [day,setDay]=useState(firstDay)
 const [result,update]=useState(null)
 const [retry,refresh]=useState(0)
 useEffect(()=>{
   let active=true
   update(null)
   if(day)read(db.rpc('driver_week',{driver_id:driverId,first_day:day}))
    .then(rows=>{if(active)update(rows)})
    .catch(()=>{if(active)update(false)})
   return ()=>{active=false}
 },[day,driverId,retry])
 function shift(n){
   const next=new Date(day+'T00:00:00Z')
   next.setUTCDate(next.getUTCDate()+n)
   setDay(next.toISOString().slice(0,10))
 }
 return <div className="schedule">
  <label>{t('ดูตาราง 7 วัน เริ่มวันที่','7-day schedule starting on')}
   <input type="date" value={day} onChange={e=>setDay(e.target.value)}/>
  </label>
  <div className="bar">
   <button className="light" type="button" disabled={!day} onClick={()=>shift(-7)}>‹ {t('ก่อนหน้า','Previous')}</button>
   <button className="light" type="button" onClick={()=>refresh(n=>n+1)}>{t('โหลดใหม่','Refresh')}</button>
   <button className="light" type="button" disabled={!day} onClick={()=>shift(7)}>{t('ถัดไป','Next')} ›</button>
  </div>
  <div aria-live="polite">{day&&(result===null?t('กำลังโหลด…','Loading…'):result===false?t('โหลดตารางไม่ได้ ลองใหม่','Unable to load. Please retry.'):result.length===0?t('ไม่มีงานที่รอดำเนินการในช่วงนี้','No open bookings in this period'):result.map((r,i)=>
   <div className="stop" key={i}><strong>{t('จองโดย','Booked by')} {r.requester}</strong><br/>{fmt(r.starts)} – {fmt(r.ends)}</div>))}</div>
  <small>{t('แสดงเฉพาะงานที่ยังไม่จบ เวลาว่างรวมวันลาและระยะเผื่อแล้ว','Open bookings only. Availability also accounts for leave and buffer time.')}</small>
 </div>
}
