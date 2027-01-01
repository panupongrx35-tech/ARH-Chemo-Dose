// สร้าง holidays-th.json จากปฏิทินสาธารณะ "วันหยุดในไทย" ของ Google (ไม่มีข้อมูลผู้ป่วย ไม่ใช้รหัสผ่าน)
// ใช้: node tools/holidays-th.mjs [ไฟล์ผลลัพธ์] [ไฟล์ .ics สำหรับทดสอบ]
// ดึงไม่ได้หรือข้อมูลผิดปกติ = จบด้วยข้อผิดพลาดและไม่แตะไฟล์เดิม
import { readFileSync, writeFileSync } from "node:fs";
const URL_ICS = "https://calendar.google.com/calendar/ical/th.th%23holiday%40group.v.calendar.google.com/public/basic.ics";
const out = process.argv[2] || "holidays-th.json";

/* ชื่อทางการยาวเกินช่องปฏิทิน ใช้ชื่อสั้นชุดเดียวกับในแอป */
const SHORT = [
  [/สุทิดา/, "วันเฉลิมพระชนมพรรษาพระราชินี"],
  [/วชิราลงกรณ/, "วันเฉลิมพระชนมพรรษา ร.10"],
  [/วันแม่แห่งชาติ|สิริกิติ์/, "วันแม่แห่งชาติ"],
  [/วันพ่อแห่งชาติ/, "วันพ่อแห่งชาติ"],
  [/สวรรคต|นวมินทร/, "วันนวมินทรมหาราช"],
];
function name(s) {
  s = s.replace(/[\u200b-\u200d\ufeff]/g, "").replace(/ขื้น/g, "ขึ้น").trim();
  const x = SHORT.find(([r]) => r.test(s)),
    sub = /ชดเชย/.test(s);
  if (x) return (sub ? "ชดเชย" : "") + x[1];
  return s.replace(/^วันหยุดชดเชย/, "ชดเชย");
}
export function parse(ics) {
  const d = {}, o = {},
    un = (s) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
  for (const b of ics.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const g = (k) => (new RegExp(`^${k}(?:;[^:\\r\\n]*)?:(.*)$`, "m").exec(b) || [])[1]?.trim() || "",
      a = /^(\d{4})(\d\d)(\d\d)/.exec(g("DTSTART"));
    if (!a || /CANCELLED/.test(g("STATUS"))) continue;
    const k = a.slice(1).join("-"),
      t = /^วันหยุด|^public holiday/i.test(un(g("DESCRIPTION"))) ? d : o,
      n = name(un(g("SUMMARY")));
    if (n && !(t[k] || "").split(" / ").includes(n)) t[k] = t[k] ? `${t[k]} / ${n}` : n;
  }
  for (const k of Object.keys(d)) delete o[k];
  const sort = (x) => Object.fromEntries(Object.entries(x).sort());
  return { d: sort(d), o: sort(o) };
}
async function load() {
  if (process.argv[3]) return readFileSync(process.argv[3], "utf8");
  const r = await fetch(URL_ICS, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`ปฏิทินตอบกลับ ${r.status}`);
  return r.text();
}
const { d, o } = parse(await load()),
  y = new Date().getUTCFullYear(),
  n = Object.keys(d).filter((k) => k.startsWith(String(y))).length;
if (n < 12 || n > 40) throw new Error(`ปี ${y} พบวันหยุด ${n} วัน ผิดปกติ ไม่เขียนทับไฟล์เดิม`);
if (!d[`${y}-04-13`] || !d[`${y}-12-10`]) throw new Error("ไม่พบวันสงกรานต์หรือวันรัฐธรรมนูญ ไม่เขียนทับไฟล์เดิม");
writeFileSync(out, JSON.stringify({ src: "Google Calendar: วันหยุดในไทย", at: new Date().toISOString().slice(0, 10), d, o }, null, 1) + "\n");
console.log(`เขียน ${out}: วันหยุด ${Object.keys(d).length} วัน (ปี ${y} ${n} วัน) วันสำคัญ ${Object.keys(o).length} วัน`);
