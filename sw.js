// ChemoRx service worker – app shell offline. ข้อมูลผู้ป่วยไม่ผ่านไฟล์นี้ (อยู่ใน localStorage/IndexedDB หรือฐานข้อมูลคลาวด์ Firebase ซึ่ง SDK จัดการเอง)
const CACHE='chemorx-06e2491069';
const SHELL=['./','./index.html','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon-32.png','./vendor/firebase/10.14.1/firebase-app-compat.js','./vendor/firebase/10.14.1/firebase-auth-compat.js','./vendor/firebase/10.14.1/firebase-firestore-compat.js',
/*LAZY*/'./lazy/bot.js?v=3kSGrOzVNA','./lazy/logos.js?v=dQxa5mJ38d'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'no-cache'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('chemorx-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin===location.origin){
    // หน้าแอป: ลองโหลดเวอร์ชันใหม่ก่อน ถ้าออฟไลน์ใช้ที่เก็บไว้
    if(r.mode==='navigate'){e.respondWith(fetch(r).then(res=>{const c=res.clone();caches.open(CACHE).then(x=>x.put('./index.html',c));return res;}).catch(()=>caches.match('./index.html')));return;}
    // ตัวอ่านใบสั่งยา (ราว 10 MB) เก็บเมื่อใช้ครั้งแรก แยก cache ไว้ไม่ต้องโหลดใหม่ทุกครั้งที่แอปอัปเดต เปลี่ยนไฟล์ใน vendor/ocr แล้วให้เพิ่มเลขท้ายชื่อ
    if(u.pathname.includes('/vendor/ocr/')){e.respondWith(caches.open('arh-ocr-1').then(c=>c.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res;}))));return;}
    // ไฟล์ที่โหลดเมื่อจำเป็น: มีรหัสรุ่นใน ?v= เก็บไว้ใช้ออฟไลน์ด้วย
    if(u.pathname.includes('/lazy/')){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));}return res;})));return;}
    e.respondWith(caches.match(r).then(m=>m||fetch(r)));return;
  }
  // ฟอนต์ Google (Sarabun) เก็บไว้ใช้ออฟไลน์
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));return res;})));
  }
});
