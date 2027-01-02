// รหัสของไฟล์ใน lazy/ และรหัส cache ของแอป · รันทุกครั้งหลังแก้ index.html หรือ lazy/*.js
//   node tools/lazy.mjs            อัปเดต index.html และ sw.js
//   node tools/lazy.mjs --check    ตรวจอย่างเดียว ไม่ตรง = จบด้วยรหัส 1
//   node tools/lazy.mjs --single ไฟล์ปลายทาง    รวมเป็น HTML ไฟล์เดียว (artifact หรือชุดติดตั้งที่ไม่มีโฟลเดอร์ lazy)
import { readFileSync as rd, writeFileSync as wr, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("../", import.meta.url)), opt = process.argv[2];
const die = (m) => { console.error(m); process.exit(1); };
const names = readdirSync(R + "lazy").filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3)).sort(), js = {}, id = {};
for (const n of names) {
  js[n] = rd(`${R}lazy/${n}.js`, "utf8");
  if (/<\/script/i.test(js[n])) die(`lazy/${n}.js มี </script`);
  if (!js[n].includes(`lzDone("${n}")`)) die(`lazy/${n}.js ไม่มี lzDone("${n}")`);
  id[n] = "sha384-" + createHash("sha384").update(js[n]).digest("base64");
}
const h0 = rd(R + "index.html", "utf8"), s0 = rd(R + "sw.js", "utf8"), LZ = /const LZ41 = \{.*\};/, CA = /chemorx-[0-9a-f]{10}/, SH = /\/\*LAZY\*\/.*\];/;
if (!LZ.test(h0) || !CA.test(s0) || !SH.test(s0)) die("ไม่พบ LZ41 ใน index.html หรือ CACHE, /*LAZY*/ ใน sw.js");
const h = h0.replace(LZ, () => `const LZ41 = ${JSON.stringify(id)};`);
const ver = (n) => id[n].slice(7, 17).replace(/[^\w]/g, "_"); // ต้องตรงกับ lz41() ใน index.html
const s = s0.replace(SH, () => `/*LAZY*/${names.map((n) => `'./lazy/${n}.js?v=${ver(n)}'`).join(",")}];`).replace(CA, "chemorx-" + createHash("sha256").update(h).digest("hex").slice(0, 10));
if (opt === "--check") {
  if (h !== h0 || s !== s0) die("รหัสไม่ตรง รัน node tools/lazy.mjs ก่อน commit");
  console.log("รหัสตรง");
} else if (opt === "--single") {
  const out = process.argv[3] || die("ระบุไฟล์ปลายทาง"), a = "gate().then(init);\n</script>";
  if (h.split(a).length !== 2) die("ไม่พบท้ายสคริปต์หลัก");
  wr(out, h.replace(a, () => a + names.map((n) => `<script>${js[n]}</script>`).join("")));
  console.log(out);
} else {
  if (h !== h0) wr(R + "index.html", h);
  if (s !== s0) wr(R + "sw.js", s);
  console.log(h !== h0 || s !== s0 ? "อัปเดตแล้ว" : "ตรงอยู่แล้ว");
}
