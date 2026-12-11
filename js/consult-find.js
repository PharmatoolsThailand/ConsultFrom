'use strict';

// ── ช่องค้นหาใบ Consult บนแถบบน (ผู้ใช้สั่ง 29 พ.ย. 2569) ──
// ช่องเดียวทำ 2 งาน:
//   พิมพ์ เลขใบ / HN / AN / ชื่อผู้ป่วย แล้วเคาะ Enter → เปิดหน้าต่างผลค้นหา (modal ตัวเดิมของปุ่มดึงใบ)
//   ยิง QR บนใบที่หอผู้ป่วยส่งคืน → ติ๊กรับใบคืน แล้วดึงใบนั้นขึ้นหน้าจอให้เลย (ผู้ใช้เลือก 29 พ.ย. 2569)
//
// แยก "ยิง" ออกจาก "พิมพ์มือ" ด้วยจังหวะ ไม่ใช่ด้วยรูปแบบข้อความ — 6911-042 คนพิมพ์เองก็ได้
//   เครื่องยิงพิมพ์รัว (<60 ms/ตัว) และจบทั้งพวงใน ~100 ms · คนพิมพ์ 8 ตัวจบใน 400 ms แทบไม่มี
//   พิมพ์มือจึงได้แค่ "ค้นหา" ไม่ไปติ๊กรับคืนให้เอง
// กับดักเดียวกับช่องรับบนแถบหลักของ PharmOne: เครื่องยิง QR = คีย์บอร์ด ตัวอักษรที่ได้ขึ้นกับผังที่เปิดอยู่
//   เครื่องค้างผังไทยจะได้ตัวไทยทั้งพวง → อ่านจาก e.code (ปุ่มจริง) ควบคู่กับข้อความในช่อง
// ยิงได้โดยไม่ต้องคลิกช่องก่อน แต่ห้ามไปแย่งตัวอักษรจากช่องกรอกอื่นบนใบ (cfScanTarget)
//
// ที่มาของผลค้นหา: เปิดจาก PharmOne = สำเนาใบบนแชร์ (เร็วกว่ายิง Apps Script หลายเท่า และ AN ค้นได้)
//   เปิดเว็บเดี่ยว ๆ = ไม่มีสะพาน ปล่อยให้ modal ใช้ทางเดิมของมัน (ค้นจาก Google Sheet)

var CF_GAP_MS = 60;        // ห่างจากตัวก่อนหน้าเกินนี้ = คนพิมพ์เอง เริ่มนับพวงใหม่
var CF_SPAN_MS = 400;      // ทั้งพวงต้องจบในเวลานี้ถึงนับว่ามาจากเครื่องยิง
var CF_NOTE_MS = 8000;
var CF_MIN_Q = 2;

var CF = { buf: '', at: 0, start: 0, busy: false };

// "cp6911-042" (QR) · "P6911-042" (พิมพ์มือจากเลขบนใบ) · "c6911-042"/"c0142" (ใบก่อนแยกเขตเลข)
// เลขล้วนไม่มี c นำหน้า = HN/AN ไม่ใช่เลขใบ — ห้ามรับ ไม่งั้นค้นผู้ป่วยไม่ได้
// QR เป็นตัวพิมพ์เล็ก (ไม่ต้องกด Shift) แต่เลขที่พิมพ์บนกระดาษเป็นตัวใหญ่ → คืนเป็นตัวใหญ่เสมอ
function consultFindNoOf(s) {
  var t = String(s == null ? '' : s).trim();
  var m = /^c([pw]?\d{4}-\d{3}|\d{3,8})$/i.exec(t);
  if (m) return m[1].toUpperCase();
  var n = /^([pw]?\d{4}-\d{3})$/i.exec(t);
  return n ? n[1].toUpperCase() : '';
}

// ปุ่มจริง → ตัวอักษรที่เครื่องยิงตั้งใจส่ง (เฉพาะตัวที่ใช้ในเลขใบ)
function cfKeyChar(e) {
  var c = e.code || '';
  if (/^Digit[0-9]$/.test(c)) return e.shiftKey ? '' : c.slice(5);
  if (/^Numpad[0-9]$/.test(c)) return c.slice(6);
  if (/^Key[A-Z]$/.test(c)) return e.shiftKey ? c.slice(3) : c.slice(3).toLowerCase();
  if (c === 'Minus' || c === 'NumpadSubtract') return e.shiftKey ? '_' : '-';
  return '';
}

// คืนค่าเฉพาะตอนเคาะ Enter: ข้อความที่ปุ่มจริงสะกดได้ + มาจากเครื่องยิงหรือเปล่า
function cfFeed(e, now) {
  var t = now || Date.now();
  if (t - CF.at > CF_GAP_MS) { CF.buf = ''; CF.start = t; }
  CF.at = t;
  if (e.key === 'Enter') {
    var out = { keyed: CF.buf, fast: !!CF.buf && (t - CF.start) <= CF_SPAN_MS };
    CF.buf = '';
    return out;
  }
  var ch = cfKeyChar(e);
  CF.buf = ch ? (CF.buf + ch) : '';
  if (!CF.buf) CF.start = t;
  return null;
}

// ยิงได้จากทั้งหน้า แต่ต้องไม่ไปกินตัวอักษรของช่องที่กำลังกรอกใบอยู่
function cfScanTarget(el) {
  if (!el) return true;
  if (el.id === 'findInput') return true;
  var tag = String(el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
  return !el.isContentEditable;
}

function cfEl(id) { return document.getElementById(id); }

function cfNote(msg, kind) {
  var el = cfEl('findNote');
  if (!el) return;
  if (cfNote._t) { clearTimeout(cfNote._t); cfNote._t = null; }
  el.textContent = msg || '';
  el.className = 'find-note no-print' + (kind ? ' fn-' + kind : '');
  el.hidden = !msg;
  if (msg) cfNote._t = setTimeout(function () { cfNote(''); }, CF_NOTE_MS);
}

function cfWhen(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + (d.getFullYear() + 543) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

// ชื่อผู้ป่วยบนใบ — ยืนยันว่ายิงถูกใบ (เลขใบอย่างเดียวดูไม่ออกว่าใบของใคร)
function cfWho(rec) {
  var who = [(rec && rec.name) || '', (rec && rec.ward) ? '(' + rec.ward + ')' : ''].filter(Boolean).join(' ');
  return who ? ' · ' + who : '';
}

// ใบที่ติ๊กย้อนหลังเป็นชุด ไม่รู้ว่ากลับมาวันไหนจริง — ห้ามเอาเวลาที่กดยืนยันมาโชว์เป็นเวลารับคืน
function cfBackText(rec) {
  if (!rec || !rec.returnedAt) return '';
  if (rec.returnedBulk) return 'รับคืนแล้ว (ยืนยันย้อนหลัง)';
  return 'รับคืนแล้วเมื่อ ' + cfWhen(rec.returnedAt) + (rec.returnedBy ? ' โดย ' + rec.returnedBy : '');
}

function cfOpen(no) {
  if (typeof consultOpenForm === 'function') consultOpenForm(no);
}

// ยิง QR = รับใบคืน + เปิดใบ · เปิดใบให้แม้ติ๊กไม่สำเร็จไม่ได้ (ไม่มีสำเนา = ไม่มีใบให้ดึง)
function cfReceive(no) {
  var api = window.pharmoneSide;
  if (!(api && api.scan)) {
    cfNote('หน้านี้ไม่ได้เปิดจาก PharmOne จึงติ๊กรับใบคืนให้ไม่ได้ — ดึงใบ ' + no + ' ขึ้นมาให้แล้ว', 'warn');
    cfOpen(no);
    return;
  }
  if (CF.busy) return;
  CF.busy = true;
  cfNote('กำลังรับใบ ' + no + '…');
  Promise.resolve().then(function () { return api.scan(no); }).then(function (res) {
    CF.busy = false;
    if (!res || !res.ok) {
      cfNote('รับใบ ' + no + ' ไม่สำเร็จ: ' + ((res && res.error) || 'ไม่ทราบสาเหตุ'), 'err');
      return;
    }
    var d = res.data || {};
    if (d.error === 'notFound') {
      // ใบที่พิมพ์ก่อนมีระบบนี้ หรือยังไม่ได้กดบันทึกลง Sheet — ไม่มีสำเนาให้ติ๊ก และไม่มีใบให้ดึง
      cfNote('ไม่พบใบเลข ' + no + ' ในที่เก็บกลาง (ใบเก่าก่อนมีระบบนี้ หรือยังไม่ได้บันทึกลง Sheet)', 'err');
      return;
    }
    if (d.already) cfNote('ใบ ' + no + ' ' + cfBackText(d.rec) + cfWho(d.rec), 'warn');
    else cfNote('✓ รับใบคืน ' + no + cfWho(d.rec), 'ok');
    cfOpen(no);
  }, function (err) {
    CF.busy = false;
    cfNote('รับใบ ' + no + ' ไม่สำเร็จ: ' + err.message, 'err');
  });
}

// ตัวค้นให้ modal ใช้ — คืน null แปลว่า "หน้านี้ไม่มีสำเนาบนแชร์ให้ค้น" ให้ modal ใช้ทางชีตตามเดิม
function cfProvider(q) {
  var api = window.pharmoneSide;
  if (!(api && api.find)) return null;
  return Promise.resolve().then(function () { return api.find(q); }).then(function (res) {
    if (!res || !res.ok) throw new Error((res && res.error) || 'ค้นหาไม่สำเร็จ');
    var d = res.data || {};
    return { kind: d.kind || '', rows: d.rows || [], total: d.total || 0, an: d.an || null };
  });
}

// บรรทัดบอกว่าระบบตีความคำค้นเป็นอะไร — AN ต้องบอกให้เห็นว่าไปหาใบของ HN ไหนมา
function cfMetaText(d) {
  if (!d) return '';
  var n = d.total || 0;
  var shown = (d.rows || []).length;
  var more = n > shown ? ' (แสดง ' + shown + ' ใบแรก)' : '';
  if (d.kind === 'an' && d.an) return 'AN ' + d.an.an + ' = HN ' + d.an.hn + ' · พบ ' + n + ' ใบ' + more;
  if (d.kind === 'hn') return n ? 'ใบของ HN นี้ ' + n + ' ใบ' + more : '';
  if (d.kind === 'name') return n ? 'ค้นจากชื่อ · พบ ' + n + ' ใบ' + more : '';
  return '';
}

function cfSearch(q) {
  var t = String(q || '').trim();
  if (t.length < CF_MIN_Q) { cfNote('พิมพ์อย่างน้อย ' + CF_MIN_Q + ' ตัวอักษร แล้วเคาะ Enter', 'warn'); return; }
  cfNote('');
  if (window.ConsultLoad && window.ConsultLoad.open) window.ConsultLoad.open(t);
}

function consultFindInit() {
  var box = cfEl('findInput');
  // ยิงได้ทั้งหน้า ไม่ต้องคลิกช่องก่อน — แต่ตอนโฟกัสอยู่ในช่องกรอกอื่นของใบ ปล่อยให้พิมพ์ตามปกติ
  document.addEventListener('keydown', function (e) {
    if (!cfScanTarget(document.activeElement)) { CF.buf = ''; return; }
    var r = cfFeed(e);
    if (!r) return;
    var typed = box ? box.value : '';
    // ข้อความที่ปุ่มจริงสะกดได้มาก่อน (กันเครื่องค้างผังไทย) ไม่เข้าเค้าค่อยดูข้อความในช่อง
    var no = r.fast ? (consultFindNoOf(r.keyed) || consultFindNoOf(typed)) : '';
    if (no) {
      if (box) box.value = '';
      cfReceive(no);
      return;
    }
    if (box && document.activeElement === box) cfSearch(typed);
  });
  if (box) {
    // พิมพ์เองช้า ๆ แล้วหยุด = ไม่ใช่การยิง ล้างที่สะกดค้างไว้ทิ้ง
    box.addEventListener('blur', function () { CF.buf = ''; });
  }
  window.ConsultFind = { search: cfProvider, meta: cfMetaText, noOf: consultFindNoOf };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', consultFindInit);
  else consultFindInit();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { consultFindNoOf, cfKeyChar, cfFeed, cfScanTarget, cfMetaText, cfBackText, CF };
}
