'use strict';

// ── QR บนหัวใบ = เลขใบ ──
// ห้องยายิง QR นี้ตอนใบกระดาษกลับมาจากหอผู้ป่วย แล้วระบบขึ้นสถานะ "รับคืนแล้ว" ให้เอง
// ใส่ "c" นำหน้าเพื่อให้ช่องค้นหา HN แยกออกว่าเป็นเลขใบ ไม่ใช่ HN/AN (ทั้งคู่เป็นตัวเลขล้วน)
// ตัวพิมพ์เล็ก + ตัวเลข + ขีด = ปุ่มที่ไม่ต้องกด Shift เครื่องยิงส่งมาตรง ๆ ไม่เพี้ยนตามผังคีย์บอร์ด

var FORM_QR_PREFIX = 'c';
var FORM_QR_PX = 68;

function formQrText(no) {
  var s = String(no == null ? '' : no).trim();
  // เลขใบมีตัวอักษรบอกที่มานำหน้าแล้ว (P6912-001) — ใน QR ใส่เป็นตัวเล็ก เครื่องยิงไม่ต้องกด Shift
  // (ตัวอ่านจับตัวใหญ่ได้อยู่ แต่ Shift บนผังคีย์บอร์ดไทยคือจุดที่พังง่ายที่สุด ไม่เสี่ยงดีกว่า)
  return (!s || s === '—' || s === '-') ? '' : FORM_QR_PREFIX + s.toLowerCase();
}

function renderFormQr(no) {
  var box = document.getElementById('formQr');
  if (!box) return;
  var text = formQrText(no);
  if (!text) { box.hidden = true; box.innerHTML = ''; return; }
  try {
    box.innerHTML = qrSvg(text, FORM_QR_PX);
    box.hidden = false;
  } catch (e) {
    // ทำ QR ไม่ได้ = ไม่พิมพ์กล่องว่าง ๆ ไปบนใบ (เลขใบที่พิมพ์ไว้ด้านบนยังพิมพ์มือรับคืนได้)
    box.hidden = true;
    box.innerHTML = '';
  }
}
