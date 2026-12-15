# Driver Booking

เว็บมือถือไทยและอังกฤษสำหรับพนักงาน คนขับ และผู้ดูแล ใช้ React + Vite, Supabase Auth, PostgreSQL และ LINE เวลาในระบบคือ Asia/Bangkok

## เปิดเว็บ
ใช้ Node.js 22.22.0 และ npm จากโฟลเดอร์โปรเจกต์

```sh
npm ci --ignore-scripts
npm run dev
npm run build
```

เปิด URL ที่ Vite แสดงในเครื่อง หน้าเข้าสู่ระบบตรวจ APP_URL ให้ตรงทุกตัวอักษร สำหรับ production ใช้ไฟล์ dist ผ่าน HTTPS เท่านั้น บน GitHub ให้เปิด Settings → Pages → Source → GitHub Actions แล้วตรวจงาน Verify and deploy เมื่อ PR ผ่านการตรวจและเจ้าของอนุมัติรวมเข้า main เส้นทางที่ตั้งไว้คือ /Driver-Booking/ หากใช้โดเมนหรือ path อื่นให้แก้ build script, APP_URL และ Callback URL ให้ตรงกัน อย่าใช้โดเมนเดียวกับเว็บที่ไม่น่าเชื่อถือเพราะใช้พื้นที่เก็บเซสชันร่วมกัน

## ฐานข้อมูล
โครงการ Driver Booking ที่เชื่อมไว้มี migrations, รายชื่อจริง 9 คน, งาน Cron และ Edge Function แล้ว ห้ามรัน migrations ซ้ำ ข้อมูลเริ่มต้นของงานและบัญชีว่าง เว็บไม่ใช้ข้อมูลจำลอง

สำหรับฐานใหม่บน Supabase ให้เปิด SQL Editor แล้วรันไฟล์ supabase/migrations ตามลำดับ แก้ URL ของ worker ใน line_queue ก่อนรัน ตรวจว่ามีฟังก์ชันระบบ public.rls_auto_enable() ก่อนใช้คำสั่ง revoke บรรทัดแรก เพิ่มรายชื่อภายในผ่าน Table Editor ตาราง drivers โดยกำหนด id, name, english เอง ห้ามเผยแพร่รายชื่อใน repo จากนั้นเปลี่ยน URL และ publishable key ใน src/lib/supabaseClient.js และ deploy supabase/functions/driver-line/index.ts ชื่อ driver-line ปิด gateway JWT สำหรับฟังก์ชันนี้เท่านั้น เพราะต้องเข้าทาง LINE ก่อนมี Supabase session ฟังก์ชันตรวจ LINE ID token หรือรหัสส่งงานอายุ 90 วินาทีเอง

## ตั้งค่า LINE ครั้งแรก
1. ผู้ดูแลบริษัทสร้าง [LINE Official Account และเปิด Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) ผ่าน LINE Official Account Manager เลือก Provider ของบริษัท
2. ไปที่ [LINE Developers Console](https://developers.line.biz/console/) เลือก Provider เดียวกัน สร้าง [LINE Login channel](https://developers.line.biz/en/docs/line-login/getting-started/) ประเภท Web app และเลือก Linked LINE Official Account ให้ตรงกับข้อแรก
3. ใน LINE Login → Callback URL ใส่ URL เว็บจริงพร้อม / ท้าย เช่น https://pimporn-web.github.io/Driver-Booking/ เมื่อ Pages เปิดแล้ว ใช้ URL เว็บ ไม่ใช่ URL ของ Edge Function ดู [ขั้นตอน OAuth](https://developers.line.biz/en/docs/line-login/integrate-line-login/)
4. เปิด [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/flattuhwjbjtotelwmxe/functions/secrets) และเพิ่ม 4 ค่า ใส่ตรง Dashboard เท่านั้น
   - APP_URL คือ URL จากข้อ 3
   - LINE_CHANNEL_ID และ LINE_CHANNEL_SECRET จาก Basic settings ของ LINE Login
   - LINE_MESSAGING_TOKEN คือ Channel access token จาก Messaging API ของ Official Account กำหนดผู้รับผิดชอบต่ออายุและหมุนเวียน
5. ให้ผู้ทดสอบมีสิทธิ์เข้าถึง LINE Login channel ระหว่างพัฒนา เปิดเว็บผ่านเบราว์เซอร์ปกติ กดเข้าสู่ระบบ ยินยอมและเพิ่มเพื่อน OA เพื่อรับข้อความ เมื่อทดสอบครบจึงเปิดสถานะ Published สำหรับพนักงาน ตรวจเงื่อนไขและโควตา [การส่งข้อความ](https://developers.line.biz/en/docs/messaging-api/sending-messages/)
6. เปิด Email provider ของ Supabase Auth สำหรับการออก session ภายใน ปิด public signup และ anonymous sign-ins บัญชีภายในใช้ UUID สุ่มกับโดเมน .invalid ฟังก์ชันใช้ Admin API และแลก token ฝั่งเซิร์ฟเวอร์ ไม่มีอีเมลหรือรหัสผ่านที่พนักงานต้องกรอก ห้ามเปลี่ยนอีเมลภายในด้วยตนเอง

## Admin คนแรก
ให้ผู้ดูแลเข้าสู่ระบบ LINE หนึ่งครั้งแล้วนำ UUID จากหน้ารออนุมัติมาเทียบผ่านช่องทางภายใน ตรวจว่าบัญชีตรงกับผู้ดูแลจริง อย่าใช้ชื่อ LINE อย่างเดียว จากนั้นเจ้าของฐานข้อมูลแทนที่ UUID ด้านล่างและรันใน Supabase SQL Editor ครั้งเดียว

```sql
update public.members set kind='admin'
where id='REPLACE_WITH_VERIFIED_UUID'::uuid and kind='pending'
and not exists(select 1 from public.members where kind='admin')
returning id,kind;
```

กดโหลดใหม่ในเว็บ จากเมนูจัดการตรวจ UUID ของทุกคนก่อนกำหนดสิทธิ์ staff หรือผูก driver ให้ถูกคน ห้ามผูกคนใหม่กับรหัสคนขับเก่าเพราะจะเห็นประวัติงานของรหัสนั้น ตรวจให้ครบทั้ง 9 คนก่อนเปิดรับจอง คนขับที่ยังไม่มีบัญชีจะไม่ได้ข้อความเมื่อจอง ยกเลิกสิทธิ์ด้วย disabled และเพิกถอนเซสชันจาก Auth เมื่อพ้นสภาพ

## ตรวจรับก่อนใช้งาน
- ใช้ staging ที่ว่าง มี drivers id 1 และ 2 รัน supabase/tests/access.sql ทั้งไฟล์ ต้องได้ passed และ rollback ไม่ทิ้งงานทดสอบ
- ใช้บัญชีจริงสองบัญชีและคนขับ จองหลายจุดแล้วรีโหลด ตรวจว่าผู้จองคนอื่นเห็นเฉพาะว่างหรือไม่ว่าง ลองยืนยันพร้อมกัน ทดสอบงานข้ามคืน การแก้เวลาปัจจุบันทำโดยยกเลิกแล้วจองใหม่
- ให้คนขับแจ้งปัญหา จัดคนแทน ตรวจว่าคนเดิมเข้าไม่ถึงงานหลังโหลดใหม่ ลองรับทราบ เริ่มและปิดงาน ยื่นลาและ OT ตรวจเวลาหักพักและผลอนุมัติ
- ตรวจ iPhone และ Android ทั้งสองภาษา รวมการกลับจาก LINE, ปิดเปิดหน้าใหม่ และ sign out หากเซสชันสิ้นสุดให้เข้าสู่ระบบใหม่
- Cron สรุป 11:00 UTC หรือ 18:00 ไทยเฉพาะคนที่มีงานเริ่มพรุ่งนี้ ตรวจคิวทุกนาที ส่งซ้ำได้ไม่เกิน 5 ครั้งภายใน 24 ชม. ตรวจ alerts.sent_at และ attempts รวมถึง Cron history ค่าที่ส่งสำเร็จหมายถึง API รับคำขอ ไม่ยืนยันว่าคนขับอ่านแล้ว
- ตรวจผู้มีสิทธิ์ Admin, การเก็บข้อมูลเบอร์โทรและวันลา, การจำกัดอัตราเข้าสู่ระบบ, ขอบเขตการส่งข้อมูลให้ LINE และการสำรองข้อมูลกับบริษัทก่อนเปิดจริง

## ความปลอดภัย
หน้าเว็บใช้ publishable key ที่เปิดเผยได้เท่านั้น service role และ LINE secrets ใช้บนเซิร์ฟเวอร์ ห้าม commit ค่าใน .env หรือส่งผ่านแชต ตารางเปิด RLS การเขียนผ่าน RPC ที่ตรวจ auth.uid() และบทบาท ฐานข้อมูลล็อกขณะตรวจเวลาและจอง ห้ามเปิด schema dispatch สู่ Data API

GitHub Actions ตรวจ Gitleaks ใน PR และเมื่อ push เข้า main และ feature/driver-booking หากพบ secret ให้หยุดเผยแพร่ เพิกถอนหรือหมุนเวียนทันทีแล้วตรวจประวัติ การลบจากไฟล์ล่าสุดไม่เพียงพอ Gitleaks ไม่รับรองความปลอดภัยทั้งระบบ

## จองแทนและเพิ่มคนขับ / Delegated booking and driver creation
- ผู้จองเลือกตัวเองหรือพนักงานที่ได้รับอนุมัติและเชื่อม LINE แล้วจากหน้า Book; ระบบเก็บ owner_id และ beneficiary_id แยกกัน ผู้ถูกจองเห็นงานใน My trips และได้รับ LINE แจ้งเตือนเมื่อจองหรืออัปเดต ผู้จองและ Admin ยังเป็นผู้ยกเลิกงานได้ตามสิทธิ์เดิม
- Admin เปิดเมนู Admin แล้วกรอกชื่อไทยและอังกฤษเพื่อเพิ่มคนขับ ระบบจัดสรร ID ให้เอง จากนั้นผูกบัญชี LINE ของคนขับผ่านเมนูกำหนดสิทธิ์เดิม
- ฐานเดิมได้รับ migration delegated_booking_and_driver_add และ passenger_daily_summary แล้ว ไม่ต้องรันซ้ำ ไฟล์ SQL อ้างอิงอยู่ใน supabase/ สำหรับฐานใหม่ให้ใช้หลัง migrations เดิม และตรวจ ID ของ Cron job ก่อนรันไฟล์ summary
- LINE สรุปจำนวนงานวันถัดไปและเวลาเริ่มงานแรกเวลา 18:00 ไทย ให้คนขับและผู้ใช้บริการ โดยเปิดลิงก์เว็บเพื่อดูรายละเอียดงานทั้งหมด ต้องเพิ่มเพื่อน OA ก่อนรับข้อความ
- ก่อน merge ให้ทดสอบด้วยบัญชี staff สองบัญชีและ admin: จองแทน, ตรวจ RLS ของผู้ใช้ที่ไม่เกี่ยวข้อง, ตรวจ LINE ของผู้ถูกจอง, ยกเลิกและเปลี่ยนคนขับ, เพิ่มคนขับและตรวจ availability, ทดสอบว่า staff เรียก add_driver ไม่ได้ และตรวจ Cron summary. ยังไม่ได้ยืนยันการส่ง LINE จริงหรือ build ในการแก้ไขครั้งนี้
