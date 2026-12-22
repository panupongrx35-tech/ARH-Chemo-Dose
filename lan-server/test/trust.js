// Chrome ตัวจริงต้องเปิดทุกที่อยู่ของเครื่องแม่ได้โดยไม่มีคำเตือนใบรับรอง
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({channel:'chrome'}),p=await b.newPage();for(const u of process.env.LAN_URLS.split(' ')){await p.goto(u);await p.waitForSelector('#lgp2');console.log('trusted',u)}await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
