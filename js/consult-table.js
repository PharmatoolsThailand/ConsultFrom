'use strict';

// ── ตารางใบ Consult + สถานะใบ ที่ 2 หน้าใช้ร่วมกัน (ผู้ใช้สั่ง 10 ธ.ค. 2569) ──
// "รายการ Consult ของผู้ป่วย" (js/consult-list.js) และ "รายการ Consult ของผู้ป่วยทั้งหมด"
// (js/consult-report.js) ต้องหน้าตาเหมือนกัน — คอลัมน์ ความกว้าง ช่องสถานะ จึงอยู่ที่นี่ที่เดียว
//
// สถานะใบมี 4 แบบ เลือกได้อันเดียว (ของจริงอยู่ในสำเนาบนแชร์ — consult/consult-store.js: STATUS_ALL)
// กดช่องสถานะในตาราง = เมนู 4 บรรทัด · เปลี่ยนที่ main ก่อน แล้วเอาแถวที่ main ส่งกลับมาใส่แทนของเดิม
// (ไม่เดาผลเอง — ใบที่กดอาจถูกเครื่องอื่นเปลี่ยนไปแล้ว)

var CST_ST = [
  { k: 'returned', t: 'รับคืนแล้ว', mk: '✓', by: 'รับโดย',
    tip: 'ได้รับใบคืนจากหอผู้ป่วยแล้ว (กดเองได้ กรณี QR เลือน/ไม่ได้ยิง)' },
  { k: 'none', t: 'ยังไม่ได้รับคืน', mk: '●', by: '',
    tip: 'ใบยังไม่กลับมาจากหอผู้ป่วย — อยู่ในรายการใบค้างที่ต้องตาม' },
  { k: 'dc', t: 'ผู้ป่วย D/C ไม่ได้รับคืน', mk: '⊘', by: 'ลงโดย',
    tip: 'ผู้ป่วยจำหน่ายไปแล้ว กระดาษไม่มีทางกลับมา — ยังนับเป็นใบที่ส่งปรึกษาจริง แต่หลุดจากรายการใบค้าง' },
  { k: 'canceled', t: 'ยกเลิกใบ Consult', mk: '✕', by: 'ยกเลิกโดย',
    tip: 'ใบนี้พิมพ์แล้วไม่ได้ใช้ — ไม่ถูกนับในตัวเลขทุกตัวของรายงาน' },
];

var CST = { menu: '', busy: '', ctx: null, wired: false };

// ชนิดใบที่สร้างได้ — อนาคตเพิ่มใบแพ้ยา (cross drug allergy) เข้ารายการนี้
var CL_FORMS = [
  { id: 'ptc011', short: 'เรื่องทั่วไป', name: 'ปรึกษาปัญหาการใช้ยา (เรื่องทั่วไป)', code: 'FM-PTC-011' },
];

// ชนิดใบของแถว — ใบในที่เก็บกลางยังไม่มีช่องชนิดใบ เพราะทุกใบที่ระบบนี้ออกคือ FM-PTC-011
// ใบชนิดใหม่จะเขียน formKind มาเอง ตอนนั้นคอลัมน์นี้จะอ่านจากใบจริงไม่ใช่ค่าตั้งต้น
function clKind(r) {
  var k = String((r && r.formKind) || '') || CL_FORMS[0].id;
  var hit = CL_FORMS.filter(function (f) { return f.id === k; })[0];
  return hit || { short: k, name: k, code: '' };
}

// ติดตามการรับคืนได้ = มีใบกระดาษที่มี QR อยู่จริง
// ใบก่อนมีระบบ (ดึงมาจากชีต + เลขไม่มีตัวอักษร) ไม่มีทางยิงคืนได้ ไม่ใช่ใบที่ค้างจริง
// แต่ใบที่ทำบนเว็บหลังวันตัด (เลขเขต W) บนใบมี QR → ต้องตามเหมือนใบของ PharmOne

// ยกเลิกมาก่อนทุกอย่าง (ยิง QR ใบที่ยกเลิกไว้ ใบนั้นก็ยังเป็นใบที่ยกเลิก)
// แล้วจึง "คืนแล้ว" — กระดาษกลับมาจริงชนะการลงว่าผู้ป่วย D/C
function cstStatusOf(r) {
  if (r && r.canceledAt) return 'canceled';
  if (r && r.returnedAt) return 'returned';
  if (r && r.dcAt) return 'dc';
  return 'none';
}

function cstSt(k) {
  return CST_ST.filter(function (s) { return s.k === k; })[0] || CST_ST[1];
}

// เวลาในไฟล์เป็น ISO — บรรทัดล่างของช่องสถานะโชว์วันที่ไทยสั้น ๆ (เวลาเต็มอยู่ใน title)
function cstThai(iso) {
  var d = new Date(String(iso || ''));
  if (!iso || isNaN(d.getTime())) return '';
  return d.getDate() + '/' + (d.getMonth() + 1) + '/' + (d.getFullYear() + 543);
}

function cstFull(iso) {
  var d = new Date(String(iso || ''));
  if (!iso || isNaN(d.getTime())) return '';
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return cstThai(iso) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

// บรรทัดที่ 2 ของช่องสถานะ: วันที่ลงข้อมูล + ชื่อคนลง (ผู้ใช้สั่ง 10 ธ.ค. 2569)
// ยังไม่ได้รับคืน = ไม่มีใครลงอะไรไว้ → บอกว่ากำลังรออะไรอยู่แทน บรรทัดจะได้ไม่หาย
function cstSub(r) {
  var k = cstStatusOf(r);
  var line = function (at, by, verb) {
    return [cstThai(at), by ? verb + ' ' + by : ''].filter(Boolean).join(' ');
  };
  if (k === 'returned') {
    // ติ๊กย้อนหลังเป็นชุด = รู้แค่ว่าคืนแล้ว ไม่รู้ว่าวันไหน ห้ามโชว์เวลาที่กดเป็นวันที่รับคืน
    if (r.returnedBulk) return 'ติ๊กย้อนหลังเป็นชุด — ไม่ทราบวันที่รับคืน';
    return line(r.returnedAt, r.returnedBy, 'รับโดย') || 'รับคืนแล้ว';
  }
  if (k === 'dc') return line(r.dcAt, r.dcBy, 'ลงโดย') || 'ผู้ป่วยจำหน่ายแล้ว';
  if (k === 'canceled') return line(r.canceledAt, r.canceledBy, 'ยกเลิกโดย') || 'ยกเลิกไว้';
  return 'รอรับใบคืนจากหอผู้ป่วย';
}

function cstTip(r) {
  var k = cstStatusOf(r);
  var at = k === 'returned' ? r.returnedAt : k === 'dc' ? r.dcAt : k === 'canceled' ? r.canceledAt : '';
  var full = cstFull(at);
  return [cstSt(k).tip, full ? 'ลงเมื่อ ' + full : '', 'กดเพื่อเปลี่ยนสถานะใบนี้']
    .filter(Boolean).join(' · ');
}

// ช่องสถานะ 2 บรรทัดในช่องเดียว: บรรทัดบน = สถานะ · บรรทัดล่าง = วันที่ + ชื่อ (ตัวเล็ก 1 บรรทัด)
// sub = ข้อความบรรทัดล่างที่หน้าจอสั่งทับ (รายการใบค้างใช้บอกว่าส่งไปแล้วกี่วัน)
function cstStatusCell(r, sub) {
  var k = cstStatusOf(r);
  var s = cstSt(k);
  var low = sub || cstSub(r);
  var on = CST.menu === r.formNo;
  return '<td class="cl-st"><button type="button" class="cst-b cst-' + k + (on ? ' on' : '') + '"' +
    ' data-stx="' + crEsc(r.formNo) + '" aria-haspopup="true" aria-expanded="' + (on ? 'true' : 'false') +
    '" title="' + crEsc(cstTip(r)) + '">' +
      '<span class="cst-t">' + s.mk + ' ' + crEsc(s.t) + '<span class="cst-c">▾</span></span>' +
      '<span class="cst-s">' + crEsc(low) + '</span>' +
    '</button></td>';
}

// ── ตารางใบ (คอลัมน์ชุดเดียวทั้ง 2 หน้า) ──
// items = [{ r: ใบ, cls: คลาสของแถว, tip: คำอธิบายตอนชี้, sub: บรรทัดล่างของช่องสถานะ }]
var CST_COLS = ['เลขฟอร์ม', 'ประเภทใบ Consult', 'วันที่', 'ชื่อ – สกุล ผู้ป่วย', 'หอผู้ป่วย',
  'ประเภทผู้ป่วย', 'ความคลาดเคลื่อนทางยา', 'เภสัชผู้ส่ง', 'สถานะใบ'];

function cstTableHtml(items, cls) {
  var cell = function (v, c) {
    return '<td' + (c ? ' class="' + c + '"' : '') + '><span title="' + crEsc(v || '') + '">' +
      crEsc(v || '—') + '</span></td>';
  };
  return '<table class="cl-t' + (cls ? ' ' + cls : '') + '"><thead><tr>' +
    CST_COLS.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
    '</tr></thead><tbody>' +
    items.map(function (it) {
      var r = it.r;
      var f = clKind(r);
      // ใบที่ยกเลิกไม่ถูกนับในตัวเลขไหนเลย — ต้องดูออกตั้งแต่กวาดตา ไม่ใช่รู้ตอนอ่านช่องสถานะ
      var cls = [it.cls || '', cstStatusOf(r) === 'canceled' ? 'cl-cx' : ''].filter(Boolean).join(' ');
      return '<tr data-form="' + crEsc(r.formNo) + '" tabindex="0"' +
        (cls ? ' class="' + cls + '"' : '') +
        (it.tip ? ' title="' + crEsc(it.tip) + '"' : '') + '>' +
        '<td class="cl-no">' + crEsc(r.formNo) + '</td>' +
        '<td class="cl-k"><span title="' + crEsc([f.code, f.name].filter(Boolean).join(' · ')) +
          '">' + crEsc(f.short) + '</span></td>' +
        cell(r.date, 'cl-d') + cell(r.name) + cell(r.ward, 'cl-w') + cell(r.ptype, 'cl-p') +
        cell(r.error || r.otherDetail) + cell(r.pharmacist, 'cl-ph') +
        cstStatusCell(r, it.sub) +
      '</tr>';
    }).join('') + '</tbody></table>';
}

// ── เมนูเลือกสถานะ ──
// วางเป็นกล่องลอย (position: fixed) ไม่ได้อยู่ในตาราง — ตารางเลื่อนได้ กล่องในตารางจะถูกตัดขอบ
function cstMenuHtml(r) {
  var cur = cstStatusOf(r);
  return '<div class="cst-mh">สถานะใบ ' + crEsc(r.formNo) + '</div>' +
    CST_ST.map(function (s) {
      return '<button type="button" class="cst-mi' + (s.k === cur ? ' on' : '') +
        '" data-sti="' + s.k + '" title="' + crEsc(s.tip) + '">' +
        '<span class="cst-mk">' + (s.k === cur ? '✓' : '') + '</span>' +
        '<span class="cst-mt">' + crEsc(s.t) + '</span></button>';
    }).join('');
}

function cstBox() {
  var b = document.getElementById('cstMenu');
  if (!b) {
    b = document.createElement('div');
    b.id = 'cstMenu';
    b.className = 'cst-menu no-print';
    b.hidden = true;
    document.body.appendChild(b);
  }
  return b;
}

function cstMenuClose() {
  var b = document.getElementById('cstMenu');
  if (b) { b.hidden = true; b.innerHTML = ''; }
  // ปุ่มที่กดค้างอยู่ต้องเลิกเน้น — แถวในตารางไม่ได้ถูกวาดใหม่ตอนปิดเมนู
  var on = document.querySelector('.cst-b.on');
  if (on) { on.classList.remove('on'); on.setAttribute('aria-expanded', 'false'); }
  var was = CST.menu;
  CST.menu = '';
  CST.ctx = null;
  return was;
}

// ctx = { row: หาใบจากเลขใบ (ใช้ตอนถามยืนยัน), apply: ใส่แถวที่ main ส่งกลับ, render: วาดใหม่, toast: บอกผล }
function cstMenuOpen(btn, r, ctx) {
  var box = cstBox();
  CST.menu = r.formNo;
  CST.ctx = ctx;
  box.innerHTML = cstMenuHtml(r);
  box.hidden = false;
  box.style.visibility = 'hidden';
  var rc = btn.getBoundingClientRect();
  var w = box.offsetWidth, h = box.offsetHeight;
  var top = rc.bottom + 4;
  if (top + h > window.innerHeight - 8) top = Math.max(8, rc.top - h - 4);
  box.style.top = Math.round(top) + 'px';
  box.style.left = Math.round(Math.max(8, Math.min(rc.left, window.innerWidth - w - 8))) + 'px';
  box.style.visibility = '';
  btn.setAttribute('aria-expanded', 'true');
  btn.classList.add('on');
}

function cstMenuToggle(btn, r, ctx) {
  var same = CST.menu === r.formNo;
  cstMenuClose();
  if (!same) cstMenuOpen(btn, r, ctx);
}

// ── ถามก่อนเปลี่ยนสถานะทุกครั้ง (ผู้ใช้สั่ง 10 ธ.ค. 2569) ──
// กดพลาดในตารางเกิดขึ้นง่าย (ช่องสถานะอยู่ติดแถวที่กดแล้วเปิดใบ) และสถานะไปถึงที่เก็บกลางทันที
// "ยกเลิกใบ" ย้อนยากกว่าเพื่อน (ใบนั้นหลุดจากทุกตัวเลขของรายงาน) → ต้องพิมพ์คำว่า "ยกเลิก" ด้วย
function cstAskHtml(r, st) {
  var no = crEsc(r.formNo);
  var who = [r.name, r.ward].filter(Boolean).join(' · ');
  var line = '<div>ใบเลขที่ <b>' + no + '</b>' + (who ? ' · ' + crEsc(who) : '') + '</div>';
  if (st === 'returned') {
    return line + '<div class="ask-fields">จะลงว่า <b>ได้รับใบคืนจากหอผู้ป่วยแล้ว</b>' +
      ' — ระบบจะบันทึกวันที่และชื่อของคุณไว้</div>';
  }
  if (st === 'dc') {
    return line + '<div class="ask-fields">จะลงว่า <b>ผู้ป่วย D/C ไม่ได้รับใบคืน</b>' +
      ' — ใบนี้ยังนับเป็นการปรึกษาจริง แต่จะหลุดจากรายการใบที่ต้องตาม</div>';
  }
  if (st === 'canceled') {
    return line + '<div class="ask-warn">ใบที่ยกเลิก <b>จะไม่ถูกนับในตัวเลขทุกตัวของรายงาน</b>' +
      ' (จำนวนใบ · ผลการปรึกษา · อัตราการรับใบคืน) และหลุดจากรายการใบค้าง</div>' +
      '<div class="ask-hint">ใช้กับใบที่พิมพ์ออกไปแล้วไม่ได้ใช้เท่านั้น — ใบที่ส่งปรึกษาไปจริง ห้ามยกเลิก</div>';
  }
  return line + '<div class="ask-fields">จะล้างสถานะกลับเป็น <b>ยังไม่ได้รับคืน</b>' +
    ' — ใบนี้จะกลับไปอยู่ในรายการใบที่ต้องตาม</div>';
}

function cstAsk(r, st) {
  var ask = window.ConsultAsk;
  if (!ask || !ask.ask) return Promise.resolve(false);    // ไม่มีกล่องถาม = ไม่เปลี่ยนให้เงียบ ๆ
  var s = cstSt(st);
  if (st === 'canceled') {
    return ask.ask({
      title: 'ยกเลิกใบ Consult',
      body: cstAskHtml(r, st),
      typed: { word: 'ยกเลิก', label: 'พิมพ์คำว่า “ยกเลิก” ให้ตรง เพื่อยืนยันว่าจะยกเลิกใบนี้จริง' },
      ok: 'ยกเลิกใบนี้',
      cancel: 'ไม่ยกเลิก',
      danger: true,
    });
  }
  return ask.ask({ title: 'เปลี่ยนสถานะใบเป็น “' + s.t + '”', body: cstAskHtml(r, st), ok: 'ยืนยัน' });
}

function cstPick(r, st, ctx) {
  if (!r || cstStatusOf(r) === st) return;        // กดสถานะเดิมซ้ำ = ไม่มีอะไรเปลี่ยน ไม่ต้องถาม
  cstAsk(r, st).then(function (yes) { if (yes) cstSet(r.formNo, st, ctx); });
}

function cstSet(no, st, ctx) {
  var api = window.pharmoneSide;
  if (!no || !st || CST.busy || !(api && api.setStatus)) return;
  CST.busy = no;
  var done = function (msg) {
    CST.busy = '';
    if (msg && ctx.toast) ctx.toast(msg);
    if (ctx.render) ctx.render();
  };
  Promise.resolve().then(function () { return api.setStatus(no, st); }).then(function (res) {
    if (!res || !res.ok) {
      done('เปลี่ยนสถานะใบ ' + no + ' ไม่สำเร็จ: ' + ((res && res.error) || 'ไม่ทราบสาเหตุ'));
      return;
    }
    if (ctx.apply) ctx.apply(res.data);
    done('ใบ ' + no + ' → ' + cstSt(st).t);
  }, function (e) { done('เปลี่ยนสถานะใบ ' + no + ' ไม่สำเร็จ: ' + e.message); });
}

// เมนูของปุ่มในตาราง — ปิดเมื่อกดที่อื่น/Esc/จอเลื่อน (ไม่ใช่ป๊อปอัปที่ต้องกดปุ่มปิด)
function cstInit() {
  if (CST.wired || typeof document === 'undefined') return;
  CST.wired = true;
  document.addEventListener('click', function (e) {
    if (!CST.menu) return;
    var mi = e.target.closest('[data-sti]');
    if (mi) {
      var no = CST.menu, ctx = CST.ctx;
      cstMenuClose();
      if (ctx && ctx.row) cstPick(ctx.row(no), mi.getAttribute('data-sti'), ctx);
      return;
    }
    if (e.target.closest('[data-stx]')) return;      // ปุ่มสถานะจัดการเปิด/ปิดของตัวเอง
    cstMenuClose();
  });
  document.addEventListener('keydown', function (e) {
    // Esc ตอนเมนูเปิด = ปิดเมนู เท่านั้น (อย่าให้ตัวอื่นเอา Esc เดียวกันไปปิดหน้า/ป๊อปอัปด้วย)
    if (e.key === 'Escape' && CST.menu) { e.stopImmediatePropagation(); cstMenuClose(); }
  });
  window.addEventListener('scroll', function () { if (CST.menu) cstMenuClose(); }, true);
  window.addEventListener('resize', function () { if (CST.menu) cstMenuClose(); });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cstInit);
  else cstInit();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CST_ST, CST_COLS, CL_FORMS, clKind, cstStatusOf, cstSt, cstThai, cstFull, cstSub,
    cstAskHtml,
  };
}
