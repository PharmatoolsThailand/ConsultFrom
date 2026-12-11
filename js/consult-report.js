'use strict';

// ── แท็บ "รายการ Consult ของผู้ป่วยทั้งหมด" (ผู้ใช้สั่ง 28 พ.ย. 2569) ──
// ตอบ 2 คำถามของห้องยา: วันนี้ส่งใบไปกี่ใบ กลับมากี่ใบ · และใบไหนค้างอยู่บนหอนานแล้ว
// ข้อมูลมาจากสำเนาบนแชร์ (ไม่ใช่ Google Sheet) ดึงย้อนหลังไม่กี่เดือน แล้วกรองในหน้าจอเอง
// เปิดใบเดี่ยว ๆ นอก PharmOne จะไม่มีสะพาน — แท็บนี้ไม่ขึ้นเลย

// โหลด 2 จังหวะ: เดือนนี้ก่อนให้เห็นของเร็ว ๆ แล้วค่อยเติมย้อนหลังให้ครบเงียบ ๆ
// (บนแชร์จริง เดือนเดียว ~0.2 วิ · 3 เดือน ~0.8 วิ) — ตารางของวันนี้ครบตั้งแต่จังหวะแรก
// ที่ต้องเติมให้ครบคือรายการ "ใบค้าง" ใบที่ค้างข้ามเดือนต้องไม่หายไปเงียบ ๆ
// full = 0 คือ "ดึงทั้งหมดทุกวัน" — ผู้ใช้สั่ง 28 พ.ย. 2569 ว่าใบที่ยังไม่ได้รับคืนต้องเห็นครบ ไม่ตัดตามเดือน
var CR = { rows: [], months: 1, full: 0, day: '', loaded: false, loading: false, bg: false, err: '', busy: '' };

function crEl(id) { return document.getElementById(id); }
function crEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// '27/11/2569' → '2026-11-27' · อ่านไม่ออกคืนค่าว่าง (ใบที่วันที่เพี้ยนต้องไม่ไปโผล่มั่วในวันอื่น)
function crParseThaiDate(s) {
  var m = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})\s*$/.exec(String(s == null ? '' : s));
  if (!m) return '';
  var d = parseInt(m[1], 10), mo = parseInt(m[2], 10), y = parseInt(m[3], 10);
  if (!(d >= 1 && d <= 31) || !(mo >= 1 && mo <= 12)) return '';
  if (y < 100) y += 2500;                       // '69' = 2569
  if (y > 2400) y -= 543;                       // พ.ศ. → ค.ศ.
  if (!(y >= 1900 && y <= 2200)) return '';
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return y + '-' + p(mo) + '-' + p(d);
}

function crThaiOf(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? (parseInt(m[3], 10) + '/' + parseInt(m[2], 10) + '/' + (parseInt(m[1], 10) + 543)) : '';
}

function crTodayIso(now) {
  var d = now ? new Date(now) : new Date();
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function crShiftDay(iso, n) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return iso;
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n);
  var p = function (x) { return (x < 10 ? '0' : '') + x; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function crDaysBetween(fromIso, toIso) {
  var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fromIso || ''));
  var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(toIso || ''));
  if (!a || !b) return null;
  var ms = Date.UTC(b[1], b[2] - 1, b[3]) - Date.UTC(a[1], a[2] - 1, a[3]);
  return Math.round(ms / 86400000);
}

// ใบของวันนั้น เรียงเลขใบใหม่ก่อน
// ต้องเรียงด้วย consultNoDesc (ตัดตัวอักษรที่มา P/W ออกก่อน) ไม่ใช่เทียบข้อความตรง ๆ
function crDayRows(rows, dayIso) {
  return (rows || []).filter(function (r) { return crParseThaiDate(r.date) === dayIso; })
    .sort(function (a, b) { return consultNoDesc(a.formNo, b.formNo); });
}

// ใบที่ยกเลิก (พิมพ์แล้วไม่ได้ใช้ — กดยกเลิกจากหน้ารายงานผลของ PharmOne) ไม่ใช่ใบที่ค้างอยู่ที่หอ
// และไม่ใช่ใบที่ส่งปรึกษาจริง จึงแยกออกจากทั้งตัวตั้งและตัวหารของวันนั้น
function crCanceled(r) { return !!(r && r.canceledAt); }

// ผู้ป่วย D/C ไม่ได้รับคืน = ส่งปรึกษาจริง (อยู่ใน all) แต่ปิดงานแล้ว ไม่ใช่ใบที่ยังต้องตาม
function crSummary(dayRows) {
  var live = dayRows.filter(function (r) { return !crCanceled(r); });
  var back = live.filter(function (r) { return r.returnedAt; }).length;
  var dc = live.filter(function (r) { return cstStatusOf(r) === 'dc'; }).length;
  return {
    all: live.length, back: back, dc: dc, wait: live.length - back - dc,
    canceled: dayRows.length - live.length,
  };
}

// ใบที่ยังไม่ได้รับคืน — ค้างนานสุดขึ้นก่อน (จะได้ตามใบที่ค้างนานก่อน)
function crOutstanding(rows, todayIso) {
  return (rows || []).filter(function (r) { return cstStatusOf(r) === 'none'; })
    .map(function (r) {
      var iso = crParseThaiDate(r.date);
      return { r: r, iso: iso, days: iso ? crDaysBetween(iso, todayIso) : null };
    })
    .sort(function (a, b) {
      if (a.iso && b.iso) return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0;
      return a.iso ? -1 : b.iso ? 1 : 0;      // ใบที่วันที่อ่านไม่ออกไปท้ายสุด
    });
}

// ตาราง/ช่องสถานะเป็นตัวเดียวกับหน้า "รายการ Consult ของผู้ป่วย" (js/consult-table.js)
// สองหน้านี้คือรายการใบเหมือนกัน คอลัมน์และวิธีเปลี่ยนสถานะจึงต้องตรงกัน (ผู้ใช้สั่ง 10 ธ.ค. 2569)
var CR_TIP = 'กดเพื่อดึงใบนี้ขึ้นหน้า Consult — เติมผลการปรึกษาแล้วบันทึกได้';

// ตารางล่าง: ใบที่มีคนลงสถานะไว้แล้ว (รับคืน · ผู้ป่วย D/C · ยกเลิกใบ) ล่าสุดขึ้นก่อน
// ตัดที่ CR_DONE_MAX: ที่ รพ. มี 800+ ใบ วาดครบทีเดียวหน้าหนืด (ใบเก่ากว่านั้นหาจากช่องค้นใบด้านบน)
var CR_DONE_MAX = 300;

function crDone(rows) {
  return (rows || []).filter(function (r) { return cstStatusOf(r) !== 'none'; })
    .sort(function (a, b) { return consultNoDesc(a.formNo, b.formNo); });
}

function crDoneHtml(list) {
  if (!list.length) return '<div class="cr-none">ยังไม่มีใบที่ลงสถานะไว้</div>';
  return '<div class="cr-twrap">' + cstTableHtml(list.slice(0, CR_DONE_MAX).map(function (r) {
    return { r: r, tip: CR_TIP };
  }), 'cr-t-done') + '</div>';
}

// สถานะของใบค้าง = ส่ง Consult ไปนานแค่ไหนแล้ว (เลขที่ต้องใช้ตามงาน ไม่ใช่วันที่ส่ง)
function crAgeText(x) {
  if (x.days == null) return 'ไม่ทราบวันที่';
  if (x.days <= 0) return 'ส่งวันนี้';
  return 'ส่งไปแล้ว ' + x.days + ' วัน';
}

function crWaitHtml(list, all) {
  if (!list.length) {
    return '<div class="cr-none cr-clear">ไม่มีใบค้าง — รับคืนครบ' +
      (all ? 'ทุกใบแล้ว' : 'ทุกใบในช่วงที่ดึงมา') + '</div>';
  }
  // บรรทัดล่างของช่องสถานะในรายการนี้คือ "ส่งไปแล้วกี่วัน" — เลขที่ต้องใช้ตามงาน
  return '<div class="cr-wait-list">' + cstTableHtml(list.map(function (x) {
    return {
      r: x.r,
      cls: (x.days != null && x.days >= 3) ? 'cr-late' : '',
      tip: 'ส่งเมื่อ ' + (crThaiOf(x.iso) || x.r.date || '—') + ' · ' + CR_TIP,
      sub: crAgeText(x),
    };
  }), 'cr-t-wait') + '</div>';
}

function crRender() {
  var box = crEl('pageRep');
  if (!box) return;
  if (CR.loading) { box.innerHTML = '<div class="cr-load">กำลังอ่านใบจากที่เก็บกลาง…</div>'; return; }
  if (CR.err) {
    box.innerHTML = '<div class="cr-err-box">เปิดรายงานไม่ได้: ' + crEsc(CR.err) +
      '<button type="button" class="btn btn-ghost" data-cr="reload">ลองใหม่</button></div>';
    return;
  }
  var day = CR.day || crTodayIso();
  var dayRows = crDayRows(CR.rows, day);
  var s = crSummary(dayRows);
  var wait = crOutstanding(CR.rows, crTodayIso());
  var done = crDone(CR.rows);
  var isToday = day === crTodayIso();

  // หัวหน้า: แถบเดินวัน + สรุปของวัน อยู่ในการ์ดใบเดียว ให้รูปเดียวกับหัวของหน้ารายการผู้ป่วย
  box.innerHTML =
    '<div class="cr-head">' +
    '<div class="cr-bar">' +
      '<button type="button" class="cr-nav" data-cr="prev" title="วันก่อนหน้า">◀</button>' +
      '<span class="cr-day">' + crEsc(crThaiOf(day)) + '</span>' +
      '<button type="button" class="cr-nav" data-cr="next" title="วันถัดไป"' +
        (isToday ? ' disabled' : '') + '>▶</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-cr="today"' +
        (isToday ? ' disabled' : '') + '>วันนี้</button>' +
      '<span class="cr-spacer"></span>' +
      '<span class="cr-range">' +
        (CR.months ? 'ดึงย้อนหลัง ' + CR.months + ' เดือน' : 'ดึงมาทั้งหมดทุกวัน') +
        ' · ' + CR.rows.length + ' ใบ' + (CR.bg ? ' · กำลังเติมย้อนหลัง…' : '') + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-cr="reload">⟳ โหลดใหม่</button>' +
    '</div>' +
    '<div class="cr-sum">' +
      '<b>' + s.all + '</b> ใบ' +
      '<span class="cr-dot">·</span>รับคืนแล้ว <b class="cr-ok">' + s.back + '</b>' +
      '<span class="cr-dot">·</span>ยังไม่ได้รับคืน <b class="cr-wait">' + s.wait + '</b>' +
      (s.dc ? '<span class="cr-dot">·</span>ผู้ป่วย D/C <b class="cr-dc">' + s.dc + '</b>' : '') +
      (s.canceled ? '<span class="cr-dot">·</span>ยกเลิกใบ <b class="cr-cx">' + s.canceled + '</b>' : '') +
    '</div></div>' +
    '<div class="cr-h2">ยังไม่ได้รับคืนเลย <b class="cr-wait">' + wait.length + '</b> ใบ' +
      (wait.length ? ' <span class="cr-note">(ตั้งแต่ออกใบ · ค้างนานสุดขึ้นก่อน)</span>' : '') + '</div>' +
    crWaitHtml(wait, !CR.months) +
    '<div class="cr-h2">ลงสถานะแล้ว <b class="cr-ok">' + done.length + '</b> ใบ' +
      ' <span class="cr-note">(ล่าสุดขึ้นก่อน' +
      (done.length > CR_DONE_MAX ? ' · แสดง ' + CR_DONE_MAX + ' ใบแรก' : '') + ')</span></div>' +
    crDoneHtml(done);
}

// fresh = ปุ่ม ⟳ กดเอง → ข้ามแคชฝั่ง PharmOne ไปกวาดแชร์ใหม่ (เครื่องอื่นอาจเพิ่งยิงรับคืน)
// quiet = จังหวะเติมย้อนหลัง ไม่ต้องขึ้น "กำลังอ่าน…" ทับของที่โชว์อยู่แล้ว
function crLoad(fresh, months, quiet) {
  if (!(window.pharmoneSide && window.pharmoneSide.report)) {
    CR.err = 'ใบนี้เปิดมาโดยไม่ได้ผ่าน PharmOne';
    crRender();
    return;
  }
  var n = (months == null) ? CR.months : months;      // 0 = ทั้งหมด ห้ามตกไปเป็นค่าเดิม
  if (quiet) CR.bg = true; else { CR.loading = true; CR.err = ''; }
  crRender();
  Promise.resolve().then(function () { return window.pharmoneSide.report(n, fresh); })
    .then(function (res) {
      CR.loading = false;
      CR.bg = false;
      if (!res || !res.ok) {
        // จังหวะเติมล้ม = เก็บของเดือนนี้ที่โชว์อยู่ไว้ ดีกว่าล้างทิ้งให้จอว่าง
        if (!quiet) { CR.err = (res && res.error) || 'ไม่ทราบสาเหตุ'; CR.rows = []; }
        crRender();
        return;
      }
      CR.rows = (res.data && res.data.rows) || [];
      var m = res.data && res.data.months;
      CR.months = (m == null) ? n : m;
      CR.loaded = true;
      crRender();
      if (CR.months !== CR.full) crLoad(false, CR.full, true);
    })
    .catch(function (e) {
      CR.loading = false;
      CR.bg = false;
      if (!quiet) CR.err = e.message;
      crRender();
    });
}

function crToast(msg) {
  if (window.ConsultSidePane && window.ConsultSidePane.toast) window.ConsultSidePane.toast(msg);
}

// แถวที่เพิ่งเปลี่ยนสถานะ: เอาของใหม่จาก main ใส่แทนที่เดิม ไม่ต้องกวาดแชร์ใหม่ทั้งชุด
function crApplyRow(row) {
  if (!row || !row.formNo) return;
  for (var i = 0; i < CR.rows.length; i++) {
    if (CR.rows[i].formNo === row.formNo) { CR.rows[i] = row; return; }
  }
  CR.rows.push(row);
}

// กดช่องสถานะ = เมนู 4 สถานะ (ตัวเดียวกับหน้ารายการของผู้ป่วย — js/consult-table.js)
var CR_STX = {
  row: function (no) { return crRow(no); },
  render: crRender,
  toast: function (m) { crToast(m); },
  apply: function (row) { crApplyRow(row); },
};

function crRow(no) {
  return CR.rows.filter(function (r) { return r.formNo === no; })[0] || null;
}

// เปิดแท็บครั้งแรกค่อยดึง — ไม่ไปถ่วงตอนเปิดใบ
function consultReportShow() {
  if (!CR.day) CR.day = crTodayIso();
  if (!CR.loaded && !CR.loading) crLoad(false, 1); else crRender();
}

function consultReportInit() {
  var box = crEl('pageRep');
  if (!box) return;
  box.addEventListener('click', function (e) {
    // ช่องสถานะอยู่ "ในแถวใบ" จึงต้องจับก่อน data-form ไม่งั้นกดแล้วใบเด้งขึ้นหน้า Consult แทน
    var stx = e.target.closest('[data-stx]');
    if (stx) {
      var row = crRow(stx.getAttribute('data-stx'));
      if (row) cstMenuToggle(stx, row, CR_STX);
      return;
    }
    // กดที่แถวใบ = ดึงใบนั้นขึ้นหน้า Consult · ปุ่มเดินวัน/โหลดใหม่จับก่อน (ปุ่มไม่ได้อยู่ในแถวใบอยู่แล้ว)
    var fv = e.target.closest('[data-form]');
    if (fv && typeof consultOpenForm === 'function') { consultOpenForm(fv.getAttribute('data-form')); return; }
    var b = e.target.closest('[data-cr]');
    if (!b || b.disabled) return;
    var act = b.getAttribute('data-cr');
    if (act === 'prev') { CR.day = crShiftDay(CR.day, -1); crRender(); return; }
    if (act === 'next') { CR.day = crShiftDay(CR.day, 1); crRender(); return; }
    if (act === 'today') { CR.day = crTodayIso(); crRender(); return; }
    if (act === 'reload') { CR.loaded = false; crLoad(true, CR.full); }
  });
  box.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest && e.target.closest('[data-stx]')) return;  // ช่องสถานะยิง click ของมันเองอยู่แล้ว
    var fv = e.target.closest ? e.target.closest('[data-form]') : null;
    if (!fv || typeof consultOpenForm !== 'function') return;
    e.preventDefault();
    consultOpenForm(fv.getAttribute('data-form'));
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    crParseThaiDate, crThaiOf, crTodayIso, crShiftDay, crDaysBetween,
    crDayRows, crSummary, crOutstanding, crDone, crWaitHtml, crDoneHtml, CR_DONE_MAX,
  };
}
