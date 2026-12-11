'use strict';

// ── กล่องถามก่อนทำสิ่งที่ย้อนกลับไม่ได้ ──
// ใช้ modal ในหน้าเว็บ ไม่ใช่ confirm() ของเบราว์เซอร์: ใน Electron กล่องเนทีฟแย่งโฟกัสจนหน้าต่างค้าง
// ไม่ปิดด้วยการคลิกพื้นที่ว่าง — คนกดพลาดข้างกล่องแล้วงานหายโดยไม่รู้ตัว ต้องกดปุ่มเท่านั้น
// 2 ปุ่มพอ: ยกเลิก + ยืนยัน

var CA = { resolve: null, word: '' };

function caEl() { return document.getElementById('askModal'); }
function caIn() { return document.getElementById('askTypeIn'); }

function caClose(yes) {
  var box = caEl();
  if (box) box.style.display = 'none';
  var done = CA.resolve;
  CA.resolve = null;
  CA.word = '';
  if (done) done(!!yes);
}

// ต้องพิมพ์คำยืนยันให้ตรงก่อน ปุ่มยืนยันถึงกดได้ (กันกดพลาดในสิ่งที่ย้อนยาก)
function caSync() {
  var ok = document.getElementById('askOk');
  if (!ok) return;
  var inp = caIn();
  ok.disabled = !!CA.word && String((inp && inp.value) || '').trim() !== CA.word;
}

function caKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); caClose(false); }     // Esc = ไม่ทับ (ทางที่ปลอดภัยกว่า)
}

// { title, body (HTML), ok, cancel, danger, typed: { word, label } } → Promise<boolean>
// typed = ต้องพิมพ์คำนั้นให้ตรงก่อนถึงกดยืนยันได้ · danger = ปุ่มยืนยันเป็นสีแดง
function consultAsk(opt) {
  var o = opt || {};
  var box = caEl();
  if (!box) return Promise.resolve(false);     // ไม่มีกล่องในหน้านี้ = ไม่ถาม และไม่ทำสิ่งที่ถาม
  caClose(false);
  var ok = document.getElementById('askOk');
  document.getElementById('askTitle').textContent = o.title || 'ยืนยัน';
  document.getElementById('askBody').innerHTML = o.body || '';
  ok.textContent = o.ok || 'ยืนยัน';
  ok.className = 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary');
  document.getElementById('askCancel').textContent = o.cancel || 'ยกเลิก';
  CA.word = (o.typed && o.typed.word) || '';
  var wrap = document.getElementById('askType');
  var inp = caIn();
  if (wrap) wrap.hidden = !CA.word;
  if (inp) inp.value = '';
  if (CA.word) {
    document.getElementById('askTypeLbl').textContent =
      (o.typed && o.typed.label) || ('พิมพ์คำว่า “' + CA.word + '” เพื่อยืนยัน');
  }
  caSync();
  box.style.display = 'flex';
  // มีช่องพิมพ์ = ให้มือไปอยู่ที่ช่อง (ยังกดยืนยันไม่ได้อยู่ดี) · ไม่มี = ปุ่มที่ปลอดภัยกว่าอยู่ใต้มือก่อน
  if (CA.word && inp) inp.focus();
  else document.getElementById('askCancel').focus();
  return new Promise(function (res) { CA.resolve = res; });
}

function caEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

// "เมื่อ 2 นาทีที่แล้ว" — เวลาที่ผ่านมาสำคัญกว่าเวลานาฬิกา
// คนอ่านต้องตัดสินว่า "เขายังนั่งแก้อยู่ไหม" ไม่ใช่ว่าแก้ตอนกี่โมง
function caAgo(iso) {
  var t = Date.parse(iso || '');
  if (!t) return '';
  var s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 10) return 'เมื่อสักครู่นี้เอง';
  if (s < 60) return 'เมื่อสักครู่ (' + s + ' วินาทีที่แล้ว)';
  if (s < 3600) return 'เมื่อ ' + Math.round(s / 60) + ' นาทีที่แล้ว';
  if (s < 86400) return 'เมื่อ ' + Math.round(s / 3600) + ' ชั่วโมงที่แล้ว';
  return 'เมื่อ ' + Math.round(s / 86400) + ' วันก่อน';
}

var CA_FRESH_S = 180;          // แก้ภายในเท่านี้ = ถือว่ายังนั่งทำอยู่ ไม่ใช่ของค้างจากเมื่อวาน

function caFresh(iso) {
  var t = Date.parse(iso || '');
  return !!t && (Date.now() - t) < CA_FRESH_S * 1000;
}

// ช่องในใบ → ชื่อที่คนอ่านรู้เรื่อง (ชื่อช่องดิบอย่าง resultDetail ไม่มีใครรู้ว่าช่องไหน)
var CA_FIELD = {
  date: 'วันที่', ptype: 'ประเภทผู้ป่วย', hn: 'HN', name: 'ชื่อ-สกุล ผู้ป่วย', age: 'อายุ',
  weight: 'น้ำหนัก', ward: 'ตึก', error: 'ความคลาดเคลื่อนทางยา', otherDetail: 'กรณีอื่นๆ ระบุ',
  detail: 'รายละเอียดอุบัติการณ์เพิ่มเติม', pharmacist: 'เภสัชกรผู้ส่งปรึกษา', result: 'ผลการปรึกษา',
  resultDetail: 'ระบุผลการปรึกษาแพทย์', doctor: 'แพทย์ผู้รับ consult',
  // ช่องนี้ไม่มีบนกระดาษ (เจ้าหน้าที่คีย์ในตารางรายงาน) และบันทึกทับไม่ทำให้หาย
  // จึงไม่โผล่ในกล่องนี้ตามปกติ — มีชื่อไว้เพื่อไม่ให้ขึ้นชื่อช่องดิบถ้าวันหนึ่งโผล่มา
  severity: 'ระดับความรุนแรง',
};

// ถามก่อนทับใบที่มีคนแก้ไปหลังจากเราเปิดมา — info มาจาก consult-store.saveConflict
function consultAskOverwrite(info) {
  var o = info || {};
  var who = o.by ? 'โดย ' + caEsc(o.by) : '';
  var when = caAgo(o.at);
  var live = caFresh(o.at);
  var fields = (o.fields || []).map(function (f) { return CA_FIELD[f] || f; });
  var what = fields.length
    ? '<div class="ask-fields">ช่องที่เพิ่งถูกแก้: <b>' + caEsc(fields.join(' · ')) + '</b></div>'
    : '';
  var head = live
    ? 'ใบนี้<b>กำลังถูกแก้อยู่</b> ' + who
    : 'ใบนี้ถูกแก้ไปแล้ว ' + who;
  return consultAsk({
    danger: true,
    title: live ? 'มีคนกำลังแก้ใบนี้อยู่' : 'ใบนี้ถูกแก้ไปหลังจากที่คุณเปิด',
    body: '<div>' + head + ' ' + caEsc(when) + '</div>' + what
      + '<div class="ask-warn">กด “บันทึกทับ” แล้ว<b>ข้อมูลที่เขาเพิ่งแก้จะหายทั้งหมด</b>'
      + ' และถูกแทนด้วยสิ่งที่อยู่บนจอของคุณตอนนี้</div>'
      + '<div class="ask-hint">ถ้าไม่แน่ใจ ให้กดยกเลิก แล้วดึงใบนี้ขึ้นมาใหม่ก่อน</div>',
    ok: 'บันทึกทับ',
    cancel: 'ยกเลิก',
  });
}

function consultAskInit() {
  var box = caEl();
  if (!box) return;
  var inp = caIn();
  if (inp) {
    inp.addEventListener('input', caSync);
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (!document.getElementById('askOk').disabled) caClose(true);
    });
  }
  document.getElementById('askOk').addEventListener('click', function () {
    if (!document.getElementById('askOk').disabled) caClose(true);
  });
  document.getElementById('askCancel').addEventListener('click', function () { caClose(false); });
  document.addEventListener('keydown', function (e) { if (caEl() && caEl().style.display !== 'none') caKey(e); });
}

if (typeof window !== 'undefined') {
  window.ConsultAsk = { ask: consultAsk, overwrite: consultAskOverwrite, ago: caAgo, fresh: caFresh };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', consultAskInit);
  else consultAskInit();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { caAgo, caFresh, CA_FIELD, CA_FRESH_S };
}
