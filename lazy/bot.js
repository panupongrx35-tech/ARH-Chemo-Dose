/* ===== v38 (2027-01-01): น้องพร้อม ผู้ช่วยค้นข้อมูลในแอป =====
   ตอบจากข้อมูลที่โหลดอยู่ในแอปด้วยกฎที่เขียนไว้ ไม่ใช้ AI และไม่ส่งข้อความหรือข้อมูลผู้ป่วยออกนอกแอป · อ่านอย่างเดียว ไม่แก้ข้อมูล
   ใช้ได้หลังเข้าสู่ระบบ · บทสนทนาอยู่ในหน่วยความจำของหน้านี้ ล้างเมื่อล็อกหน้าจอหรือออกจากระบบ
   ขนาดยาใน protocol แสดงตาม PROT ตรง ๆ ไม่คำนวณและไม่แนะนำขนาด · หาไม่พบหรือไม่เข้าใจให้บอก ห้ามเดา */
const BT38 = { L: [], n: 0, seen: "" };
const th38 = (s) => s.replace(/[๐-๙]/g, (c) => "๐๑๒๓๔๕๖๗๘๙".indexOf(c)).replace(/ํา/g, "ำ");
const B38 = (t, a) => `<button type="button" class="b s noprint" ${a}>${t}</button>`;
const ask38b = (q, t) => B38(t || esc(q), `data-q38="${esc(q)}"`);
const ty38 = (v) => v.ty || (PROT[v.pc] || {}).g || "";
const ov38 = () => (CL.on && !SY34.pt ? '<p class="w">ข้อมูลยังซิงก์กับคลาวด์ไม่ครบ คำตอบอาจขาดบางราย</p>' : "");

/* ---------- วันที่ในคำถาม → ช่วงวัน · { f, t, l: คำอธิบาย, m: เดือน, rest: ข้อความที่เหลือ } · bad = วันที่ผิด ---------- */
const MR38 = MTH.map((a, i) => `${MTHF[i]}|${a.replace(/\./g, "\\.?")}`).join("|"),
  mi38 = (s) => MTHF.findIndex((f, i) => f === s || MTH[i].replace(/\./g, "") === s.replace(/\./g, ""));
const yr38 = (y) => (y ? (+y < 100 ? +y + 1957 : +y > 2400 ? +y - 543 : +y) : 0); /* 2 หลัก = ย่อจาก พ.ศ. 25xx */
const mon38 = (y, m) => { const a = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return { f: a + "-01", t: `${a}-${n}`, m: a, l: `เดือน${MTHF[+a.slice(5) - 1]} ${+a.slice(0, 4) + 543}` }; };
function date38(s, past) {
  const t = todayIso(), Y = +t.slice(0, 4), M = +t.slice(5, 7) - 1, w = (wdOf(t) + 6) % 7, mon = addD(t, -w);
  const day = (d, l) => ({ f: d, t: d, l: `${l ? l + " " : ""}${fmtFull(d)}` });
  const dmy = (d, m, y) => {
    let yy = yr38(y) || Y, iso = (k) => `${k}-${pad2(m + 1)}-${pad2(+d)}`;
    const ok = (k) => m >= 0 && m < 12 && +d > 0 && +d <= new Date(Date.UTC(k, m + 1, 0)).getUTCDate() && k > 1990 && k < 2200;
    if (!y && ok(yy)) { const n = dDiff(iso(yy), t); if (!past && n < -60) yy++; else if (past && n > 0) yy--; }
    return ok(yy) ? day(iso(yy)) : { bad: 1 };
  };
  const R = [
    [/มะรืน(?:นี้)?/, () => day(addD(t, 2), "มะรืนนี้")],
    [/พรุ[่้]งนี้/, () => day(addD(t, 1), "พรุ่งนี้")],
    [/วันนี้/, () => day(t, "วันนี้")],
    [/เมื่อวาน(?:นี้)?/, () => day(addD(t, -1), "เมื่อวาน")],
    [/วัน(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(นี้|หน้า)?/, (m) => { const k = WDF.findIndex((x) => x.startsWith(m[1].slice(0, 5))); return m[2] === "หน้า" ? day(addD(mon, 7 + ((k + 6) % 7))) : day(addD(t, (k - wdOf(t) + 7) % 7)); }],
    [/(?:สัปดาห์|อาทิตย์)(นี้|หน้า|ก่อน|ที่แล้ว)/, (m) => { const k = m[1] === "นี้" ? 0 : m[1] === "หน้า" ? 7 : -7, a = addD(mon, k); return { f: a, t: addD(a, 6), l: `${m[0]} ${fmtBE(a)} ถึง ${fmtBE(addD(a, 6))}` }; }],
    [/เดือน(นี้|หน้า|ก่อน|ที่แล้ว)/, (m) => mon38(Y, M + (m[1] === "นี้" ? 0 : m[1] === "หน้า" ? 1 : -1))],
    [/(?:ใน|อีก|ภายใน)?\s*(\d+)\s*วัน(?:ข้างหน้า|ล่วงหน้า)?/, (m) => (+m[1] > 0 && +m[1] <= 365 ? { f: t, t: addD(t, +m[1]), l: `ใน ${+m[1]} วัน ถึง ${fmtBE(addD(t, +m[1]))}` } : { bad: 1 })],
    [/(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d{4}|\d{2}))?(?!\d)/, (m) => dmy(m[1], +m[2] - 1, m[3])],
    [new RegExp(`(?:วันที่\\s*)?(\\d{1,2})\\s*(${MR38})\\s*(\\d{4}|\\d{2})?(?!\\d)`), (m) => dmy(m[1], mi38(m[2]), m[3])],
    [new RegExp(`(?:เดือน\\s*)?(${MR38})\\s*(\\d{4}|\\d{2})?(?!\\d)`), (m) => { const k = mi38(m[1]), y = yr38(m[2]) || (past ? (k > M ? Y - 1 : Y) : k < M ? Y + 1 : Y); return y > 1990 && y < 2200 ? mon38(y, k) : { bad: 1 }; }],
  ];
  for (const [re, f] of R) { const m = re.exec(s); if (m) return { ...f(m), rest: (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim() }; }
  return null;
}

/* ---------- ตัดคำสั่งหัวท้าย เหลือคำที่ใช้ค้น ---------- */
const CUT38 = "สรุปงานประจำเดือน|สรุปงาน|ประจำเดือน|รายงาน|สรุป|ยอดรวม|ยอด|ค้นหา|ค้น|หา|ขอดู|ขอ|ดู|เปิด|แสดง|ช่วย|พิมพ์|เตือน|รายชื่อ|ข้อมูล|ประวัติ|ผู้ป่วย|คนไข้|คนป่วย|ชื่อ|hn|ของ|วันนัด|นัดหมาย|นัด|คิว|เลยนัด|ขาดนัด|ผิดนัด|มารับยา|รับยา|ถัดไป|ครั้งหน้า|เมื่อไหร่|เมื่อไร|วันไหน|มีใครบ้าง|ใครบ้าง|ใครมา|ใคร|มีกี่ราย|กี่ราย|กี่คน|มีไหม|ไหม|บ้าง|มี|ทั้งหมด|protocol|โปรโตคอล|สูตรยา|สูตร|ขนาดยา|ขนาด|ยา|ที่ใช้|ใช้|ได้|ที่|สถานะ|เอกสาร|แบบฟอร์มกำกับยา|แบบฟอร์ม|กำกับ|r2|ต้องทำ|ครับ|ค่ะ|คะ|หน่อย|นะ|งาน|เดือน|วัน|คือ|อะไร|เท่าไหร่|เท่าไร".split("|").sort((a, b) => b.length - a.length),
  SUF38 = CUT38.filter((w) => w.length > 2 || /^(คะ|นะ)$/.test(w)),
  eng38 = (w) => /^[a-z0-9]+$/.test(w);
function cut38(s) {
  for (let go = 1; go; ) {
    go = 0;
    s = s.replace(/^[\s:?,."“”]+|[\s:?,."“”]+$/g, "");
    /* คำอังกฤษ เช่น hn ต้องเป็นทั้งคำ ไม่ตัดกลางชื่อ */
    const a = CUT38.find((w) => s.startsWith(w) && (!eng38(w) || !/^[a-z]/.test(s.slice(w.length)))), b = !a && SUF38.find((w) => s.endsWith(w) && (!eng38(w) || !/[a-z0-9]$/.test(s.slice(0, -w.length))));
    if (a) (s = s.slice(a.length)), (go = 1);
    else if (b) (s = s.slice(0, -b.length)), (go = 1);
  }
  return s;
}

/* ---------- ค้นผู้ป่วยและ protocol ---------- */
const dn38 = (r) => (DRUGS[r.d] ? DRUGS[r.d][0] : "ไม่พบชื่อยา");
/* ชื่อตรงกันทั้งชื่อก่อน แล้วจึงชื่อที่มีคำนั้น และสูตรที่มียานั้น */
function prot38(s) {
  const k = nk23(s), P = Object.keys(PROT).filter((n) => PROT[n].rows && PROT[n].rows.length); /* ข้ามแบบฟอร์มว่าง */
  if (k.length < 2) return { x: "", N: [], D: [] };
  const x = P.find((n) => n.toLowerCase() === s) || P.find((n) => nk23(n) === k) || "",
    N = k.length < 3 ? [] : P.filter((n) => n !== x && nk23(n).includes(k)),
    D = k.length < 3 ? [] : P.filter((n) => n !== x && !N.includes(n) && PROT[n].rows.some((r) => nk23(dn38(r)).includes(k)));
  return { x, N, D };
}
const un38 = (di) => (DRUGS[di] && /IU/.test(DRUGS[di][3] || "") ? "units" : "mg");
function dose38(r) {
  const u = un38(r.d), has = r.v !== "" && r.v != null;
  if (!has) return `<span class="w">${esc(r.h || "แบบฟอร์มไม่ระบุ ต้องดูคำสั่งแพทย์")}</span>`;
  return `<b>${r.m === "auc" ? `AUC ${esc(r.v)}` : `${esc(r.v)} ${u}${r.m === "bsa" ? "/m²" : r.m === "kg" ? "/kg" : ""}`}</b>${r.h ? `<br><small>${esc(r.h)}</small>` : ""}`;
}
function vProt38(n) {
  const P = PROT[n];
  return {
    t: `Protocol ${n}`,
    h: `<h3>${esc(n)} ${gTag(P.g)}</h3><p>${P.c ? `รอบละ <b>${esc(P.c)} วัน</b>${P.cs ? ' <span class="w">แบบฟอร์มไม่ระบุ ใช้ค่าทั่วไป ต้องยืนยัน</span>' : ""}` : '<span class="w">ไม่ระบุจำนวนวันต่อรอบ</span>'}</p>
<div class="tw"><table><thead><tr><th>ยา</th><th>ขนาด</th><th>วันที่ให้</th><th>สารน้ำและวิธีให้</th></tr></thead><tbody>${P.rows.map((r) => `<tr><td><b>${esc(dn38(r))}</b>${r.on === false ? '<br><small class="w">ทางเลือก ต้องเลือกตามคำสั่ง</small>' : ""}</td><td>${dose38(r)}</td><td>${esc(r.dy || "-")}</td><td>${esc([r.dl, r.rt].filter(Boolean).join(" · ") || "-")}</td></tr>`).join("")}</tbody></table></div>
${P.pre ? `<p><b>Premedication</b> ${esc(P.pre)}</p>` : ""}${P.home ? `<p><b>Home medication</b> ${esc(P.home)}</p>` : ""}${P.nt ? `<p><b>หมายเหตุ</b> ${esc(P.nt)}</p>` : ""}
<p class="m">${P.cu ? "protocol ที่เพิ่มเองในแอป" : `ที่มา ${esc(P.src || "-")}`} · แสดงตามที่บันทึกในแอป ยังไม่ได้คิดตาม BSA ไต หรือตับของผู้ป่วย เภสัชกรต้องตรวจซ้ำก่อนใช้</p>`,
  };
}
const pl38 = (L) => `<div class="bt38">${L.slice(0, 20).map((n) => ask38b("protocol " + n, esc(n))).join("")}</div>${L.length > 20 ? `<p class="m">แสดง 20 จาก ${L.length} สูตร พิมพ์ชื่อให้เจาะจงขึ้น</p>` : ""}`;
function aProt38(s) {
  const { x, N, D } = prot38(s);
  if (x) { const o = vProt38(x), M = [...N, ...D]; return M.length ? { ...o, x: `<p class="m">สูตรอื่นที่เกี่ยวข้อง</p>${pl38(M)}` } : o; }
  const A = [...N, ...D];
  if (!A.length) return null;
  return A.length === 1 ? vProt38(A[0]) : { h: `<p>พบ ${A.length} สูตรที่ตรงกับ “${esc(s)}” เลือกสูตรที่ต้องการ</p>${N.length ? pl38(N) : ""}${D.length ? `${N.length ? '<p class="m">สูตรที่มียานี้</p>' : ""}${pl38(D)}` : ""}` };
}

/* ---------- ผู้ป่วย 1 ราย ---------- */
const ord38 = (o) => `${esc(DRUGS[o.di] ? DRUGS[o.di][0] : o.n || "ยา")} ${o.dose != null && o.dose !== "" ? `<b>${esc(o.dose)} ${un38(o.di)}</b>` : esc(o.txt || "ไม่มีขนาดยา")}${+o.nd > 1 ? ` × ${+o.nd} วัน` : ""}`;
function vPt38(p) {
  const V = S.vis.filter((v) => v.hn === p.hn && v.st !== VOID20).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0))), v = V[0], k = st36(p), D = dueList().filter((a) => a.p.hn === p.hn),
    L = poL36(p), R = nfList().filter((r) => r.p.hn === p.hn && r.s.todo), n = (Array.isArray(p.naf) ? p.naf : []).length + docs38(p).length, ms = MIS15(p), a = age(p), h = esc(p.hn), sh = row35(p);
  return {
    t: "ข้อมูลผู้ป่วย", pii: 1,
    h: `<h3>${esc(p.nm)}</h3><p>HN ${h}${a != null ? ` · ${a} ปี` : ""} ${chip36(k || "cu")}${k ? ` ${fmtBE(p.sta.d)}` : ""}</p><dl>
<dt>Diagnosis</dt><dd>${esc(p.dx || "-")}</dd><dt>Protocol</dt><dd>${esc(p.pc || (v && v.pc) || "-")}</dd>
<dt>นัดถัดไป</dt><dd>${k ? "ไม่ขึ้นนัดตามสถานะ" : D.length ? D.map((x) => `<b>${fmtFull(x.due)}</b> ${when38(x)}${x.po ? " รับยากิน" : ""}${x.est ? " (ประมาณ)" : ""}${holTag(x.due)}`).join("<br>") : "ยังไม่มีวันนัด"}</dd>
<dt>บันทึกล่าสุด</dt><dd>${v ? `${fmtBE(v.date)} ${esc(v.pc || "")}${v.cy ? ` C${esc(v.cy)}` : ""}${given(v) ? "" : ` <span class="w">${esc(v.st)}</span>`}<br>${(v.orders || []).map(ord38).join("<br>") || "ไม่มีรายการยา"}` : "ยังไม่มี visit ยาฉีด"}</dd>
${L.length ? `<dt>ยากิน</dt><dd>${L.map((x) => `${esc(nm36(x))} วันละ ${mgd36(x)} mg`).join("<br>")}<br><small>จ่าย ${fmtBE(L[0].d)}</small></dd>` : ""}
<dt>เอกสาร</dt><dd>${n ? `${n} รายการ` : "ยังไม่มี"}${R.map((r) => `<br><span class="${r.s.c}">R2 ${esc(r.x.drug)}: ${esc(r.s.t)}</span>`).join("")}</dd></dl>
${sh && ["dead", "off", "tr", "done"].includes(sh.k) && sh.k !== k ? `<p class="w">ชีตของทีมเขียนสถานะว่า ${esc(sh.st)} ตรวจสถานะก่อนเตรียมยา</p>` : ""}${ms.length ? `<p class="w">ข้อมูลที่ยังขาด: ${esc(ms.join(", "))}</p>` : ""}`,
    x: `<div class="bt38">${B38("เปิดหน้าคำนวณยา", `data-go38="${h}"`)}${k ? "" : B38(D.length ? "เลื่อนนัด" : "ตั้งวันนัด", `data-ap36="${h}"`)}${B38("เอกสาร", `data-nfgo="${h}" data-nff="all"`)}</div>`,
  };
}
function aPts38(L, s) {
  if (L.length === 1) return vPt38(L[0]);
  return { h: `<p>พบ ${L.length} รายที่ตรงกับ “${esc(s)}”</p><div class="ls38">${L.slice(0, 15).map((p) => `<button type="button" data-q38="HN ${esc(p.hn)}"><b>${esc(p.nm)}</b> <span>HN ${esc(p.hn)}</span> ${st36(p) ? chip36(st36(p)) : ""}<small>${esc([p.pc, p.dx].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>${L.length > 15 ? `<p class="m">แสดง 15 จาก ${L.length} ราย พิมพ์ชื่อหรือ HN เพิ่ม</p>` : ""}` };
}

/* ---------- นัด ---------- */
const when38 = (a) => (a.dd < 0 ? `<span class="e">เลย ${-a.dd} วัน</span>` : a.dd ? `อีก ${a.dd} วัน` : '<span class="w">วันนี้</span>');
/* ได้ยาวันนี้แล้วไม่ต้องเตือนนัดของวันนี้ซ้ำ */
const due38 = () => { const t = todayIso(), G = new Set(S.vis.filter((v) => v.date === t && given(v)).map((v) => v.hn)); return dueList().filter((a) => !(a.dd === 0 && !a.po && G.has(a.p.hn))).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.p.nm < b.p.nm ? -1 : 1)); };
const od38 = (D) => D.filter((a) => a.dd < 0 && a.dd >= -30).reverse();
function vDue38(L, l, none) {
  if (!L.length) return { h: `<p><b>${esc(l)}</b></p><p>${none || "ไม่มีผู้ป่วยนัดในช่วงนี้"}</p>` };
  let d = "";
  return {
    t: `รายชื่อผู้ป่วยนัด ${l}`, pii: 1,
    h: `<p><b>${esc(l)}</b> ${L.length} ราย${L.some((a) => a.est) ? ` · ประมาณจากรอบยา ${L.filter((a) => a.est).length} ราย` : ""}</p><div class="tw"><table><thead><tr><th>วันนัด</th><th>ผู้ป่วย</th><th>Protocol หรือยา</th><th class="po38">โทรแล้ว / หมายเหตุ</th></tr></thead><tbody>${L.slice(0, 300).map((a) => { const same = d === a.due; d = a.due; return `<tr><td>${same ? "" : `<b>${fmtBE(a.due)}</b><br><small>${when38(a)}${holTag(a.due)}</small>`}</td><td><button type="button" class="nm38" data-q38="HN ${esc(a.p.hn)}">${esc(a.p.nm)}</button><br><small>HN ${esc(a.p.hn)}</small></td><td>${esc(a.v.pc || "-")}${a.cy ? ` C${esc(a.cy)}` : ""}<br><small>${a.po ? "รับยากิน" : esc(a.g || "")}${a.est ? " ประมาณ" : ""}</small></td><td class="po38"></td></tr>`; }).join("")}</tbody></table></div>${L.length > 300 ? `<p class="w">แสดง 300 จาก ${L.length} ราย เลือกช่วงวันให้สั้นลง</p>` : ""}`,
  };
}
function aDue38(s, r) {
  const D = due38();
  if (/เลยนัด|ขาดนัด|ผิดนัด|เลยกำหนด/.test(s)) return vDue38(od38(D), "เลยนัดไม่เกิน 30 วัน", "ไม่มีผู้ป่วยเลยนัดใน 30 วันที่ผ่านมา");
  if (r) return vDue38(D.filter((a) => a.due >= r.f && a.due <= r.t), r.l, r.t < todayIso() ? "ไม่มีนัดที่ค้างอยู่ในช่วงนี้ ผู้ที่ได้ยาแล้วดูได้ที่สรุปงานประจำเดือน" : "");
  const t = todayIso();
  return vDue38(D.filter((a) => a.due >= t && a.due <= addD(t, 7)), `ใน 7 วัน ถึง ${fmtBE(addD(t, 7))}`);
}

/* ---------- แบบฟอร์ม R2 ที่ต้องทำ · สถานะ · สูตรที่ผู้ป่วยใช้ ---------- */
function aDoc38() {
  const L = nfList().filter((r) => r.s.todo);
  return {
    ...(L.length ? { t: "แบบฟอร์มกำกับยา R2 ที่ต้องทำ", pii: 1 } : {}),
    h: L.length ? `<p><b>แบบฟอร์มกำกับยา R2 ที่ต้องทำ</b> ${L.length} รายการ</p><div class="tw"><table><thead><tr><th>ผู้ป่วย</th><th>ยา</th><th>สถานะ</th></tr></thead><tbody>${L.map(({ p, x, s }) => `<tr><td><button type="button" class="nm38" data-q38="HN ${esc(p.hn)}">${esc(p.nm)}</button><br><small>HN ${esc(p.hn)}</small></td><td>${esc(nm38(x))}</td><td><span class="${s.c}">${esc(s.t)}</span><br><small>${x.due ? fmtBE(x.due) : ""}</small></td></tr>`).join("")}</tbody></table></div>` : "<p>ไม่มีแบบฟอร์มกำกับยา R2 ที่ต้องทำตอนนี้</p>",
    x: `<div class="bt38">${B38("เปิดหน้าเอกสารผู้ป่วย", 'data-nfgo="" data-nff="all"')}</div>`,
  };
}
const tbP38 = (L, f) => `<div class="tw"><table><thead><tr><th>ผู้ป่วย</th><th>${f[0]}</th></tr></thead><tbody>${L.slice(0, 300).map((p) => `<tr><td><button type="button" class="nm38" data-q38="HN ${esc(p.hn)}">${esc(p.nm)}</button><br><small>HN ${esc(p.hn)}</small></td><td>${f[1](p)}</td></tr>`).join("")}</tbody></table></div>`;
function aSta38(k) {
  const L = S.pts.filter((p) => (st36(p) || "cu") === k);
  return L.length ? { t: `ผู้ป่วยสถานะ${ST36[k].t}`, pii: 1, h: `<p><b>สถานะ${ST36[k].t}</b> ${L.length} ราย</p>${tbP38(L, ["รายละเอียด", (p) => (k === "cu" ? esc(p.pc || "-") : `${fmtBE(p.sta.d)}${p.sta.note ? `<br><small>${esc(p.sta.note)}</small>` : ""}`)])}` } : { h: `<p>ไม่มีผู้ป่วยสถานะ${ST36[k].t}ที่บันทึกในแอป</p>` };
}
function aUse38(s) {
  const k = nk23(s), LV = lastVis(), pc = (p) => (LV[p.hn] && LV[p.hn].pc) || p.pc || "";
  if (k.length < 2) return null;
  const ex = S.pts.filter((p) => nk23(pc(p)) === k), L = (ex.length || k.length < 3 ? ex : S.pts.filter((p) => nk23(pc(p)).includes(k))).filter((p) => !st36(p));
  return L.length ? { t: `ผู้ป่วยที่ใช้ ${s}`, pii: 1, h: `<p><b>กำลังรักษาด้วยสูตรที่ตรงกับ “${esc(s)}”</b> ${L.length} ราย</p>${tbP38(L, ["Protocol ล่าสุด", (p) => esc(pc(p))])}` } : null;
}

/* ---------- สรุปงานประจำเดือน: นับแบบเดียวกับภาพรวมและยอดที่ส่งให้ Dashboard (sum34) ---------- */
function mon38d(ym) {
  const t = todayIso(), V = S.vis.filter((v) => v.date && v.date.slice(0, 7) === ym && v.date <= t && v.st !== VOID20), G = V.filter(given), A = G.map(vis34), pc = {}, dr = {};
  G.forEach((v) => { const k = String(v.pc || "ไม่ระบุ").replace(/_$/, ""); pc[k] = (pc[k] || 0) + 1; });
  A.forEach((r) => r.L.forEach((x) => { if (x.vi) dr[x.n] = (dr[x.n] || 0) + x.vi; }));
  const first = {}; S.vis.forEach((v) => { if (given(v) && v.date && (!first[v.hn] || v.date < first[v.hn])) first[v.hn] = v.date; });
  const hs = new Set(G.map((v) => v.hn)), inM = (d) => String(d || "").slice(0, 7) === ym;
  return {
    n: G.length, pt: hs.size, nw: [...hs].filter((h) => inM(first[h])).length, op: G.filter((v) => ty38(v) === "OPD").length, ip: G.filter((v) => ty38(v) === "IPD").length,
    vi: Math.round(A.reduce((a, r) => a + r.n, 0)), est: Math.round(A.reduce((a, r) => a + r.est, 0)), mi: A.filter((r) => r.miss.length).length, no: V.length - G.length,
    po: S.pts.reduce((a, p) => a + new Set(po36(p).filter((x) => inM(x.d)).map((x) => x.d)).size, 0),
    iv: S.pcr.filter((x) => x.ty === "dtp" && inM(x.date)).length, se: S.pcr.filter((x) => x.ty === "se" && inM(x.date)).length,
    st: ["done", "off", "tr", "dead"].map((k) => [ST36[k].t, S.pts.filter((p) => st36(p) === k && inM(p.sta.d)).length]), pc, dr,
  };
}
function aMon38(r) {
  const t = todayIso(), ym = r ? r.m : t.slice(0, 7);
  if (!ym) return { h: `<p>สรุปได้ทีละเดือน เช่น</p><div class="bt38">${ask38b("สรุปเดือนนี้")}${ask38b("สรุปเดือนที่แล้ว")}</div>` };
  const [y, m] = ym.split("-").map(Number), nm = `${MTHF[m - 1]} ${y + 543}`;
  if (ym > t.slice(0, 7)) return { h: `<p>เดือน${nm}ยังมาไม่ถึง จึงยังไม่มีงานให้สรุป</p>` };
  const d = mon38d(ym), pm = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7), b = mon38d(pm), cur = ym === t.slice(0, 7), N = (x) => x.toLocaleString("en-US"),
    row = (l, a, c, n) => `<tr><td>${l}${n ? `<br><small>${n}</small>` : ""}</td><td><b>${N(a)}</b></td><td>${N(c)}</td></tr>`,
    srt = (o) => Object.entries(o).sort((a, c) => c[1] - a[1] || (a[0] < c[0] ? -1 : 1)), tb = (h, o, u) => { const L = srt(o); return L.length ? `<h4>${h}</h4><div class="tw"><table><tbody>${L.map(([k, n]) => `<tr><td>${esc(k)}</td><td><b>${N(Math.round(n))}</b> ${u}</td></tr>`).join("")}</tbody></table></div>` : ""; };
  const any = d.n || d.no || d.po || d.iv || d.se || d.st.some((x) => x[1]);
  if (!any) return { h: `<p>ไม่มีข้อมูลงานเดือน${nm}ในแอป</p>` };
  return {
    t: `สรุปงานเคมีบำบัด เดือน${nm}`,
    h: `<p><b>สรุปงานเดือน${nm}</b>${cur ? `<br><span class="w">ยังไม่จบเดือน นับถึง ${fmtBE(t)}</span>` : ""}</p><div class="tw"><table><thead><tr><th>รายการ</th><th>${MTH[m - 1]}</th><th>${MTH[+pm.slice(5) - 1]}</th></tr></thead><tbody>
${row("เตรียมยา (ครั้ง)", d.n, b.n)}${row("ผู้ป่วยที่ได้ยา (ราย)", d.pt, b.pt)}${row("ได้ยาครั้งแรกในแอป (ราย)", d.nw, b.nw)}${row("OPD (ครั้ง)", d.op, b.op)}${row("IPD (ครั้ง)", d.ip, b.ip)}${d.n - d.op - d.ip || b.n - b.op - b.ip ? row("ไม่ระบุ OPD หรือ IPD (ครั้ง)", d.n - d.op - d.ip, b.n - b.op - b.ip) : ""}${row("vial ที่ใช้", d.vi, b.vi, [d.est ? `เป็นค่าประมาณ ${N(d.est)}` : "", d.mi ? `คิดไม่ได้หรือไม่ครบ ${d.mi} visit` : ""].filter(Boolean).join(" · "))}${row("ไม่ได้ยาหรือเลื่อน (ครั้ง)", d.no, b.no)}${row("จ่ายยากิน (ครั้ง)", d.po, b.po)}${row("Intervention", d.iv, b.iv)}${row("บันทึกผลข้างเคียง", d.se, b.se)}${d.st.map(([l, n], i) => row(`สถานะ${l} (ราย)`, n, b.st[i][1])).join("")}</tbody></table></div>${tb("แยกตาม protocol", d.pc, "ครั้ง")}${tb("vial แยกตามยา", d.dr, "vial")}<p class="m">ยอดมาจากข้อมูลที่บันทึกในแอปเท่านั้น vial ไม่ได้หักการแบ่งขวดระหว่างผู้ป่วย</p>`,
  };
}

/* ---------- เลือกคำตอบ ---------- */
const help38 = () => `<div class="bt38">${["นัดวันนี้", "นัดพรุ่งนี้", "นัด 7 วัน", "เลยนัด", "แบบฟอร์ม R2 ที่ต้องทำ", "สรุปเดือนนี้", "สรุปเดือนที่แล้ว"].map((q) => ask38b(q)).join("")}</div>`;
const no38 = (s) => ({ h: `<p>ไม่พบ “${esc(s)}” ในชื่อผู้ป่วย HN หรือ protocol ของแอป</p><p class="m">ตรวจตัวสะกด หรือพิมพ์บางส่วนของชื่อ เช่น นามสกุล หรือ HN</p>` });
function ans38(q) {
  const s = low38(th38(q)), bad = { h: '<p>วันที่ไม่ถูกต้อง ลองพิมพ์แบบ 15/1/2570 หรือ 15 ม.ค. 2570</p>' };
  if (/^(hn)?[\s:]*\d{4,}$/.test(s)) { const L = pts38(s.replace(/[\s:]/g, "")); return L.length ? aPts38(L, s.toUpperCase()) : no38(s.toUpperCase()); }
  if (/^(ช่วยเหลือ|ช่วยด้วย|help|เมนู|วิธีใช้|สวัสดี.*|ทำอะไรได้.*)$/.test(s)) return hi38();
  const sum = /สรุป|รายงาน|ประจำเดือน/.test(s), due = !sum && /นัด|คิว|ใครมา|มารับยา/.test(s), r = sum || due || cut38(s) !== s || /^\S*วันนี้|^พรุ/.test(s) ? date38(s, sum) : null, k = cut38(r && r.rest != null && (sum || due) ? r.rest : s),
    raw = pts38(s), P = k ? pts38(k) : [];
  /* ชื่อผู้ป่วยมาก่อนคำสั่ง เช่น ชื่อ นัดดา ไม่ใช่คำถามเรื่องนัด */
  if (k && raw.length) return aPts38(raw, s);
  if (sum) return r && r.bad ? bad : aMon38(r);
  if (due) {
    if (k && P.length) return aPts38(P, k);
    if (r && r.bad) return bad;
    if (k && !r && !/เลยนัด|ขาดนัด|ผิดนัด/.test(s)) return no38(k);
    return aDue38(s, r);
  }
  if (!k && /เอกสาร|แบบฟอร์ม|r2/.test(s)) return aDoc38();
  const st = [["dead", /เสียชีวิต/], ["off", /หยุดยา|offcmt/], ["tr", /รีเฟอร์|ส่งต่อ/], ["done", /ครบแล้ว|ครบคอร์ส/], ["cu", /กำลังรักษา/]].find((x) => x[1].test(s));
  if (st && !P.length) return aSta38(st[0]);
  if (/ผู้ป่วย|คนไข้|ใคร/.test(s) && k && !P.length) { const u = aUse38(k); if (u) return u; }
  const A = k && /[a-z0-9]{2}/.test(k) ? aProt38(k) : null;
  if (P.length && A) { const o = aPts38(P, k); return { ...o, x: (o.x || "") + `<p class="m">มี protocol ที่ตรงกันด้วย</p><div class="bt38">${ask38b("protocol " + k)}</div>` }; }
  if (A && !/^(hn|ผู้ป่วย|คนไข้)/.test(s)) return A;
  if (P.length) return aPts38(P, k);
  if (r && !r.bad && !k) return aDue38(s, r);
  if (!k && /protocol|โปรโตคอล|สูตร/.test(s)) return { h: `<p>พิมพ์ชื่อสูตรหรือชื่อยา เช่น</p><div class="bt38">${["protocol mFOLFOX6", "protocol AC", "Oxaliplatin"].map((x) => ask38b(x)).join("")}</div>` };
  return k ? no38(k) : { h: "<p>ยังไม่เข้าใจคำถามนี้ ลองเลือกเรื่องด้านล่าง หรือพิมพ์ชื่อ HN หรือชื่อสูตร</p>" + help38() };
}

/* ---------- เตือนนัดเมื่อเปิดแอป ---------- */
function sum38() {
  const D = due38();
  return { a: D.filter((a) => a.dd === 0).length, b: D.filter((a) => a.dd === 1).length, o: od38(D).length, f: nfList().filter((r) => r.s.todo).length };
}
function hi38() {
  const n = sum38(), L = [n.a && ["นัดวันนี้", `นัดวันนี้ ${n.a} ราย`], n.b && ["นัดพรุ่งนี้", `นัดพรุ่งนี้ ${n.b} ราย`], n.o && ["เลยนัด", `เลยนัด ${n.o} ราย`], n.f && ["แบบฟอร์ม R2 ที่ต้องทำ", `แบบฟอร์ม R2 ${n.f} รายการ`]].filter(Boolean);
  return { h: `<p><b>งานที่ต้องดู</b> ${fmtFull(todayIso())}</p>${L.length ? `<div class="bt38 hi">${L.map(([q, t]) => ask38b(q, t)).join("")}</div>` : "<p>ไม่มีนัดวันนี้และพรุ่งนี้ ไม่มีรายการค้าง</p>"}<p>พิมพ์ชื่อผู้ป่วย HN ชื่อสูตร หรือชื่อยาเพื่อค้นหา</p><div class="bt38">${["นัด 7 วัน", "สรุปเดือนนี้", "สรุปเดือนที่แล้ว"].map((q) => ask38b(q)).join("")}</div>` };
}

/* ---------- หน้าต่างสนทนา ---------- */
const FC38 = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#633974"/><path d="M12 64c1-13 9-18 20-18s19 5 20 18z" fill="#fff"/><path d="M26 46h12l-6 9z" fill="#e7a7c6"/><circle cx="32" cy="29" r="15" fill="#f8d3b8"/><path d="M16 29c-1-13 7-19 16-19s18 6 16 19c-3-3-4-6-5-9-6 3-16 3-22 0-1 3-2 6-5 9z" fill="#2b1b33"/><g class="ey38" fill="#2b1b33"><circle cx="26.500" cy="30" r="2"/><circle cx="37.500" cy="30" r="2"/></g><path d="M27 36c3 3 7 3 10 0" fill="none" stroke="#a33c62" stroke-width="2" stroke-linecap="round"/></svg>';
const open38 = () => !!$("#bw38") && !$("#bw38").hidden;
function log38() {
  const e = $("#bl38");
  if (!e) return;
  e.innerHTML = BT38.L.map((x) => (x.q != null ? `<div class="q38">${esc(x.q)}</div>` : `<div class="a38" data-i38="${x.i}">${x.h}${x.x || ""}${x.t ? `<div class="pr38">${B38("พิมพ์", `data-pr38="${x.i}"`)}</div>` : ""}</div>`)).join("");
  const a = e.lastElementChild, b = a && a.previousElementSibling;
  e.scrollTop = a ? (b && b.classList.contains("q38") ? b : a).offsetTop - 10 : 0;
}
function say38(q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q || V.locked) return;
  let a;
  try { a = ans38(q); } catch (e) { console.error(e); a = { h: '<p class="e">ค้นหาไม่สำเร็จ ลองพิมพ์ใหม่ หรือเปิดจากเมนูของแอป</p>' }; }
  BT38.L.push({ q }, { ...a, h: ov38() + a.h, i: ++BT38.n, at: Date.now() });
  BT38.L = BT38.L.slice(-40);
  log38();
  X17.an17($("#bl38").lastElementChild, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300 });
}
function show38(on) {
  const w = $("#bw38");
  if (!w) return;
  w.hidden = !on;
  $("#bb38").setAttribute("aria-expanded", on);
  $("#bs38").hidden = true;
  if (!on) return $("#bb38").focus();
  if (!BT38.L.length) { const a = hi38(); BT38.L.push({ ...a, h: ov38() + a.h, i: ++BT38.n, at: Date.now() }); log38(); }
  X17.an17(w, [{ opacity: 0, transform: "translateY(24px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 280 });
  if (!matchMedia("(pointer:coarse)").matches) $("#bi38").focus();
}
function clear38() {
  BT38.L = [];
  if ($("#bw38")) { $("#bw38").hidden = true; $("#bl38").innerHTML = ""; $("#bi38").value = ""; $("#bb38").setAttribute("aria-expanded", false); $("#bs38").hidden = true; }
}
function print38(x) {
  const f = document.createElement("iframe"), d = document.createElement("div");
  d.innerHTML = x.h;
  d.querySelectorAll(".noprint,.bt38").forEach((e) => e.remove());
  d.querySelectorAll("button").forEach((b) => b.replaceWith(...b.childNodes));
  f.id = "pf38";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
  f.srcdoc = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(x.t)}</title><style>@page{size:A4 portrait;margin:12mm}@font-face{font-family:TS;src:local("TH SarabunPSK"),local("TH Sarabun PSK"),local("TH Sarabun New"),local("THSarabunNew")}@font-face{font-family:TS;font-weight:700;src:local("TH SarabunPSK Bold"),local("TH Sarabun PSK Bold"),local("TH Sarabun New Bold"),local("THSarabunNew-Bold")}body{margin:0;color:#000;font:13pt/1.35 TS,Sarabun,"Noto Sans Thai","Leelawadee UI",sans-serif;font-size-adjust:ex-height .5}h1{font-size:17pt;margin:0}h3{font-size:15pt;margin:6px 0}h4{margin:12px 0 4px;break-after:avoid}p{margin:5px 0}small,.m{font-size:11pt}.tw{padding-right:1px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:3px 6px;text-align:left;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}dl{display:grid;grid-template-columns:130px 1fr;gap:4px 10px}dt{font-weight:700}dd{margin:0}.po38{width:26%}.hd{border-bottom:2px solid #000;margin-bottom:8px;padding-bottom:5px}.ft{margin-top:14px;font-size:11pt}.sg{margin-top:20px;text-align:right}.tg,.c36{border:1px solid #888;border-radius:9px;padding:0 6px;font-size:11pt}</style></head><body><div class="hd"><h1>${esc(x.t)}</h1><div>งานเตรียมยาเคมีบำบัด กลุ่มงานเภสัชกรรม โรงพยาบาลอรัญประเทศ</div><small>ข้อมูลเมื่อ ${esc(fmtBE(iso26(x.at)))} ${esc(hm26(x.at))}${who36() ? ` · พิมพ์โดย ${esc(who36())}` : ""}</small></div>${d.innerHTML}<div class="sg">ผู้ตรวจสอบ ...................................................... วันที่ ....................</div><div class="ft">จาก ARH Chemo Dose · เภสัชกรต้องตรวจซ้ำก่อนใช้${x.pii ? " · มีข้อมูลผู้ป่วย ห้ามเผยแพร่" : ""}</div></body></html>`;
  f.onload = () => {
    f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 500);
    f.contentWindow.focus();
    f.contentWindow.print();
  };
  const o = $("#pf38");
  if (o) o.remove();
  document.body.appendChild(f);
}
/* จำนวนบนปุ่ม = นัดวันนี้ที่ยังไม่ได้ยา · ข้อความเด้งวันละครั้งต่อการเปิดแอป มีเฉพาะจำนวน ไม่มีชื่อ */
function badge38() {
  const b = $("#bb38");
  if (!b || V.locked || on37()) return;
  const n = sum38(), t = todayIso(), i = b.querySelector("i");
  i.hidden = !n.a;
  i.textContent = n.a > 99 ? "99+" : n.a;
  b.setAttribute("aria-label", `น้องพร้อม ผู้ช่วยค้นข้อมูล${n.a ? ` นัดวันนี้ ${n.a} ราย` : ""}`);
  if (BT38.seen === t || open38() || (CL.on && !SY34.pt) || !(n.a || n.b || n.o)) return;
  BT38.seen = t;
  const s = $("#bs38");
  s.innerHTML = `<b>เตือนนัด</b> ${[n.a && `วันนี้ ${n.a} ราย`, n.b && `พรุ่งนี้ ${n.b} ราย`, n.o && `เลยนัด ${n.o} ราย`].filter(Boolean).join(" · ")}`;
  s.hidden = false;
  X17.an17(s, [{ opacity: 0, transform: "translateX(20px)" }, { opacity: 1, transform: "none" }], { duration: 340 });
  setTimeout(() => (s.hidden = true), 12000);
}
function make38() {
  if ($("#bot38")) return;
  const e = document.createElement("div");
  e.id = "bot38";
  e.className = "noprint";
  e.innerHTML = `<section id="bw38" role="dialog" aria-label="น้องพร้อม ผู้ช่วยค้นข้อมูล" hidden><div class="hd38">${FC38}<div><b>น้องพร้อม</b><small>ค้นจากข้อมูลในแอปเท่านั้น</small></div>${B38("ล้าง", 'id="bc38"')}<button type="button" id="bx38" aria-label="ปิด">×</button></div><div id="bl38" role="log" aria-live="polite" tabindex="0"></div><form><input id="bi38" maxlength="200" autocomplete="off" enterkeyhint="search" aria-label="พิมพ์คำถาม" placeholder="ชื่อ HN สูตรยา หรือ นัดพรุ่งนี้"><button class="b" type="submit">ส่ง</button></form></section><button type="button" id="bs38" hidden></button><button type="button" id="bb38" aria-expanded="false" aria-controls="bw38">${FC38}<i hidden></i><span>น้องพร้อม</span></button>`;
  document.body.appendChild(e);
  $("#bb38").onclick = () => show38(!open38());
  $("#bs38").onclick = () => show38(true);
  $("#bx38").onclick = () => show38(false);
  $("#bc38").onclick = () => { BT38.L = []; show38(true); };
  e.querySelector("form").onsubmit = (v) => { v.preventDefault(); const i = $("#bi38"), q = i.value; i.value = ""; say38(q); };
  e.addEventListener("click", (v) => {
    const b = v.target.closest("[data-q38],[data-pr38],[data-go38]");
    if (b) {
      const d = b.dataset;
      if (d.q38) say38(d.q38);
      else if (d.pr38) { const x = BT38.L.find((y) => y.i === +d.pr38); if (x) print38(x); }
      else goCalc(d.go38);
    }
    /* ปุ่มที่พาไปหน้าอื่น: หุบหน้าต่างบนจอเล็ก จะได้เห็นหน้าที่เปิด */
    if (v.target.closest("[data-go38],[data-nfgo]") && innerWidth < 1000) $("#bw38").hidden = true, $("#bb38").setAttribute("aria-expanded", false);
  });
  e.addEventListener("keydown", (v) => { if (v.key === "Escape" && open38()) { v.stopPropagation(); show38(false); } });
}

/* ===== น้องพร้อม: ตัวละคร หน้าต่าง และรูปแบบคำตอบชุดเดียวกับ ARH Pharmacy Dashboard (chat.js) =====
   คำตอบ 1 ข้อ = { m: สีหน้า, s: คำพูด, g: การ์ดกราฟ, h: การ์ดตาราง, x: ปุ่มในการ์ด, b: ปุ่มถามต่อ, t: หัวข้อพิมพ์, pii } */
const boy40 = (m, hand = 1) => `<svg class="pm40" data-m="${m}" viewBox="0 0 120 120" aria-hidden="true">
<path d="M20 121c0-20 15-32 40-32s40 12 40 32z" fill="#fff"/><path d="M46 90h28l-14 19z" fill="#7e22ce"/><path d="M46 89 36 95l15 22 9-9zM74 89l10 6-15 22-9-9z" fill="#efe6f7"/><rect x="72" y="106" width="15" height="9" rx="2.500" fill="#db2777"/><path d="M76 110.500h7" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
<path d="M51 76h18v13q-9 8-18 0z" fill="#efb98f"/><circle cx="27.500" cy="55" r="7" fill="#f5c49c"/><circle cx="92.500" cy="55" r="7" fill="#f5c49c"/>
<path d="M29 46c0-18 13-29 31-29s31 11 31 29v9c0 17-13 28-31 28S29 72 29 55z" fill="#fbd3ae"/>
<path d="M26 53C19 25 36 8 60 8c26 0 41 17 34 45-4-3-6-8-7-13-9 1-17-2-23-7-7 6-17 9-28 8-1 5-5 10-10 12z" fill="#2d1f38"/><path d="M56 10c-3-5 0-9 6-9-3 2-3 5 0 8z" fill="#2d1f38"/><path d="M44 17c5-3 12-4 18-3" stroke="#6b4b80" stroke-width="3" stroke-linecap="round" fill="none"/>
<g class="ey"><g class="v hi warn sorry"><ellipse cx="47" cy="56" rx="4.800" ry="6" fill="#2d1f38"/><ellipse cx="73" cy="56" rx="4.800" ry="6" fill="#2d1f38"/><circle cx="48.800" cy="53.500" r="1.800" fill="#fff"/><circle cx="74.800" cy="53.500" r="1.800" fill="#fff"/></g><g class="v think"><ellipse cx="49" cy="53" rx="4.800" ry="6" fill="#2d1f38"/><ellipse cx="75" cy="53" rx="4.800" ry="6" fill="#2d1f38"/><circle cx="51" cy="50.500" r="1.800" fill="#fff"/><circle cx="77" cy="50.500" r="1.800" fill="#fff"/></g></g>
<g fill="none" stroke="#2d1f38" stroke-width="2.600" stroke-linecap="round"><path class="v hi think" d="M42 46q5-3 10-1M68 45q5-2 10 1"/><path class="v warn" d="M42 43q5-3 10 0M68 43q5-3 10 0"/><path class="v sorry" d="M42 47q5-1 9-4M69 43q4 3 9 4"/></g>
<ellipse cx="38.500" cy="66" rx="5" ry="3.200" fill="#f59ba7" opacity=".6"/><ellipse cx="81.500" cy="66" rx="5" ry="3.200" fill="#f59ba7" opacity=".6"/>
<g class="v hi"><path d="M50 66q10 3 20 0-1 11-10 11t-10-11z" fill="#8f2545"/><path d="M54 74q6-4 12 0-3 3-6 3t-6-3z" fill="#f58ba0"/></g><ellipse class="v warn" cx="60" cy="71" rx="4" ry="4.800" fill="#8f2545"/><path class="v think" d="M55 71q5-2 9 0" stroke="#8f2545" stroke-width="2.600" stroke-linecap="round" fill="none"/><path class="v sorry" d="M53 73q7-5 14 0" stroke="#8f2545" stroke-width="2.600" stroke-linecap="round" fill="none"/>
${hand ? '<g class="wv v hi"><path d="M97 121c4-10 6-17 7-24" stroke="#efe6f7" stroke-width="15" stroke-linecap="round"/><circle cx="105" cy="85" r="8.500" fill="#fbd3ae"/><path d="M99 82l-3-7M103 77l-1-8M108 77l2-8M112 81l5-6" stroke="#fbd3ae" stroke-width="4.600" stroke-linecap="round"/></g>' : ""}</svg>`;

/* ---------- กราฟ: สีเดียวบอกจำนวน มีตัวเลขกำกับ · ตารางอยู่การ์ดถัดไปเสมอ · ไม่พิมพ์กราฟ พิมพ์ตาราง ---------- */
const n40 = (x) => (+x || 0).toLocaleString("en-US");
/* แท่งตั้ง L = [{ n, l: ป้ายสั้น, t: ชื่อเต็ม, on: เน้น, q: ถามต่อเมื่อกด }] */
function col40(h, sub, L, u) {
  const mx = Math.max(1, ...L.map((x) => x.n)), many = L.length > 14, ev = many ? Math.ceil(L.length / 7) : L.length > 8 ? 2 : 1, z = L.length - 1;
  return `<h4>${h}</h4>${sub ? `<p class="sb40">${sub}</p>` : ""}<div class="co40${many ? " mn" : ""}" role="img" aria-label="${esc(`${h} ${L.map((x) => `${x.t} ${x.n}`).join(", ")}`)}">${L.map((x, i) => {
    const s = `<b>${!x.n || (many && x.n !== mx) ? "" : n40(x.n)}</b><i style="height:${(x.n / mx) * 100}%"></i><span>${(z - i) % ev ? "" : esc(x.l)}</span>`, a = `class="${x.on ? "on" : ""}" data-tip="${esc(x.t)}|${n40(x.n)} ${u}"`;
    return x.q && x.n ? `<button type="button" ${a} data-q38="${esc(x.q)}" aria-label="${esc(`${x.t} ${x.n} ${u}`)}">${s}</button>` : `<div ${a}>${s}</div>`;
  }).join("")}</div>`;
}
/* แท่งนอน L = [[ชื่อ, จำนวน, ถามต่อ]] */
function bar40(h, L, u, top = 8) {
  const mx = Math.max(1, ...L.map((x) => x[1])), R = L.slice(top), o = R.reduce((a, x) => a + x[1], 0);
  return `<h4>${h}</h4><div class="ba40">${[...L.slice(0, top), ...(R.length ? [[`อื่น ๆ ${R.length} รายการ`, o]] : [])].map(([k, n, q]) => `<div data-tip="${esc(k)}|${n40(Math.round(n))} ${u}"><span>${q ? `<button type="button" class="nm38" data-q38="${esc(q)}">${esc(k)}</button>` : esc(k)}</span><b>${n40(Math.round(n))}</b><u><i style="width:${Math.min(100, (n / Math.max(mx, o)) * 100)}%"></i></u></div>`).join("")}</div>`;
}
const spl40 = (a, b) => (a + b ? `<h4>OPD / IPD</h4><div class="sp40" data-tip="OPD ${a} ครั้ง|IPD ${b} ครั้ง">${[[a, 1], [b, 2]].filter((x) => x[0]).map(([n, c]) => `<i style="flex:${n};background:var(--c${c})"></i>`).join("")}</div><div class="lg40"><span><i style="background:var(--c1)"></i>OPD <b>${a}</b> ครั้ง</span><span><i style="background:var(--c2)"></i>IPD <b>${b}</b> ครั้ง</span></div>` : "");
const kpi40 = (L) => `<div class="kp40">${L.map(([n, u, s]) => `<div><b>${n40(n)}</b><span>${u}</span>${s ? `<small>${s}</small>` : ""}</div>`).join("")}</div>`;
const q40 = (L) => L.map((x) => (Array.isArray(x) ? ask38b(x[1], esc(x[0])) : ask38b(x))).join("");
const go40 = (t, n) => B38(n, `data-tb40="${t}"`);
const li40 = (t) => `<button type="button" class="b" data-li37="${t || ""}">เข้าสู่ระบบ</button>`;
const ymL40 = (ym) => `${MTHF[+ym.slice(5, 7) - 1]} ${+ym.slice(0, 4) + 543}`;
const ymA40 = (ym, k) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)).toISOString().slice(0, 7);

/* ---------- เติมกราฟ คำพูด และปุ่มให้คำตอบเดิม (ตัวเลขมาจากฟังก์ชันเดิมทุกค่า) ---------- */
{
  const _m = aMon38;
  aMon38 = function (r) {
    const o = _m.apply(this, arguments), t = todayIso(), ym = r ? r.m : t.slice(0, 7);
    if (!ym || ym > t.slice(0, 7)) return { ...o, m: "think", s: ym ? "เดือนนั้นยังมาไม่ถึงครับ" : "ผมสรุปให้ได้ทีละเดือนครับ" };
    const b = q40([["เดือนก่อนหน้า", `สรุปเดือน${ymL40(ymA40(ym, -1))}`], ...(ym < t.slice(0, 7) ? ["สรุปเดือนนี้"] : []), "สถานะผู้ป่วย", "นัด 7 วัน"]) + go40("rp", "เปิดหน้ารายงาน");
    if (!o.t) return { ...o, m: "sorry", s: "เดือนนี้ไม่มีงานบันทึกไว้ครับ", b };
    const d = mon38d(ym), M = Array.from({ length: 6 }, (_, i) => ymA40(ym, i - 5)), srt = (x) => Object.entries(x).sort((a, c) => c[1] - a[1] || (a[0] < c[0] ? -1 : 1)), P = srt(d.pc), D = srt(d.dr);
    return {
      ...o, b, s: `เดือน${ymL40(ym)} เตรียมยา <strong>${n40(d.n)} ครั้ง</strong> ให้ผู้ป่วย <strong>${n40(d.pt)} ราย</strong>ครับ`,
      g: kpi40([[d.n, "ครั้งที่เตรียมยา"], [d.pt, "ผู้ป่วย (ราย)"], [d.vi, "vial ที่ใช้", d.est ? "มีค่าประมาณ" : ""]])
        + col40("เตรียมยา 6 เดือน", "ครั้ง · กดแท่งเพื่อดูเดือนนั้น", M.map((k) => ({ n: mon38d(k).n, l: MTH[+k.slice(5) - 1], t: ymL40(k), on: k === ym, q: k === ym ? "" : `สรุปเดือน${ymL40(k)}` })), "ครั้ง")
        + spl40(d.op, d.ip) + (P.length ? bar40("แยกตาม protocol (ครั้ง)", P.map(([k, n]) => [k, n, PROT[k] ? "protocol " + k : ""]), "ครั้ง") : "") + (D.length ? bar40("vial ที่ใช้มากที่สุด", D, "vial") : ""),
    };
  };
  const _d = vDue38;
  vDue38 = function (L, l, none) {
    const o = _d.apply(this, arguments), b = q40(["นัดวันนี้", "นัดพรุ่งนี้", "นัด 7 วัน", "นัดเดือนนี้", "เลยนัด"]) + go40("cal", "เปิดปฏิทินนัด");
    if (!L.length) return { ...o, b, s: `${esc(l)} ${/เลยนัด/.test(l) ? "ไม่มีผู้ป่วยเลยนัด" : "ไม่มีนัด"}ครับ` };
    const A = L[0].due, Z = L[L.length - 1].due, [f, z] = A < Z ? [A, Z] : [Z, A], n = dDiff(z, f) + 1, C = {};
    L.forEach((a) => (C[a.due] = (C[a.due] || 0) + 1));
    return {
      ...o, b, m: /เลยนัด/.test(l) ? "warn" : "hi", s: `${esc(l)} มี <strong>${L.length} ราย</strong>ครับ${/เลยนัด/.test(l) ? " ควรติดตามตามแนวทางของหน่วยงาน" : ""}`,
      g: n > 1 && n <= 31 ? col40("จำนวนนัดรายวัน", "ราย · กดแท่งเพื่อดูรายชื่อวันนั้น", Array.from({ length: n }, (_, i) => { const x = addD(f, i); return { n: C[x] || 0, l: n > 10 ? String(+x.slice(8)) : `${WDT[wdOf(x)]} ${+x.slice(8)}`, t: fmtFull(x), on: x === todayIso(), q: /เลยนัด/.test(l) ? "" : `นัด ${+x.slice(8)}/${+x.slice(5, 7)}/${+x.slice(0, 4) + 543}` }; }), "ราย") : "",
    };
  };
  const _p = vProt38;
  vProt38 = function (n) {
    const o = _p.apply(this, arguments), P = PROT[n], ds = [...new Set(P.rows.map((r) => DRUGS[r.d] && DRUGS[r.d][0]).filter((x) => x && ST18.some((t) => t.n === x)))];
    return { ...o, g: plan40(P), s: `protocol <strong>${esc(n)}</strong> ตามที่บันทึกในแอปครับ ผมไม่ได้คิดขนาดให้รายคน`, b: q40(ds.slice(0, 4).map((x) => ["BUD " + x, "BUD " + x])) + go40("calc", "ไปหน้าคำนวณยา") };
  };
  const _a = aDoc38;
  aDoc38 = function () { const o = _a.apply(this, arguments); return { ...o, m: o.t ? "warn" : "hi", s: o.t ? "แบบฟอร์มที่ต้องทำมีตามนี้ครับ" : "ไม่มีแบบฟอร์มค้างครับ", b: q40(["นัดวันนี้", "สถานะผู้ป่วย"]) }; };
  const _s = aSta38;
  aSta38 = function (k) { const o = _s.apply(this, arguments), n = S.pts.filter((p) => (st36(p) || "cu") === k).length; return { ...o, s: n ? `สถานะ${ST36[k].t} มี <strong>${n} ราย</strong>ครับ` : `ไม่มีผู้ป่วยสถานะ${ST36[k].t}ครับ`, b: q40(["สถานะผู้ป่วย"]) + go40("pt", "เปิดทะเบียนผู้ป่วย") }; };
  const _u = aUse38;
  aUse38 = function () { const o = _u.apply(this, arguments); return o && { ...o, s: "ผู้ป่วยที่ใช้สูตรนี้มีตามนี้ครับ" }; };
  const _v = vPt38;
  vPt38 = function (p) { return { ..._v.apply(this, arguments), g: wt40(p), s: "เจอผู้ป่วยแล้วครับ ตรวจชื่อกับ HN ให้ตรงก่อนใช้นะครับ" }; };
  const _l = aPts38;
  aPts38 = function (L) { const o = _l.apply(this, arguments); return L.length === 1 ? o : { ...o, m: "think", s: "ชื่อใกล้เคียงกันหลายราย พี่เลือกเองนะครับ" }; };
  const _n = no38;
  var aNo40 = (s) => ({ ..._n(s), m: "sorry", s: "ผมหาไม่เจอครับ และไม่เดาให้", b: q40(G40.on ? ["protocol AC", "BUD Oxaliplatin"] : ["นัดวันนี้", "สรุปเดือนนี้", "สถานะผู้ป่วย"]) });
}
/* แผนวันให้ยา: วาดเฉพาะเมื่ออ่านวันที่ให้ได้ครบทุกแถว */
function plan40(P) {
  const day = (s) => { const t = String(s || "").trim(); if (!/^D\d+(\s*[–-]\s*\d+)?(\s*,\s*D\d+(\s*[–-]\s*\d+)?)*$/.test(t)) return null; const o = new Set(); for (const m of t.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)) for (let i = +m[1]; i <= +(m[2] || m[1]); i++) o.add(i); return o; };
  const R = P.rows.map((r) => ({ r, d: day(r.dy) }));
  if (!R.length || R.some((x) => !x.d)) return "";
  const mx = Math.max(...R.flatMap((x) => [...x.d])), c = Math.max(mx, Math.min(+P.c || mx, 28)), ev = new Set([1, ...R.flatMap((x) => { const a = [...x.d]; return [a[0], a[a.length - 1]]; }), c]);
  if (c > 31) return "";
  return `<h4>วันที่ให้ยาในรอบ</h4><div class="pl40" role="img" aria-label="${esc(R.map((x) => `${dn38(x.r)} ${x.r.dy}`).join(", "))}" style="--c:${c}">${R.map(({ r, d }) => `<span>${esc(dn38(r))}${R.filter((x) => x.r.d === r.d).length > 1 && r.rt ? ` <small>${esc(r.rt)}</small>` : ""}</span><div>${Array.from({ length: c }, (_, i) => `<i class="${d.has(i + 1) ? (r.on === false ? "op" : "on") : ""}"${d.has(i + 1) ? ` data-tip="${esc(dn38(r))}|วันที่ ${i + 1} ของรอบ"` : ""}></i>`).join("")}</div>`).join("")}<span></span><div class="ax">${Array.from({ length: c }, (_, i) => `<em>${ev.has(i + 1) ? i + 1 : ""}</em>`).join("")}</div></div>${R.some((x) => x.r.on === false) ? '<div class="lg40"><span><i style="background:var(--pr)"></i>ให้ตามสูตร</span><span><i class="op"></i>ทางเลือก ต้องดูคำสั่งแพทย์</span></div>' : ""}`;
}
/* น้ำหนักจาก visit ที่บันทึกไว้ */
function wt40(p) {
  const V = S.vis.filter((v) => v.hn === p.hn && v.st !== VOID20 && +v.wt > 0 && v.date).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-8);
  if (V.length < 2) return "";
  const W = V.map((v) => +v.wt), lo = Math.min(...W), hi = Math.max(...W), pad = Math.max(2, (hi - lo) * 0.25), y = (w) => 82 - ((w - lo + pad) / (hi - lo + 2 * pad)) * 64, x = (i) => 22 + (i * 316) / (V.length - 1), a = W[W.length - 2], z = W[W.length - 1], df = ((z - a) / a) * 100;
  return `<h4>น้ำหนัก ${V.length} ครั้งล่าสุด (kg)</h4><p class="sb40">ครั้งล่าสุด ${z} kg ${df ? `${df > 0 ? "เพิ่ม" : "ลด"} ${Math.abs(df).toFixed(1)}% จากครั้งก่อน` : "เท่าครั้งก่อน"} · แกนไม่ได้เริ่มที่ 0</p><svg class="ln40" viewBox="0 0 360 112" role="img" aria-label="${esc(V.map((v) => `${fmtBE(v.date)} ${v.wt} kg`).join(", "))}"><path d="M8 92H352" class="ax"/><polyline points="${W.map((w, i) => `${x(i)},${y(w)}`).join(" ")}"/>${W.map((w, i) => `<g data-tip="${esc(fmtBE(V[i].date))}|${w} kg"><circle cx="${x(i)}" cy="${y(w)}" r="14" class="ht"/><circle cx="${x(i)}" cy="${y(w)}" r="5"/></g>`).join("")}<text x="${x(0)}" y="${y(W[0]) - 11}" text-anchor="middle">${W[0]}</text><text x="${x(V.length - 1)}" y="${y(z) - 11}" text-anchor="middle">${z}</text><text x="8" y="109" class="d">${esc(fmtBE(V[0].date))}</text><text x="352" y="109" text-anchor="end" class="d">${esc(fmtBE(V[V.length - 1].date))}</text></svg>`;
}
function aAll40() {
  const K = ["cu", "done", "off", "tr", "dead"], L = K.map((k) => [ST36[k].t, S.pts.filter((p) => (st36(p) || "cu") === k).length, k]);
  if (!S.pts.length) return { h: "<p>ยังไม่มีผู้ป่วยในแอป</p>", s: "ยังไม่มีข้อมูลผู้ป่วยครับ", m: "sorry" };
  return { t: "จำนวนผู้ป่วยตามสถานะ", s: `ในทะเบียนมีผู้ป่วย <strong>${n40(S.pts.length)} ราย</strong>ครับ`, g: bar40("ผู้ป่วยตามสถานะ (ราย)", L.map(([t, n, k]) => [t, n, n ? { cu: "กำลังรักษา", done: "ครบแล้ว", off: "หยุดยา", tr: "รีเฟอร์", dead: "เสียชีวิต" }[k] : ""]), "ราย"),
    h: `<p><b>ตารางสถานะ</b></p><div class="tw"><table><thead><tr><th>สถานะ</th><th>ราย</th></tr></thead><tbody>${L.map(([t, n]) => `<tr><td>${esc(t)}</td><td><b>${n40(n)}</b></td></tr>`).join("")}</tbody></table></div>`, b: q40(["สรุปเดือนนี้", "นัด 7 วัน"]) + go40("pt", "เปิดทะเบียนผู้ป่วย") };
}
/* ความคงตัวและขนาดขวด: แสดงตามตารางของ รพ. (ST18) และบัญชียาในแอปตรงตัว */
function aBud40(s) {
  const k = nk23(s);
  if (k.length < 2) return null;
  const N = [...new Set(DRUGS.map((d) => d[0]))], X = N.filter((n) => nk23(n) === k), L = X.length ? X : k.length < 3 ? [] : N.filter((n) => nk23(n).includes(k));
  if (!L.length) return null;
  if (L.length > 1) return { m: "think", s: "มียาชื่อใกล้เคียงกันหลายตัว พี่เลือกเองนะครับ", h: "", b: q40(L.slice(0, 8).map((n) => "BUD " + n)) };
  const n = L[0], I = DRUGS.filter((d) => d[0] === n), T = [...new Set(I.map(st18).filter(Boolean))], rw = (a, b) => (b ? `<tr><th>${a}</th><td>${b}</td></tr>` : ""), P = prot38(n);
  return {
    t: `ข้อมูลเตรียมยา ${n}`, m: T.length ? "hi" : "sorry", s: T.length ? `ข้อมูลเตรียมยา <strong>${esc(n)}</strong> จากตารางของ รพ. ครับ` : `มีแต่ขนาดขวดของ ${esc(n)} ครับ ความคงตัวไม่มีในตาราง ผมไม่เดาให้ ต้องตรวจสอบกับเอกสารอ้างอิง/Monograph ล่าสุด`,
    h: `<h3>${esc(n)}</h3><div class="tw"><table class="kv40"><tbody>${rw("ขนาดขวด", I.filter((d) => +d[1]).map((d) => `<b>${esc(d[1])} ${/IU/.test(d[3] || "") ? "units" : "mg"}</b>${+d[2] ? ` ใน ${esc(d[2])} ml` : ""}`).join("<br>"))}${rw("สารน้ำ/ตัวทำละลาย", [...new Set(I.map((d) => d[3]).filter(Boolean))].map(esc).join("<br>") + (MIX18[n] ? `<br>${esc(MIX18[n])}` : ""))}${T.map((t) => (T.length > 1 && t.mg ? `<tr><th colspan="2">ขวด ${esc(t.mg)} mg</th></tr>` : "") + rw("ขวดที่เปิดแล้ว", `<b>${esc(t.o)}</b><br>เก็บ ${esc(t.s)} · ${esc(t.v)}`) + rw("ผสมในถุงแล้ว", `<b>${esc(t.m)}</b>`) + rw("ข้อควรระวัง", `<span class="w">${esc(t.c)}</span>`) + rw("หมายเหตุ", esc(t.x || "")) + rw("แหล่งข้อมูล", esc(t.q))).join("")}</tbody></table></div><p class="m">ที่มา ${T.length ? esc(SRC18) + " และ" : ""}บัญชียาในแอป${G40.on ? " (ค่าตั้งต้น ค่าที่ รพ. แก้ไว้แสดงหลังเข้าสู่ระบบ)" : ""} · ตรวจกับเอกสารกำกับยาของยี่ห้อที่ใช้ก่อนเตรียม</p>`,
    b: q40([...(P.x || P.N.length || P.D.length ? [["protocol ที่มี " + n, "protocol " + n]] : [])]) + go40("drug", "เปิดบัญชียา"),
  };
}
/* ก่อนเข้าสู่ระบบ: กราฟจากยอดรวมสาธารณะชุดเดียวกับหน้าภาพรวม */
function aPub40() {
  const d = G40.d;
  if (!d) return { m: "sorry", s: "ตอนนี้ยังไม่มียอดรวมให้แสดงครับ เข้าสู่ระบบเพื่อดูสรุปงานของเดือน", h: "", b: li40("rp") };
  const ym = d.day.slice(0, 7), M = Array.from({ length: 12 }, (_, i) => ymA40(ym, i - 11));
  return { s: `เดือน${ymL40(ym)} เตรียมยา <strong>${n40(d.mv[11])} ครั้ง</strong>ครับ รายละเอียดตาม protocol และยาดูได้หลังเข้าสู่ระบบ`, g: kpi40([[d.mv[11], "ครั้งที่เตรียมยา"], [d.pt, "ผู้ป่วย (ราย)"], [d.mb[11], "vial ที่ใช้", "โดยประมาณ"]]) + col40("เตรียมยา 12 เดือน", "ครั้ง", M.map((k, i) => ({ n: d.mv[i], l: MTH[+k.slice(5) - 1].replace(/\./g, ""), t: ymL40(k), on: i === 11 })), "ครั้ง") + spl40(d.op, d.ip),
    h: `<div class="tw"><table><thead><tr><th>เดือน</th><th>ครั้ง</th><th>vial</th></tr></thead><tbody>${M.map((k, i) => `<tr><td>${ymL40(k)}</td><td><b>${n40(d.mv[i])}</b></td><td>${n40(d.mb[i])}</td></tr>`).reverse().join("")}</tbody></table></div><p class="m">ข้อมูลวันที่ ${fmtBE(d.day)} เฉพาะยอดรวม</p>`, b: li40("rp") };
}
const pt40 = (s) => /นัด|คิว|ผู้ป่วย|คนไข้|คนป่วย|\bhn\b|สถานะ|เอกสาร|แบบฟอร์ม|\br2\b|เสียชีวิต|รีเฟอร์|ส่งต่อ|ครบแล้ว|หยุดยา|กำลังรักษา|(^|\s)(นาย|นาง|นางสาว|น\.ส\.)|\d{4,}/.test(s);
function ans40(q) {
  const s = low38(th38(q));
  if (/^(ช่วยเหลือ|ช่วยด้วย|help|เมนู|วิธีใช้|สวัสดี.*|หวัดดี.*|ทำอะไรได้.*)$/.test(s)) return hi38();
  if (/extravas|ยารั่ว|รั่ว.{0,8}(เส้น|หลอดเลือด|ซึม)|แพ้ยา|anaphyla|ฉุกเฉิน/.test(s) && TABS.emg39) return { m: "warn", s: "ถ้ากำลังเกิดเหตุ <strong>หยุดให้ยาทันที คาเข็มไว้</strong> แจ้งแพทย์ และทำตามขั้นตอนในคู่มือฉุกเฉินครับ", h: "", b: go40("emg39", "เปิดคู่มือฉุกเฉิน") };
  const chart = /กราฟ|แผนภูมิ|chart/.test(s), bud = /\bbud\b|คงตัว|stabilit|อายุยา|เก็บ(รักษา|ได้|กี่|ที่|ใน|นาน|ยังไง|อย่างไร)|สารน้ำ|เจือจาง|ตัวทำละลาย|ขนาดขวด|ขนาดบรรจุ/.test(s), c = low38(cut38(s.replace(/กราฟ|แผนภูมิ|chart|\bbud\b|ความคงตัว|คงตัว|stability|อายุยา|เก็บ(รักษา|ได้|กี่|ที่|ใน|นาน|ยังไง|อย่างไร)?|สารน้ำ|การ?เจือจาง|เจือจาง|ตัวทำละลาย|ขนาดขวด|ขนาดบรรจุ|หลังผสม|กี่(วัน|ชั่วโมง|ชม\.?)|นานแค่ไหน|ใช้อะไร/g, " ")));
  if (bud) { const b = aBud40(c); if (b) return b; if (/[a-z0-9]{2}/.test(c) || !c) return c ? aNo40(c) : { m: "think", s: "ดูของยาตัวไหนครับ", h: "", b: q40(["BUD Oxaliplatin", "BUD 5-FU", "BUD Paclitaxel"]) }; }
  if (G40.on) {
    if (/สรุป|รายงาน|ยอด|เดือน/.test(s) || chart) return aPub40();
    const A = /[a-z0-9]{2}/.test(c) && !/^\d+$/.test(c) ? aProt38(c) : null;
    if (A) return A;
    if (pt40(s)) return { m: "think", s: "เรื่องนี้เป็นข้อมูลผู้ป่วยครับ เข้าสู่ระบบก่อน แล้วผมค้นให้ได้เลย", h: "", b: li40(/นัด|คิว/.test(s) ? "cal" : "pt") + q40(["protocol AC", "BUD Oxaliplatin"]) };
    if (!c || /protocol|โปรโตคอล|สูตร/.test(s)) return { m: "think", s: "พิมพ์ชื่อสูตรหรือชื่อยาได้เลยครับ", h: "", b: q40(["protocol mFOLFOX6", "protocol AC", "Oxaliplatin", "BUD Paclitaxel"]) };
    return { ...aNo40(c), h: `<p>ไม่พบ “${esc(c)}” ในชื่อสูตรหรือยา</p><p class="m">ก่อนเข้าสู่ระบบผมค้นได้เฉพาะ protocol และข้อมูลยา ถ้าเป็นชื่อผู้ป่วยต้องเข้าสู่ระบบก่อน</p>`, b: li40("") + q40(["protocol AC", "BUD Oxaliplatin"]) };
  }
  if (/^(ขอ|ดู|สรุป|จำนวน|กราฟ|\s)*สถานะ(ของ)?(ผู้ป่วย|คนไข้)?(ทั้งหมด)?$/.test(s)) return aAll40();
  if (chart) return /นัด/.test(s) ? aDue38("นัด 14 วัน", date38("14 วัน")) : aMon38(date38(s, true));
  if (/(vial|ยา).{0,6}(ใช้|มาก).{0,8}(มาก|สุด|เดือน)/.test(s) && !pts38(c).length) return aMon38(date38(s, true));
  const a = ans38(q);
  if (/^<p>ไม่พบ “/.test(a.h) && !a.s) return { ...aNo40(""), h: a.h };
  return a;
}

/* ---------- หน้าต่างสนทนา ---------- */
hi38 = function () {
  if (G40.on) return { s: "สวัสดีครับพี่ ผมชื่อพร้อม ให้ผมค้น protocol ความคงตัวของยา และยอดรวมงานได้เลยครับ ถ้าเป็นเรื่องผู้ป่วยหรือวันนัด เข้าสู่ระบบก่อนนะครับ", h: "", b: q40(["protocol mFOLFOX6", "BUD Oxaliplatin", ["กราฟงานรายเดือน", "กราฟรายเดือน"]]) + li40("") };
  const n = sum38(), L = [n.a && ["นัดวันนี้", n.a], n.b && ["นัดพรุ่งนี้", n.b], n.o && ["เลยนัด", n.o], n.f && ["แบบฟอร์ม R2 ที่ต้องทำ", n.f]].filter(Boolean);
  return { s: `สวัสดีครับพี่ ผมชื่อพร้อม ให้ผมค้นผู้ป่วย วันนัด protocol หรือสรุปงานได้เลยครับ${L.length ? `<br>ตอนนี้มีเรื่องต้องดู <strong>${L.length} เรื่อง</strong>ครับ` : ""}`,
    g: L.length ? `<h4>งานที่ต้องดู</h4><p class="sb40">${fmtFull(todayIso())}</p><div class="td40">${L.map(([q, c]) => `<button type="button" data-q38="${q}"><b>${n40(c)}</b><span>${q} ${/R2/.test(q) ? "(รายการ)" : "(ราย)"}</span></button>`).join("")}</div>` : "", h: "", b: q40(["นัด 7 วัน", "สรุปเดือนนี้", "สถานะผู้ป่วย", "protocol AC", "BUD Oxaliplatin"]) };
};
const mood40 = (m) => { const e = $("#bw38 .pm40"); if (e) e.dataset.m = m || "hi"; };
log38 = function () {
  const e = $("#bl38");
  if (!e) return;
  e.innerHTML = BT38.L.map((x) => (x.q != null ? `<div class="q38">${esc(x.q)}</div>` : `<div class="a38" data-i38="${x.i}">${x.s ? `<div class="s40">${x.s}</div>` : ""}${x.g ? `<div class="c40 gr40">${x.g}</div>` : ""}${x.h ? `<div class="c40">${x.h}${x.x || ""}${x.t ? `<div class="pr38">${B38("พิมพ์", `data-pr38="${x.i}"`)}</div>` : ""}</div>` : x.x || ""}${x.b ? `<div class="bt38 qk">${x.b}</div>` : ""}</div>`)).join("");
  const a = e.lastElementChild, b = a && a.previousElementSibling;
  e.scrollTop = a ? (b && b.classList.contains("q38") ? b : a).offsetTop - 10 : 0;
};
const push40 = (a) => BT38.L.push({ ...a, h: (a.h && !G40.on ? ov38() : "") + (a.h || ""), i: ++BT38.n, at: Date.now() });
say38 = function (q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q || V.locked) return;
  let a;
  try { a = ans40(q); } catch (e) { console.error(e); a = { m: "sorry", s: "ผมค้นเรื่องนี้ไม่สำเร็จครับ", h: '<p class="e">ค้นหาไม่สำเร็จ ลองพิมพ์ใหม่ หรือเปิดจากเมนูของแอป</p>' }; }
  BT38.L.push({ q: G40.on ? q.replace(/[\d๐-๙][\d๐-๙\s-]{4,}[\d๐-๙]/g, "●●●") : q });
  push40(a);
  BT38.L = BT38.L.slice(-40);
  log38();
  mood40(a.m);
  const l = $("#bl38").lastElementChild;
  [...l.children].forEach((c, i) => X17.an17(c, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: i * 70, fill: "backwards" }));
  l.querySelectorAll(".co40 i").forEach((b, i) => X17.an17(b, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 480, delay: 120 + i * 25, fill: "backwards" }));
  l.querySelectorAll(".ba40 i,.sp40 i").forEach((b, i) => X17.an17(b, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 480, delay: 120 + i * 30, fill: "backwards" }));
};
show38 = function (on) {
  const w = $("#bw38"), b = $("#bb38");
  if (!w) return;
  w.hidden = !on;
  b.hidden = on;
  b.setAttribute("aria-expanded", on);
  $("#bs38").hidden = true;
  $("#bi38").placeholder = G40.on ? "พิมพ์ชื่อสูตร หรือชื่อยา" : "ชื่อ HN สูตรยา หรือ นัดพรุ่งนี้";
  if (!on) return b.focus({ preventScroll: true });
  if (!BT38.L.length) { push40(hi38()); log38(); mood40("hi"); }
  X17.an17(w, [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 320 });
  fit40();
  if (!matchMedia("(pointer:coarse)").matches) $("#bi38").focus();
  else $("#bx38").focus({ preventScroll: true });
};
clear38 = function () {
  BT38.L = [];
  if (!$("#bw38")) return;
  $("#bw38").hidden = $("#bs38").hidden = true;
  $("#bb38").hidden = false;
  $("#bb38 i").hidden = true;
  $("#bl38").innerHTML = "";
  $("#bi38").value = "";
  $("#bb38").setAttribute("aria-expanded", false);
};
/* ช่องพิมพ์อยู่เหนือแป้นพิมพ์บนมือถือ */
function fit40() { const v = window.visualViewport, w = $("#bw38"); if (v && w && !w.hidden) { w.style.setProperty("--ph", v.height + "px"); w.style.setProperty("--pt", v.offsetTop + "px"); } }
if (window.visualViewport) ["resize", "scroll"].forEach((e) => visualViewport.addEventListener(e, fit40));
{
  const _k = make38;
  make38 = function () {
    if ($("#bot38")) return;
    _k.apply(this, arguments);
    const B = $("#bb38"), W = $("#bw38");
    B.innerHTML = `<span class="f"></span><span class="h">${boy40("hi", 0)}</span><span class="n">น้องพร้อม</span><i hidden></i>`;
    B.setAttribute("aria-label", "คุยกับน้องพร้อม");
    W.querySelector(".hd38").innerHTML = `<div class="av">${boy40("hi")}</div><div><b>น้องพร้อม</b><small>ผู้ช่วยงานเคมีบำบัด</small></div><button type="button" id="bc38">เริ่มใหม่</button><button type="button" id="bx38" aria-label="ปิดแชท">×</button>`;
    const sv = W.querySelector("form button");
    sv.setAttribute("aria-label", "ส่ง");
    sv.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M5 11l7-7 7 7"/></svg>';
    W.insertAdjacentHTML("beforeend", '<p id="bn38">ค้นจากข้อมูลในแอปนี้ ไม่ส่งออกไปที่อื่น ตรวจซ้ำกับคำสั่งแพทย์และเอกสารอ้างอิงก่อนใช้</p>');
    $("#bx38").onclick = () => show38(false);
    $("#bc38").onclick = () => { BT38.L = []; $("#bl38").innerHTML = ""; push40(hi38()); log38(); mood40("hi"); };
    W.addEventListener("click", (e) => { if (e.target.closest("[data-tb40],[data-li37],[data-go38],[data-nfgo]") && innerWidth < 1000) { W.hidden = true; B.hidden = false; B.setAttribute("aria-expanded", false); } });
    /* มือถือ: ซ่อนปุ่มตอนเลื่อนลง ไม่ให้บังขนาดยา กลับมาเมื่อเลื่อนขึ้น */
    let y0 = 0;
    addEventListener("scroll", () => { const y = scrollY; if (Math.abs(y - y0) < 24) return; B.classList.toggle("tk", y > y0 && y > 200 && innerWidth < 700 && $("#bs38").hidden); y0 = y; }, { passive: true });
  };
  const _b = badge38;
  badge38 = function () {
    if (G40.on) return;
    _b.apply(this, arguments);
    const s = $("#bs38");
    if (s && !s.hidden && !s.querySelector(".pmx40")) { s.innerHTML = `<span>พี่ครับ ${s.innerHTML}</span><em class="pmx40">ดูเรื่องที่ต้องเตือน</em>`; $("#bb38").classList.remove("tk"); }
  };
}

if (want41) { make38(); badge38(); }
lzDone("bot");
