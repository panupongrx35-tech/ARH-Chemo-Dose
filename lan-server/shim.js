/* ===== โหมดเครื่องแม่ (LAN): ใช้บัญชีและข้อมูลชุดเดียวกันทุกคอม =====
   ส่วนนี้เครื่องแม่เติมเข้ามาในไฟล์แอปตัวเดิม ไม่แก้สูตร ยา หรือ protocol
   applied = ข้อมูลที่หน้าจอนี้ใช้อยู่ · remote = ข้อมูลล่าสุดที่เครื่องแม่ส่งมา
   ระหว่างกรอกฟอร์ม ของใหม่จะรอใน remote เพื่อไม่ให้ช่องที่พิมพ์ค้างหาย และเพื่อรู้ว่ามีการแก้ชนกันหรือไม่ */
const LAN=(()=>{
const J=x=>x==null?x:JSON.parse(JSON.stringify(x)),eq=(a,b)=>canon(a)===canon(b),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function canon(x){return JSON.stringify(x,(k,v)=>obj(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v)}
const K=(c,i)=>c+"/"+i,rid=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,"0")).join("");
const remote=new Map(),applied=new Map(),mine=new Map(),flying=new Map(),subs=[];
let stash=[],on=false,authLost=false,inSnap=false,want=false,dirty=false,waiting=false,es=null,beat=0,poison=-1e9,queue=[],chain=Promise.resolve(),firstAll=null,started=false;

/* ---------- เรียกเครื่องแม่ ---------- */
class LanErr extends Error{constructor(m,kind,extra){super(m);this.kind=kind;Object.assign(this,extra)}}
async function api(path,body,opt={}){let r;try{r=await fetch("/api/"+path,body===undefined&&!opt.method?{signal:AbortSignal.timeout(15000)}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000),...opt})}catch(e){throw new LanErr("ติดต่อเครื่องแม่ไม่ได้","offline")}
 const o=await r.json().catch(()=>({}));if(r.ok)return o;if(r.status===401&&V.user){authLost=true;bar()}
 throw new LanErr(o.error||"เครื่องแม่ตอบผิดพลาด ("+r.status+")",r.status===409&&o.docs?"clash":r.status===401?"auth":"server",{docs:o.docs})}

/* ---------- รวมการแก้ไขจากหลายเครื่อง ---------- */
class Clash extends Error{constructor(path,theirs,ours){super("clash");Object.assign(this,{path,theirs,ours})}}
/* b = ค่าที่หน้าจอนี้เห็นตอนเริ่มแก้, t = ค่าล่าสุดในเครื่องแม่, m = ค่าที่จะบันทึก */
function merge(b,t,m,depth,rule,path=[]){
 if(eq(m,b))return t;if(eq(t,b))return m;
 const r=rule(path,b,t,m);if(r!==undefined)return r;
 if(depth>0&&obj(t)&&obj(m)&&(b==null||obj(b))){const o={};for(const k of new Set([...Object.keys(t),...Object.keys(m)])){const v=merge((b||{})[k],t[k],m[k],depth-1,rule,path.concat(k));if(v!==undefined)o[k]=v}return o}
 /* ต้องอยู่หลัง rule: สองเครื่องตัดสต็อกเท่ากันพร้อมกันได้ยอดเท่ากัน แต่ต้องหักสองครั้ง */
 if(eq(t,m))return m;
 throw new Clash(path,t,m)}
const arr2=a=>Array.isArray(a)?{...a}:a,back=o=>{const n=Math.max(-1,...Object.keys(o).map(Number))+1;return Array.from({length:n},(_,i)=>o[i]??0)};
function mergeDoc(c,id,b,t,m,counting){
 const at=p=>p.length===1&&p[0]==="at";
 if(c!=="settings")return merge(b,t,m,1,(p,x,y,z)=>at(p)?z:undefined);
 if(id==="stock"){const f=o=>o&&{...o,st:arr2(o.st),mn:arr2(o.mn)};
  /* ตัดสต็อกพร้อมกันหลายเครื่อง: หักรวมกัน · นับสต็อกใหม่ (หน้าคลังยา) ชนกับการตัด: ให้นับซ้ำ */
  const o=merge(f(b),f(t),f(m),2,(p,x,y,z)=>p[0]==="st"&&p.length===2&&!counting&&[x,y,z].every(n=>typeof n==="number")?Math.max(0,+(y+z-x).toFixed(4)):undefined);
  return{...o,st:back(o.st),mn:back(o.mn)}}
 if(id==="vial_shares"){const f=o=>o&&{...o,vials:Object.fromEntries((o.vials||[]).map(v=>["v"+v.id,v]))},o=merge(f(b),f(t),f(m),2,(p,x,y,z)=>at(p)?z:undefined);return{...o,vials:Object.values(o.vials)}}
 return merge(b,t,m,2,(p,x,y,z)=>at(p)?z:undefined)}

/* ---------- ส่งข้อมูลเข้าแอป ---------- */
/* ค่าเริ่มต้นของแอป ใช้คืนค่าเมื่อบันทึกไม่ผ่านและเครื่องแม่ยังไม่เคยมีค่านั้น */
let DEF={},undo=false;
const snapDoc=(c,i)=>{const a=applied.get(K(c,i)),d=a&&a.data||(undo&&c==="settings"?DEF[i]:null);return{id:i,exists:!!d,data:()=>J(d)||undefined}};
const snapCol=c=>({docs:[...applied].filter(([k,v])=>v.data&&k.startsWith(c+"/")).map(([k,v])=>({id:k.slice(c.length+1),data:()=>J(v.data),at:v.data.at||0})).sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1))});
function fire(keys){const was=inSnap;inSnap=true;try{for(const s of subs)if(keys.some(k=>s.id!=null?k===K(s.c,s.id):k.startsWith(s.c+"/")))try{s.cb(s.id!=null?snapDoc(s.c,s.id):snapCol(s.c))}catch(e){console.error(e)}}finally{inSnap=was}}
const behind=()=>[...remote].filter(([k,v])=>(applied.get(k)||{rev:0}).rev!==v.rev).map(([k])=>k);
function take(keys){keys.forEach(k=>applied.set(k,remote.get(k)));if(keys.length)fire(keys)}
const typing=()=>{const a=document.activeElement;return!!(a&&a.closest&&a.closest("#app")&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))};
const VIEW=["dash","cal","rp"];
function pump(own){
 if(own){want=false;take(own);if(want)render();return}
 const keys=behind();if(!keys.length)return;
 if(S.tab==="calc"){ /* หน้าคำนวณต้องรู้ข้อมูลล่าสุดทันที (เทียบ cycle ก่อน) แต่ห้ามล้างค่าที่กรอกค้าง */
  want=false;take(keys);if(!want)return;
  if(dirty||typing()){try{if((document.activeElement||{}).closest&&document.activeElement.closest("#dr"))uw();else upd()}catch(e){console.error(e)}}else render();return}
 if(VIEW.includes(S.tab)?typing():dirty||typing()){waiting=true;bar();return}
 want=false;take(keys);if(want)render()}
function hear(docs,all){
 if(all){const seen=new Set(docs.map(d=>K(d.col,d.id)));docs.forEach(d=>remote.set(K(d.col,d.id),{rev:d.rev,data:d.data}));for(const[k,v]of remote)if(!seen.has(k)&&v.data)remote.set(k,{rev:-Date.now(),data:null})}
 else docs.forEach(d=>{const k=K(d.col,d.id);if(flying.get(k)){stash.push(d);return}if((remote.get(k)||{rev:0}).rev>=d.rev)return;remote.set(k,{rev:d.rev,data:d.data});
  if(d.col==="visits"&&d.data&&S.tab==="calc"&&d.data.hn===S.hn)note(`มีการบันทึก visit ของ HN ${d.data.hn} จากเครื่องอื่น${d.data.by?" โดย "+d.data.by:""} วันที่ ${fmtBE(d.data.date)} · โปรแกรมใช้ข้อมูลใหม่ในคำเตือนแล้ว กรุณาตรวจขนาดยาอีกครั้งก่อนบันทึก`)});
 if(started)pump()}

/* ---------- บันทึก ---------- */
const NAME={patients:"ข้อมูลผู้ป่วย",visits:"Visit",pcare:"บันทึกบริบาลเภสัชกรรม",rxfiles:"ใบสั่งยาที่แนบ",stock:"ยอดคลังยา",vial_shares:"Vial Sharing",drugs:"บัญชียา",drugadd:"รายการยาที่เพิ่ม",protocols:"protocol ที่เพิ่มเอง",alerts:"เกณฑ์เตือน",calc14:"ค่าตั้งการคำนวณ",holidays:"วันหยุด",vs_bud:"ค่า BUD",logo:"โลโก้"},
 FIELD={nm:"ชื่อ-สกุล",sx:"เพศ",dob:"วันเกิด",dx:"Diagnosis",pc:"Protocol"},nameOf=o=>NAME[o.col==="settings"?o.id:o.col]||o.id;
function write(op,col,id,data){const k=K(col,id),base=mine.has(k)?mine.get(k):J((applied.get(k)||{}).data)||null,m=op==="del"?null:J(data);
 mine.set(k,m);const o={op,col,id,k,base,m,counting:S.tab==="st"};
 return new Promise((ok,no)=>{if(!queue.length)Promise.resolve().then(()=>{const q=queue;queue=[];chain=chain.then(()=>send(q))});queue.push({o,ok,no})})}
async function send(q){const ops=q.map(x=>x.o);ops.forEach(o=>flying.set(o.k,(flying.get(o.k)||0)+1));let err=null,docs=null;
 try{
  if(!on||authLost)throw new LanErr("ขาดการเชื่อมต่อกับเครื่องแม่","offline");
  if(ops.some(o=>o.col==="visits")&&performance.now()-poison<3000)throw new LanErr("ตัดสต็อกไม่สำเร็จ จึงยังไม่ได้บันทึก visit","server");
  for(let n=0;!docs;n++){const body={mid:rid(),ops:ops.map(o=>{const r=remote.get(o.k),t=r&&r.data||null;
    if(o.op==="del")return{op:"del",col:o.col,id:o.id,rev:t?r.rev:0};
    let v=o.m;if(t&&!eq(t,o.base))try{v=mergeDoc(o.col,o.id,o.base,t,o.m,o.counting)}catch(e){if(e instanceof Clash)e.op=o;throw e}
    if(!t&&o.base&&o.op==="set")throw Object.assign(new Clash([],null,o.m),{op:o});
    return{op:"set",col:o.col,id:o.id,rev:t?r.rev:0,data:v}})};
   try{docs=(await retry(body)).docs}catch(e){if(e.kind!=="clash"||n>8)throw e;e.docs.forEach(d=>remote.set(K(d.col,d.id),{rev:d.rev,data:d.data}))}}
 }catch(e){err=e}
 q.forEach(({o})=>{const n=flying.get(o.k)-1;n?flying.set(o.k,n):flying.delete(o.k);if(mine.get(o.k)===o.m)mine.delete(o.k)});
 if(docs){docs.forEach(d=>remote.set(K(d.col,d.id),{rev:d.rev,data:d.data}));pump(docs.map(d=>K(d.col,d.id)));q.forEach(x=>x.ok())}
 else{if(ops.some(o=>o.col==="settings"&&/^(stock|vial_shares)$/.test(o.id)))poison=performance.now();
  /* แอปแก้ค่าในหน่วยความจำไปก่อนแล้ว ต้องคืนเป็นค่าจริงจากเครื่องแม่ */
  const keys=ops.map(o=>o.k).filter(k=>remote.has(k));keys.forEach(k=>applied.set(k,remote.get(k)));undo=true;try{fire(ops.map(o=>o.k))}finally{undo=false}
  if(ops.some(o=>o.col==="settings")&&S.tab!=="calc")setTimeout(()=>render(),0);
  tell(err,ops);unTick();const x=new Error("ยังไม่ได้บันทึก: "+(err instanceof Clash?"มีคนแก้พร้อมกัน":err.message));q.forEach(y=>y.no(x))}
 const s=stash;stash=[];if(s.length)hear(s)}
async function retry(body){for(let n=0;;n++)try{return await api("commit",body)}catch(e){if(e.kind!=="offline"||n>=2)throw e;await new Promise(r=>setTimeout(r,700))}}
/* โค้ดเดิมบางจุดขึ้น "บันทึกแล้ว ✓" แม้บันทึกฐานข้อมูลไม่สำเร็จ */
function unTick(){[0,120,500].forEach(t=>setTimeout(()=>document.querySelectorAll("#app span,#app p").forEach(e=>{if(!e.children.length&&/แล้ว ✓/.test(e.textContent)){e.textContent="⚠ ยังไม่ได้บันทึก";e.className="e"}}),t))}
const show=v=>v==null||v===""?"(ว่าง)":typeof v==="object"?"(ค่าใหม่)":String(v);
function tell(e,ops){const what=[...new Set(ops.map(nameOf))].join(" และ ");let h;
 if(e instanceof Clash){const f=e.path[e.path.length-1],o=e.op;
  if(o.col==="patients")h=`<b>${esc(o.id)}</b>: เครื่องอื่นเพิ่งแก้${FIELD[f]?"ช่อง "+FIELD[f]+" ":"ข้อมูล"}ของผู้ป่วยรายนี้<br>ในเครื่องแม่ตอนนี้: <b>${esc(show(e.theirs))}</b><br>ที่คุณกรอก: <b>${esc(show(e.ours))}</b><br><br>ถ้าค่าของคุณถูกต้อง กดบันทึกอีกครั้ง`;
  else if(o.id==="stock")h="มีการตัดหรือแก้ยอดยารายการเดียวกันจากเครื่องอื่นระหว่างที่คุณกรอก โปรแกรมโหลดยอดล่าสุดให้แล้ว กรุณานับและกรอกใหม่";
  else if(o.id==="vial_shares")h="เครื่องอื่นเพิ่งใช้ยาจากขวดเปิดขวดเดียวกัน โปรแกรมโหลดปริมาณคงเหลือล่าสุดให้แล้ว กรุณาตรวจและบันทึกใหม่";
  else h="มีคนแก้รายการเดียวกันจากเครื่องอื่น โปรแกรมโหลดค่าล่าสุดให้แล้ว กรุณาตรวจและบันทึกใหม่"}
 else if(e.kind==="offline")h="ติดต่อเครื่องแม่ไม่ได้ กรุณาตรวจว่าคอมห้องเคมีบำบัดเปิดอยู่ และหน้าต่างโปรแกรมเครื่องแม่ไม่ถูกปิด แล้วบันทึกใหม่";
 else if(e.kind==="auth")h="หมดเวลาการเข้าสู่ระบบ กรุณาจดค่าที่กรอกไว้ แล้วเข้าสู่ระบบใหม่";
 else h=esc(e.message);
 modal("⚠ ยังไม่ได้บันทึก: "+what,h)}
function modal(t,h,btn="รับทราบ"){return new Promise(ok=>{const d=document.createElement("div");d.className="lanm noprint";d.innerHTML=`<div role="alertdialog" aria-modal="true"><h3>${esc(t)}</h3><p>${h}</p><button>${btn}</button></div>`;document.body.appendChild(d);const b=d.querySelector("button");b.focus();b.onclick=()=>{d.remove();ok()}})}

/* ---------- แถบสถานะ ---------- */
let noteT="",noteHn="";
function note(t){noteT=t;noteHn=S.hn;bar()}
function bar(){let b=$("#lanb");if(!b){b=document.createElement("div");b.id="lanb";b.className="noprint";b.setAttribute("role","status");document.body.appendChild(b)}
 const s=$("#st");if(s)s.textContent=on&&!authLost?"● ข้อมูลชุดเดียวกันทั้งฝ่าย":"⚠ ไม่ได้เชื่อมต่อเครื่องแม่";
 if(!started){b.style.display="none";return}
 let c="",h="";
 if(authLost){c="bad";h='เครื่องแม่เปิดใหม่หรือหมดเวลาการเข้าสู่ระบบ <button data-a="login">เข้าสู่ระบบใหม่</button>'}
 else if(!on){c="bad";h="ขาดการเชื่อมต่อกับเครื่องแม่ ข้อมูลบนจออาจไม่ล่าสุด และบันทึกไม่ได้ · กำลังต่อใหม่…"}
 else if(noteT){c="warn";h=esc(noteT)+' <button data-a="ok">รับทราบ</button>'}
 else if(waiting){c="info";h='มีข้อมูลใหม่จากเครื่องอื่น จะแสดงเมื่อบันทึกหรือเปลี่ยนหน้า <button data-a="load">แสดงตอนนี้ (ล้างที่กรอกค้าง)</button>'}
 b.className="noprint "+c;b.innerHTML=h;b.style.display=h?"":"none";
 b.onclick=e=>{const a=e.target.dataset.a;if(a==="ok"){noteT="";bar()}if(a==="load")render();if(a==="login")location.reload()}}
function setOn(v){if(on===v)return;on=v;bar()}

/* ---------- สายข้อมูลสด ---------- */
function connect(){if(es)es.close();const me=es=new EventSource("/api/events");beat=Date.now();
 me.onmessage=e=>{if(es!==me)return;beat=Date.now();const o=JSON.parse(e.data);if(o.bye){authLost=true;me.close();bar();return}if(o.docs)hear(o.docs,o.all);if(o.all){setOn(true);if(firstAll){firstAll();firstAll=null}}};
 me.onerror=()=>{if(es!==me)return;setOn(false);me.close();es=null;setTimeout(again,2000)}}
async function again(){if(es||authLost)return;try{const s=await api("state");if(!s.user){authLost=true;bar();return}connect()}catch(e){setTimeout(again,3000)}}
setInterval(()=>{if(es&&Date.now()-beat>20000){es.close();es=null;setOn(false);again()}},4000);

/* ---------- หน้าเข้าสู่ระบบ ---------- */
const CSS=`#lanb{position:fixed;left:50%;transform:translateX(-50%);top:10px;z-index:900;max-width:min(760px,94vw);padding:10px 16px;border-radius:12px;font:600 14px/1.5 "TH Sarabun New",Sarabun,"Leelawadee UI",Tahoma,sans-serif;box-shadow:0 6px 24px #0003}
#lanb.bad{background:#b3261e;color:#fff}#lanb.warn{background:#fff1cc;color:#5c3b00;border:1px solid #d99a00}#lanb.info{background:#ede4f3;color:#4a2659;border:1px solid #b99bc8}
#lanb button{margin-left:8px;border:1px solid currentColor;background:#fff;color:#4a2659;border-radius:8px;padding:4px 12px;font:inherit;cursor:pointer}
.lanm{position:fixed;inset:0;z-index:1000;background:#0007;display:grid;place-items:center;padding:20px}.lanm>div{background:var(--card,#fff);color:var(--tx,#222);border-radius:14px;padding:22px;width:min(460px,100%);font:15px/1.6 Sarabun,"Leelawadee UI",Tahoma,sans-serif}.lanm h3{margin:0 0 8px;font-size:18px;color:var(--bad,#b3261e)}.lanm p{margin:0 0 16px}.lanm button{padding:10px 20px;border:0;border-radius:10px;background:#633974;color:#fff;font:600 15px inherit;cursor:pointer}
#lg .lk{background:none;color:#633974;margin-top:8px;padding:6px;font-weight:400;font-size:13px;text-decoration:underline}#lg .code{font:700 20px/1.5 Consolas,monospace;letter-spacing:1px;background:#f4effc;border-radius:10px;padding:12px;margin:12px 0;user-select:all}`;
function gateLan(){return new Promise(async done=>{
 const st=document.createElement("style");st.textContent=LCSS+CSS;document.head.appendChild(st);
 const lg=document.createElement("div");lg.id="lg";document.body.appendChild(lg);const parts=()=>document.querySelectorAll("body>header,body>nav,body>main,body>div.noprint:not(#lanb)");parts().forEach(e=>e.style.visibility="hidden");
 const logo=(document.querySelector("header img")||{}).src||"";let msg="";try{msg=sessionStorage.getItem("chemorx_lockmsg")||"";sessionStorage.removeItem("chemorx_lockmsg")}catch(e){}
 const enter=async u=>{V.user=u;lg.innerHTML='<div class="lc">กำลังโหลดข้อมูลจากเครื่องแม่…</div>';const w=new Promise(r=>firstAll=r);connect();await w;lg.remove();parts().forEach(e=>e.style.visibility="");done()};
 const F=(id,t,x="")=>`<label for="${id}">${t}</label><input id="${id}" required ${x}>`,PW='type="password" minlength="8" autocomplete="new-password"';
 function form(sub,body,btn,go,foot=""){lg.innerHTML=`<form class="lc"><img src="${logo}" alt=""><h1>ARH Chemo Dose</h1><div class="sub">${sub}</div>${body}<button>${btn}</button><div class="er" id="lge" role="alert">${esc(msg)}</div>${foot}</form>`;msg="";
  const f=lg.querySelector("form"),b=f.querySelector("button");f.querySelector("input").focus();f.onsubmit=async e=>{e.preventDefault();$("#lge").textContent="";b.disabled=true;try{await go()}catch(x){const E=$("#lge");if(E)E.textContent=x.message;b.disabled=false}}}
 const same=()=>{if($("#lgp").value!==$("#lgp2").value)throw new Error("รหัสผ่านทั้งสองช่องไม่ตรงกัน")},v=i=>$("#"+i).value.trim();
 function setup(){form("ตั้งค่าเครื่องแม่ครั้งแรก",'<div class="info">สร้างบัญชี<b>แอดมินคนเดียว</b>ของระบบ คนอื่นจะเข้าได้เมื่อแอดมินออกบัญชีให้เท่านั้น</div>'+F("lgn","ชื่อ-สกุล (แสดงในใบสั่งผลิต)")+F("lgu","ชื่อผู้ใช้ (a-z 0-9)",'autocomplete="username"')+F("lgp","รหัสผ่าน (อย่างน้อย 8 ตัว)",PW)+F("lgp2","ยืนยันรหัสผ่าน",PW),"สร้างบัญชีแอดมิน",async()=>{same();
   const r=await api("setup",{u:v("lgu").toLowerCase(),name:v("lgn"),pw:$("#lgp").value});
   lg.innerHTML=`<div class="lc"><h1>รหัสกู้คืน</h1><div class="info">ใช้เมื่อแอดมินลืมรหัสผ่าน <b>แสดงครั้งเดียว</b> จดลงกระดาษแล้วเก็บในที่ล็อกได้ ถ้าลืมรหัสผ่านและไม่มีรหัสนี้ จะเปิดข้อมูลไม่ได้อีก</div><div class="code">${esc(r.code)}</div><button>จดแล้ว เข้าสู่โปรแกรม</button></div>`;lg.querySelector("button").onclick=()=>enter(r.user)})}
 function login(pc){form("โรงพยาบาลอรัญประเทศ • งานเตรียมยาเคมีบำบัด",F("lgu","ชื่อผู้ใช้",'autocomplete="username"')+F("lgp","รหัสผ่าน",'type="password" autocomplete="current-password"'),"เข้าสู่ระบบ",async()=>{const pw=$("#lgp").value,r=await api("login",{u:v("lgu"),pw});r.user.must?must(r.user,pw):enter(r.user)},
   '<div class="nt">ขอบัญชีผู้ใช้ได้จากแอดมินของฝ่าย</div>'+(pc?'<button type="button" class="lk" id="lgr">แอดมินลืมรหัสผ่าน (ใช้รหัสกู้คืน)</button>':""));if(pc)$("#lgr").onclick=rec}
 function must(u,old){form("ตั้งรหัสผ่านของคุณเอง",'<div class="info">รหัสที่แอดมินให้ใช้ได้ครั้งเดียว ตั้งรหัสใหม่ที่มีคุณคนเดียวรู้</div>'+(old?"":F("lgo","รหัสผ่านที่แอดมินให้",'type="password"'))+F("lgp","รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)",PW)+F("lgp2","ยืนยันรหัสผ่านใหม่",PW),"บันทึกและเข้าสู่ระบบ",async()=>{same();await api("password",{old:old||$("#lgo").value,pw:$("#lgp").value});enter({...u,must:false})})}
 function rec(){form("กู้คืนรหัสผ่านแอดมิน",F("lgc","รหัสกู้คืน",'autocomplete="off"')+F("lgp","รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)",PW)+F("lgp2","ยืนยันรหัสผ่านใหม่",PW),"ตั้งรหัสใหม่",async()=>{same();enter((await api("recover",{code:v("lgc"),pw:$("#lgp").value})).user)})}
 for(;;)try{const s=await api("state");if(s.user)s.user.must?must(s.user):enter(s.user);else if(!s.setup)login(s.serverPC);else if(s.serverPC)setup();else lg.innerHTML='<div class="lc"><h1>ยังไม่ได้ตั้งค่า</h1><p>ให้แอดมินสร้างบัญชีแรกที่หน้าจอของเครื่องแม่ก่อน แล้วเปิดหน้านี้ใหม่</p></div>';break}
 catch(e){lg.innerHTML='<div class="lc"><h1>ติดต่อเครื่องแม่ไม่ได้</h1><p>ตรวจว่าคอมห้องเคมีบำบัดเปิดอยู่ · กำลังลองใหม่…</p></div>';await new Promise(r=>setTimeout(r,3000))}})}
function idle(){let t,last=0;const r=()=>{clearTimeout(t);t=setTimeout(()=>lockNow("ล็อกอัตโนมัติ: ไม่มีการใช้งาน "+V.IDLE+" นาที"),V.IDLE*60000);if(Date.now()-last>60000&&!authLost){last=Date.now();api("ping",{}).catch(()=>{})}};
 ["click","keydown","mousemove","touchstart","scroll"].forEach(e=>addEventListener(e,r,{passive:true}));r()}

/* ---------- แท็บฐานข้อมูล: บัญชีผู้ใช้ สำรองข้อมูล ประวัติ ---------- */
const when=t=>{const d=new Date(t),p=n=>String(n).padStart(2,"0");return`${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()+543} ${p(d.getHours())}:${p(d.getMinutes())}`},ACT={create:"เพิ่ม",set:"บันทึก",del:"ลบ"};
const panel=()=>`<div class="card"><h2>รหัสผ่านของฉัน</h2><p class="m">เข้าสู่ระบบในชื่อ <b>${esc(V.user.name)}</b> (${esc(V.user.u)})</p><div class="g"><div><label for="cpo">รหัสผ่านเดิม</label><input id="cpo" type="password" autocomplete="current-password"></div><div><label for="cpn">รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)</label><input id="cpn" type="password" autocomplete="new-password"></div><div><label for="cpn2">ยืนยันรหัสผ่านใหม่</label><input id="cpn2" type="password" autocomplete="new-password"></div></div><div class="r"><button class="b" id="cpg">เปลี่ยนรหัสผ่าน</button><span class="m" id="cpm"></span></div></div>${V.user.role==="admin"?'<div id="lana"></div>':""}`;
function bind(){const say=(id,t,ok)=>{const e=$(id);if(e)e.innerHTML=`<span class="${ok?"o":"e"}">${esc(t)}</span>`};
 $("#cpg").onclick=async()=>{const n=$("#cpn").value;if(n!==$("#cpn2").value)return say("#cpm","รหัสใหม่ไม่ตรงกัน");try{await api("password",{old:$("#cpo").value,pw:n});["cpo","cpn","cpn2"].forEach(i=>$("#"+i).value="");say("#cpm","เปลี่ยนรหัสผ่านแล้ว",1)}catch(e){say("#cpm",e.message)}};
 if($("#lana"))admin()}
async function admin(){let A;try{A=await api("admin")}catch(e){return}const el=$("#lana");if(!el)return;
 const say=(t,ok)=>{const e=$("#num");if(e)e.innerHTML=`<span class="${ok?"o":"e"}">${esc(t)}</span>`},act=async(o,t)=>{try{await api("users",o);await admin();say(t,1);return true}catch(e){say(e.message)}};
 el.innerHTML=`<div class="card"><h2>บัญชีผู้ใช้ทั้งฝ่าย</h2><p class="m">ใช้บัญชีเดียวกันได้ทุกเครื่อง · ลบหรือตั้งรหัสใหม่แล้ว เครื่องที่เปิดค้างอยู่จะหลุดทันที</p><div class="tw"><table><thead><tr><th>ชื่อ</th><th>ชื่อผู้ใช้</th><th>สิทธิ์</th><th>สถานะ</th><th></th></tr></thead><tbody>${A.users.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.u)}</td><td>${x.role==="admin"?"แอดมิน":"ผู้ใช้"}</td><td>${x.online?'<span class="o">กำลังใช้งาน</span>':x.must?'<span class="w">ยังไม่ได้ตั้งรหัสเอง</span>':"-"}</td><td>${x.role==="admin"?"":`<button class="b s" data-lr="${esc(x.u)}">ตั้งรหัสใหม่</button> <button class="b s" data-ld="${esc(x.u)}" style="color:var(--bad)">ลบ</button>`}</td></tr>`).join("")}</tbody></table></div>
<h2 style="margin-top:14px" id="nuh">ออกบัญชีใหม่</h2><div class="g"><div><label for="nun">ชื่อ-สกุล</label><input id="nun"></div><div><label for="nuu">ชื่อผู้ใช้ (a-z 0-9)</label><input id="nuu" autocomplete="off"></div><div><label for="nup">รหัสผ่านครั้งแรก (อย่างน้อย 8 ตัว)</label><input id="nup" type="text" autocomplete="off"></div></div><div class="r"><button class="b" id="nug">ออกบัญชี</button><button class="b s" id="nux" style="display:none">ยกเลิก</button><span class="m" id="num">ผู้ใช้จะต้องตั้งรหัสของตัวเองเมื่อเข้าครั้งแรก</span></div></div>
<div class="card"><h2>เครื่องแม่และการสำรองข้อมูล</h2><p>ที่อยู่สำหรับเครื่องอื่น: ${A.urls.map(u=>`<b>${esc(u)}</b>`).join(" หรือ ")}</p><p>สำรองอัตโนมัติล่าสุด: <b>${A.backup>0?when(A.backup):"ยังไม่มี (จะทำเมื่อเปิดเครื่องแม่ครั้งถัดไป และทุก 2 ชั่วโมง)"}</b></p><div class="r"><a class="b" href="/api/backup" download style="text-decoration:none">ดาวน์โหลดไฟล์สำรอง</a></div><p class="m">ไฟล์สำรองเข้ารหัสไว้ เปิดได้ด้วยรหัสผ่านเดิมเท่านั้น · ไฟล์อัตโนมัติอยู่ในเครื่องแม่เครื่องเดียว ควรดาวน์โหลดเก็บใน USB ของฝ่ายสัปดาห์ละครั้ง เผื่อดิสก์เสีย</p></div>
<div class="card"><h2>ประวัติการใช้งานล่าสุด</h2><div class="tw" style="max-height:320px;overflow:auto"><table><thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>รายการ</th></tr></thead><tbody>${A.log.map(x=>`<tr><td>${when(x.at)}</td><td>${esc(x.name)}</td><td>${esc((ACT[x.act]?ACT[x.act]+" "+nameOf(x)+(x.col==="patients"?" "+x.id:""):x.act+(x.id?" "+x.id:"")))}</td></tr>`).join("")}</tbody></table></div></div>`;
 let reset=null;const mode=u=>{reset=u;$("#nuh").textContent=u?"ตั้งรหัสใหม่ให้ "+u:"ออกบัญชีใหม่";$("#nug").textContent=u?"บันทึกรหัสใหม่":"ออกบัญชี";$("#nux").style.display=u?"":"none";["nun","nuu"].forEach(i=>$("#"+i).closest("div").style.display=u?"none":"");$("#nup").value="";if(u)$("#nup").focus()};
 $("#nux").onclick=()=>mode(null);$("#nug").onclick=()=>{const p=$("#nup").value;return reset?act({act:"reset",u:reset,pw:p},"ตั้งรหัสใหม่ให้ "+reset+" แล้ว"):act({act:"add",u:$("#nuu").value,name:$("#nun").value,pw:p},"ออกบัญชีให้ "+$("#nun").value+" แล้ว")};
 el.onclick=e=>{const r=e.target.dataset.lr,d=e.target.dataset.ld;if(r)mode(r);if(d){if(e.target.textContent!=="ยืนยันลบ"){e.target.textContent="ยืนยันลบ";return}act({act:"del",u:d},"ลบ "+d+" แล้ว")}}}

/* ---------- ค่ากลางที่แก้ได้เฉพาะแอดมิน (เครื่องแม่บังคับอีกชั้น) ---------- */
const LOCK='#sa,[id^="al_"],#dsv,[data-dv],#cdg,#cdn,#cdm,#cdv,#cdx,#pnb,#pnd,#pns,#vsCfgSave,#vsCfgReset,[data-vb],#c14g,[data-lg],#lgf,#logo14 button,#logo14 input',WHY="ใช้ร่วมกันทั้งฝ่าย เฉพาะแอดมินแก้ได้";
function lock(){if(!V.user||V.user.role==="admin")return;const own=$("#c14n"); /* แอปรุ่นใหม่: ตัวเลือกสูตรมีผลเฉพาะผู้ป่วยบนจอ ผู้ใช้จึงเลือกได้ */
 document.querySelectorAll(LOCK+(own?"":",[data-c14]")).forEach(e=>{if(/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&!e.disabled){e.disabled=true;e.title=WHY}});
 ["#sa","#dsv","#vsCfgSave","#c14b","#logo14"].forEach(q=>{const e=$(q);if(!e||own&&q==="#c14b")return;const c=q[1]==="c"||q==="#logo14"?e:e.parentElement;if(!c.querySelector(".lank")){const n=document.createElement("p");n.className="m lank";n.textContent="🔒 "+WHY;c.appendChild(n)}})}
/* ---------- ต่อเข้ากับแอปเดิม ---------- */
const col=c=>({doc:i=>({set:d=>write("set",c,i,d),update:d=>write("set",c,i,{...(applied.get(K(c,i))||{}).data,...d}),delete:()=>write("del",c,i),get:async()=>snapDoc(c,i),onSnapshot(cb){subs.push({c,id:i,cb});queueMicrotask(()=>fire([K(c,i)]))}}),
 add:async d=>{const id=rid();await write("create",c,id,d);return{id}},onSnapshot(cb){subs.push({c,cb});queueMicrotask(()=>{fire([c+"/"]);if(want){want=false;render()}})},
 where:(f,_,v)=>({get:async()=>({docs:[...remote].filter(([k,x])=>x.data&&k.startsWith(c+"/")&&x.data[f]===v).map(([k,x])=>({id:k.slice(c.length+1),data:()=>J(x.data)}))})})});
const assets={async upload(f){return api("blob",undefined,{method:"POST",headers:{"Content-Type":f.type},body:f,signal:AbortSignal.timeout(120000)})},delete:id=>api("blob/"+id,undefined,{method:"DELETE",headers:{},body:undefined})};
function install(){
 window.LAN_DB={collection:col};window.claude={use:async n=>n==="assets"?assets:null};
 /* ไม่เก็บอะไรลงเบราว์เซอร์ของเครื่องลูก */
 const mem=new Map([[LK,"{}"]]);Object.assign(LS,{getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>{mem.set(k,String(v))},removeItem:k=>{mem.delete(k)},flush:async()=>{}});
 const old=[...document.querySelectorAll("body>div.noprint")].find(e=>/\(Offline\)/.test(e.textContent));
 if(old)old.innerHTML="<b>เวอร์ชันทดลอง (ใช้ร่วมกันทั้งฝ่าย)</b> · ข้อมูลเก็บที่เครื่องแม่ในห้องเคมีบำบัด ทุกเครื่องเห็นชุดเดียวกัน ไม่ส่งออกอินเทอร์เน็ต · ผลคำนวณต้องให้เภสัชกร/แพทย์ตรวจสอบก่อนใช้ทุกครั้ง · ห้ามใช้ข้อมูลผู้ป่วยจริงโดยไม่ได้รับอนุญาตจากหน่วยงาน";
 gate=gateLan;vUsers=panel;bUsers=bind;
 lockNow=async m=>{try{sessionStorage.setItem("chemorx_lockmsg",m||"")}catch(e){}if(es)es.close();await api("logout",{}).catch(()=>{});location.reload()};
 const _r=render;render=function(){if(inSnap){want=true;return}want=false;if(started)take(behind());waiting=false;dirty=false;if(S.tab!=="calc"||S.hn!==noteHn)noteT="";_r.apply(this,arguments);bar()};
 const _b=bConn;bConn=function(){_b.apply(this,arguments);const c=$("#bk")&&$("#bk").closest(".card");if(c)c.remove()};
 ["input","change","click"].forEach(t=>document.addEventListener(t,e=>{if(e.target.closest&&e.target.closest("#app")&&(t!=="click"||!VIEW.includes(S.tab)))dirty=true},true));
 /* บันทึก DTP จากการ override Vial Sharing เดิมเก็บเฉพาะในเครื่อง */
 lsPc=()=>S.pcr.filter(x=>x.id&&!applied.has(K("pcare",x.id))).forEach(x=>{const{id,...d}=x;write("create","pcare",id,d).catch(()=>{})});
 /* เดิมเมื่อแอดมินคืนค่ายาเป็นค่าเริ่มต้น เครื่องอื่นที่เปิดค้างจะยังใช้ความเข้มข้นเก่า */
 const _d=applyDrugOv;applyDrugOv=function(o){DRUG0.forEach((d,i)=>{DRUGS[i]=d.slice()});_d(o)};
 new MutationObserver(lock).observe(document.querySelector("#app"),{childList:true,subtree:true});
 const _i=init;init=async function(){DEF=J({alerts:S.al,stock:{st:S.st,mn:S.mn},drugs:{ov:{}},protocols:{p:{}},drugadd:{list:[]},holidays:{h:{}},vs_bud:{o:{}},vial_shares:{vials:[]},calc14:S.c14||{},logo:{src:""}});
  remote.forEach((v,k)=>applied.set(k,v));started=true;await _i.apply(this,arguments);chip();idle();bar()}}
return{install,merge,mergeDoc,Clash}})();
if(typeof document!=="undefined")LAN.install();
