'use strict';

// ── ส่งใบขึ้น Google Sheet เบื้องหลัง (ผู้ใช้เคาะ 29 พ.ย. 2569) ──
// แชร์เป็นต้นฉบับ · ชีตเป็นสำเนาไว้ทำรายงาน FM-PTC-011
// วัดจริง 29 พ.ย. 2569: ไล่ชื่อไฟล์บนแชร์ 820 ใบ 75 ms · อ่าน 1 ใบ 6 ms
//                      ยิง Apps Script ก้อนเล็กสุด 1.6–2.7 วิ · ค้นใบของเดือนนี้ 22.4 วิ
// เลขใบจึงออกจากแชร์ (จองด้วยไฟล์ใน _no/) แล้วพิมพ์ได้เลย ไม่ต้องรอชีต
//
// "ยังไม่ขึ้นชีต" เก็บไว้ในตัวใบเอง (sheetAt ว่าง) ไม่ทำคิวแยกในเครื่อง —
//   คิวในเครื่อง = เครื่องนั้นไม่ได้เปิดอีกเลย ใบก็ไม่ขึ้นชีตตลอดกาล · เก็บในใบ เครื่องไหนเปิดก็ตามส่งให้ได้
//
// ส่งทีละใบเรียงตามเลข: ฝั่ง Apps Script มี LockService อยู่แล้ว ยิงพร้อมกันก็ต้องรอคิวอยู่ดี
// แถมยิงรัวแล้วโดน 'busy' กลับมาเปล่า ๆ

var CS_SWEEP_MS = 90000;        // กวาดใบค้างทุก ๆ เท่าไร (ปกติไม่มีอะไรให้ส่ง — รอบนึงแค่ readdir)
var CS_FIRST_MS = 4000;         // เปิดหน้าใบแล้วรอให้แผงข้างโหลดเสร็จก่อน ค่อยเริ่มกวาด
var CS = { busy: false, wait: 0, blocked: 0, warned: false, timer: 0, swept: false };

function csApi() {
  var a = window.pharmoneSide;
  return (a && a.issue && a.unsent) ? a : null;
}

function csEl(id) { return document.getElementById(id); }

// ป้ายบนแถบบน — ปกติไม่มีอะไรค้างก็ไม่ต้องโชว์ (ผู้ใช้ไม่ชอบของรกบนจอ)
function csBadge() {
  var el = csEl('syncChip');
  if (!el) return;
  var n = CS.wait, b = CS.blocked;
  if (!n && !b) { el.hidden = true; return; }
  el.hidden = false;
  el.className = 'sync-chip' + (b ? ' sc-bad' : '') + (CS.busy ? ' sc-busy' : '');
  el.textContent = b
    ? '⚠ ' + b + ' ใบขึ้นชีตไม่ได้ ต้องแก้เอง'
    : (CS.busy ? 'กำลังส่งขึ้นชีต ' : 'รอขึ้นชีต ') + n + ' ใบ';
  el.title = b
    ? 'เลขใบไปซ้ำกับใบที่มีอยู่แล้วในชีต — ใบยังอยู่ครบในที่เก็บกลาง แต่ต้องออกเลขใหม่ให้'
    : 'ใบอยู่ในที่เก็บกลางเรียบร้อยแล้ว · กดเพื่อส่งขึ้นชีตเดี๋ยวนี้';
}

// 15 ช่องตามสเปก FM-PTC-011 เท่านั้น — ช่องที่ที่เก็บกลางเพิ่มไว้เอง (สถานะรับคืน ฯลฯ) ไม่มีในชีต
var CS_FIELDS = ['formNo', 'date', 'ptype', 'hn', 'name', 'age', 'weight', 'ward',
  'error', 'otherDetail', 'detail', 'pharmacist', 'result', 'resultDetail', 'doctor'];

function csBody(rec) {
  var out = {};
  CS_FIELDS.forEach(function (k) { out[k] = rec[k] == null ? '' : String(rec[k]); });
  // _claim = เลขใบนี้ออกเองจากแชร์ ยังไม่เคยขึ้นชีต → ชีตต้องไม่เอาไปทับแถวที่มีอยู่แล้ว
  if (rec.sheetNew) out._claim = true;
  return out;
}

// ส่ง 1 ใบ · คืน 'ok' | 'taken' | ข้อความ error
function csPushOne(rec) {
  var api = csApi();
  var no = String(rec.formNo || '');
  return window.ConsultApi.post(csBody(rec)).then(function (r) {
    if (r && r.ok) {
      // สคริปต์ชีตรุ่นเก่ายังไม่รู้จัก _claim — ทักครั้งเดียวพอ ไม่ต้องกวนทุกใบ
      if (rec.sheetNew && !r.claim && !CS.warned) {
        CS.warned = true;
        csToast('ส่งขึ้นชีตได้ แต่สคริปต์ในชีตยังเป็นรุ่นเก่า (ยังไม่มีด่านกันเลขซ้ำ) — ควรอัปเดต Code.gs');
      }
      // ส่ง editedAt ที่เห็นตอนหยิบใบไปด้วย — เจ้าหน้าที่แก้ช่องอื่นระหว่างที่ยิงชีต (2.5–56 วิ)
      // ต้องไม่ถูกนับว่า "ขึ้นชีตแล้ว" (ดู markSheetDone ใน consult/consult-store.js)
      return api.sheetDone(no, rec.editedAt).then(function () { return 'ok'; });
    }
    if (r && r.error === 'taken') {
      var who = [r.takenBy, r.takenDate].filter(Boolean).join(' ');
      return api.sheetFail(no, 'เลขใบนี้ในชีตเป็นของใบอื่นแล้ว' + (who ? ' (' + who + ')' : ''), true)
        .then(function () { return 'taken'; });
    }
    var msg = (r && r.error) || 'ไม่ทราบสาเหตุ';
    return api.sheetFail(no, msg, false).then(function () { return msg; });
  }, function (err) {
    return api.sheetFail(no, err.message, false).then(function () { return err.message; });
  });
}

function csToast(msg) {
  if (window.ConsultSidePane && window.ConsultSidePane.toast) window.ConsultSidePane.toast(msg);
}

// กวาดใบที่ยังไม่ขึ้นชีตแล้วส่งทีละใบ · ใบที่ส่งไม่ผ่านรอบนี้ ค้างไว้ให้รอบหน้า
function csSweep(force, months) {
  var api = csApi();
  if (!api || CS.busy) return Promise.resolve();
  if (!(window.CONSULT_CONFIG && window.CONSULT_CONFIG.appsScriptUrl)) return Promise.resolve();
  CS.busy = true;
  csBadge();
  return Promise.resolve().then(function () { return api.unsent(months); }).then(function (res) {
    var rows = (res && res.ok && res.data && res.data.rows) || [];
    CS.wait = (res && res.ok && res.data) ? res.data.total : 0;
    csBadge();
    if (!rows.length) return null;
    var taken = 0;
    // เรียงทีละใบ ไม่ยิงพร้อมกัน — ฝั่ง Apps Script ล็อกทีละรายการอยู่แล้ว
    return rows.reduce(function (p, rec) {
      return p.then(function () {
        return csPushOne(rec).then(function (r) {
          if (r === 'ok') CS.wait = Math.max(0, CS.wait - 1);
          else if (r === 'taken') { taken++; CS.blocked++; }
          csBadge();
        });
      });
    }, Promise.resolve()).then(function () {
      if (taken) {
        csToast(taken + ' ใบขึ้นชีตไม่ได้เพราะเลขใบไปซ้ำกับใบอื่น — ใบยังอยู่ครบในที่เก็บกลาง');
      }
    });
  }).catch(function (err) {
    if (force) csToast('ส่งขึ้นชีตไม่สำเร็จ: ' + err.message);
  }).then(function () {
    CS.busy = false;
    csBadge();
  });
}

// บันทึก/ออกเลขเสร็จแล้วส่งใบนั้นขึ้นชีตทันที (ไม่ต้องรอรอบกวาด) — ล้มก็ไม่เป็นไร รอบกวาดตามเก็บ
function csPushNow(rec) {
  if (!csApi() || !rec || !rec.formNo) return Promise.resolve();
  CS.wait++;
  csBadge();
  return csPushOne(rec).then(function (r) {
    if (r === 'ok') CS.wait = Math.max(0, CS.wait - 1);
    else if (r === 'taken') {
      CS.blocked++;
      CS.wait = Math.max(0, CS.wait - 1);
      csToast('ใบ ' + rec.formNo + ' ขึ้นชีตไม่ได้ เลขใบไปซ้ำกับใบอื่น — ใบยังอยู่ครบในที่เก็บกลาง');
    }
    csBadge();
    return r;
  });
}

function consultSyncInit() {
  var chip = csEl('syncChip');
  if (chip) chip.addEventListener('click', function () { csSweep(true, 0); });
  if (!csApi()) return;                       // เปิดเว็บเดี่ยว ๆ = ไม่มีแชร์ ใช้ทางเดิม (ยิงชีตตรง)
  // รอบแรกกวาด "ทั้งโฟลเดอร์" (months = 0) — ใบที่ส่งไม่ผ่านนานเกิน 2 เดือนต้องไม่หลุดไปเฉย ๆ
  // รอบถัดไปกวาดแค่ 2 เดือน (เร็วกว่ามาก) เพราะของที่ค้างจริงถูกเก็บไปตั้งแต่รอบแรกแล้ว
  CS.timer = setTimeout(function tick() {
    csSweep(false, CS.swept ? undefined : 0);
    CS.swept = true;
    CS.timer = setTimeout(tick, CS_SWEEP_MS);
  }, CS_FIRST_MS);
}

window.ConsultSync = { push: csPushNow, sweep: csSweep, state: CS, body: csBody };

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', consultSyncInit);
  else consultSyncInit();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { csBody, CS_FIELDS };
}
