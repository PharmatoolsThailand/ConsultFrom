'use strict';

// ── เลขใบ Consult: ตัวอักษรนำหน้าบอกว่าใครออกเลขนั้น ──
// เลขออกจาก 2 ที่ที่มองไม่เห็นกัน: PharmOne ไล่ชื่อไฟล์บนแชร์ · Apps Script ไล่แถวในชีต
// เดิมออก YYMM-NNN เหมือนกันทั้งคู่ → ได้เลขเดียวกัน แล้วใบของคนละคนถือเลขเดียวกัน
// กับดักที่หนักที่สุดไม่ใช่ชีต แต่เป็นแชร์: namesOfForm จับไฟล์จากเลขใบ ('consult-<เลขใบ>-hn')
// → saveForm ถือว่าเป็นใบเดิมที่ HN เปลี่ยน แล้วลบไฟล์ของอีกใบทิ้งเงียบ ๆ (ไม่มี git ให้กู้)
//
// แยกด้วย "ตัวอักษรนำหน้า" ไม่ใช่ "แบ่งช่วงเลข" เพราะเครื่องรุ่นเก่ายังออกเลขแบบไม่มีตัวอักษรต่อไป:
//   แบ่งช่วงเลข (P 001–699 / W 700–999) — รุ่นเก่าเห็น 6912-705 ในแชร์แล้วนับต่อเป็น 706
//                                          = กระโดดเข้าเขตของชีตเอง แล้วชนกันอีกแบบ
//   ตัวอักษร  — รุ่นเก่าไม่รู้จัก P/W จึงนับแต่เลขของตัวเอง (6912-xxx) คนละคีย์ คนละชื่อไฟล์
//                อยู่ร่วมกันได้จนอัปเดตครบเครื่อง
//
// ใบก่อนวันตัด (824 ใบในชีต) ไม่มีตัวอักษร — ต้องอ่าน/ค้น/เรียงได้ตลอดไป
// ห้ามเปลี่ยนเลขของที่พิมพ์ส่งหอไปแล้ว (เลขที่เอกสาร FM-PTC-011 อยู่บนกระดาษจริง)

var CONSULT_NO_P = 'P';            // ออกจาก PharmOne — จองเลขจากโฟลเดอร์แชร์
var CONSULT_NO_W = 'W';            // ออกจาก Google Sheet — หน้าเว็บเดี่ยว ๆ / PharmOne ตอนแชร์ล่ม
var CONSULT_NO_SRC = { P: 'PharmOne', W: 'เว็บ', '': 'ก่อนแยกเลข' };

// ลำดับ 3 หลักเป็นปกติ แต่รับ 4 หลักไว้ด้วย — ทั้ง claimFormNo และ nextNumber_ ไม่เติม 0 เมื่อเกิน 999
var CONSULT_NO_RE = /^([PW]?)(\d{4})-(\d{3,4})$/i;

function consultNoParse(s) {
  var m = CONSULT_NO_RE.exec(String(s == null ? '' : s).trim());
  if (!m) return null;
  var seq = parseInt(m[3], 10);
  if (!seq) return null;           // 6912-000 ไม่ใช่เลขใบ (ลำดับเริ่มที่ 1)
  return { src: m[1].toUpperCase(), ym: m[2], seq: seq, no: m[1].toUpperCase() + m[2] + '-' + m[3] };
}

// รูปแบบมาตรฐานของเลขใบ (ตัวอักษรเป็นตัวใหญ่) — ว่าง = ไม่ใช่เลขใบ
function consultNoNorm(s) {
  var p = consultNoParse(s);
  return p ? p.no : '';
}

function consultNoSrc(s) {
  var p = consultNoParse(s);
  return p ? p.src : '';
}

// YYMM ของเลขใบ — ใช้กรอง "ใบของเดือนนี้" จากชื่อไฟล์โดยไม่ต้องเปิดอ่านทุกใบ
function consultNoYm(s) {
  var p = consultNoParse(s);
  return p ? p.ym : '';
}

function consultNoMake(src, ym, seq) {
  var n = Number(seq) || 0;
  return String(src || '').toUpperCase() + String(ym) + '-' + (n < 1000 ? ('00' + n).slice(-3) : String(n));
}

// กุญแจเรียง — ตัดตัวอักษรที่มาออก ให้เรียงตามเดือน+ลำดับเหมือนเดิม
// ไม่ตัดออก: localeCompare จะเอาใบ W ทั้งพวงไปไว้หน้าใบ P ("เรียงตามเลขใบ" เลยไม่ใช่เรียงตามเวลาอีก)
// อ่านเลขไม่ออกให้ไปท้ายสุด ไม่ใช่ปนอยู่กลางรายการ
function consultNoSortKey(s) {
  var p = consultNoParse(s);
  if (!p) return '0000-0000|' + String(s == null ? '' : s);
  return p.ym + '-' + ('000' + p.seq).slice(-4) + '|' + p.src;
}

function consultNoAsc(a, b) { return consultNoSortKey(a).localeCompare(consultNoSortKey(b)); }
function consultNoDesc(a, b) { return consultNoSortKey(b).localeCompare(consultNoSortKey(a)); }

// เนื้อใน QR บนใบ — ตัวพิมพ์เล็กล้วน เครื่องยิงไม่ต้องกด Shift
// (scanKeyChar อ่าน e.code จับตัวใหญ่ได้อยู่ แต่ Shift บนผังไทยคือจุดที่พังง่ายสุด ไม่เสี่ยงดีกว่า)
function consultNoQr(s) {
  var p = consultNoParse(s);
  return p ? p.no.toLowerCase() : '';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONSULT_NO_P: CONSULT_NO_P, CONSULT_NO_W: CONSULT_NO_W,
    CONSULT_NO_SRC: CONSULT_NO_SRC, CONSULT_NO_RE: CONSULT_NO_RE,
    consultNoParse: consultNoParse, consultNoNorm: consultNoNorm, consultNoSrc: consultNoSrc,
    consultNoYm: consultNoYm, consultNoMake: consultNoMake,
    consultNoSortKey: consultNoSortKey, consultNoAsc: consultNoAsc, consultNoDesc: consultNoDesc,
    consultNoQr: consultNoQr,
  };
}
