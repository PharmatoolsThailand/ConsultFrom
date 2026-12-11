'use strict';

// ── ดึงใบ Consult เก่าขึ้นมาแก้ที่หน้า Consult (ผู้ใช้สั่ง 28 พ.ย. 2569) ──
// กดแถวในประวัติข้างใบ หรือแถวในหน้ารายงาน = ใบนั้นขึ้นหน้า Consult เลย เพื่อเติมผลการปรึกษาที่หอเขียนกลับมา
//
// 2 จังหวะ: สำเนาบนแชร์ขึ้นก่อน (ไฟล์เดียว ทันใจ) → แถวจริงจากชีตตามมาทับ พร้อม _rev
// ต้องได้ _rev ก่อนบันทึก: ชีตตรวจการแก้ชนกันด้วย _rev เท่านั้น (ดู doPost ใน apps-script/Code.gs)
// ส่ง _rev ว่างไป = server เขียนทับงานของคนอื่นเงียบ ๆ จึงล็อกปุ่มบันทึก/พิมพ์ไว้จนได้ _rev
//
// ไม่แตะใบที่กรอกค้างอยู่โดยไม่ถาม — ถามบนแถบ ไม่ใช้กล่องของระบบ (alert/confirm ทำช่องกรอกพิมพ์ไม่ได้)

// สำเนาบนแชร์กับแถวในชีตมาถึงคนละเวลา และล้มได้คนละแบบ — เก็บผลของทั้งคู่ไว้แล้วค่อยตัดสินทีเดียว
// (รอบแรกเขียนให้ "ใครมาก่อนตัดสินเลย" แล้วพบว่า ชีตล้ม = สำเนาไม่ได้ขึ้นใบ และ ชีตไม่มีแถว = ตัดสินก่อนรู้ว่ามีสำเนา)
var CO = { seq: 0, no: '', shared: null, sharedDone: false, sheet: null, sheetDone: false,
  sheetErr: '', sheetApplied: false, final: false, snap: null, state: '' };

var CO_FIELDS = ['date', 'ptype', 'hn', 'name', 'age', 'weight', 'ward', 'error', 'otherDetail',
  'detail', 'pharmacist', 'result', 'resultDetail', 'doctor'];

function coEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// เทียบค่าช่องเดียวกันจาก 2 ที่ (สำเนาบนแชร์ vs แถวในชีต)
// Sheets ตัด 0 นำหน้า HN (000090842 → 90842) และคืนเลขมาเป็นตัวเลข — เทียบดิบ ๆ ทุกใบจะดู "ต่างกัน" หมด
function coNorm(k, v) {
  var s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (k === 'hn') return s.replace(/\D/g, '').replace(/^0+/, '');
  if (k === 'age' || k === 'weight') {
    var d = s.replace(/[^\d.]/g, '');          // ตัดหน่วย "ปี"/"kg" ออกก่อน
    var n = parseFloat(d);                      // 62.50 กับ 62.5 = น้ำหนักเดียวกัน
    return isNaN(n) ? d : String(n);
  }
  return s;
}

function coSame(a, b) {
  if (!a || !b) return false;
  for (var i = 0; i < CO_FIELDS.length; i++) {
    var k = CO_FIELDS[i];
    if (coNorm(k, a[k]) !== coNorm(k, b[k])) return false;
  }
  return true;
}

// มีของที่ยังไม่บันทึกอยู่บนใบไหม (วันที่/ประเภทผู้ป่วยไม่นับ — โปรแกรมเติมให้เองตอนเปิดใบเปล่า)
function coHasWork(v) {
  if (!v) return false;
  for (var i = 0; i < CO_FIELDS.length; i++) {
    var k = CO_FIELDS[i];
    if (k !== 'date' && k !== 'ptype' && coNorm(k, v[k]) !== '') return true;
  }
  return false;
}

var CO_BTN = '<button type="button" class="ob-b" data-co="';

// ข้อความบนแถบของแต่ละสถานะ — ทุกสถานะต้องบอกให้ครบว่า "บันทึกได้/ไม่ได้" และเพราะอะไร
function coBarHtml(state, no, extra) {
  var n = '<b>' + coEsc(no) + '</b>';
  if (state === 'ask') {
    return '<span>⚠ ใบที่กรอกค้างอยู่จะถูกแทนด้วยใบเลขที่ ' + n + ' — ของที่ยังไม่บันทึกจะหาย</span>' +
      CO_BTN + 'go">เปิดใบ ' + coEsc(no) + '</button>' + CO_BTN + 'cancel">ยกเลิก</button>';
  }
  if (state === 'load') {
    return '<span>⏳ เปิดใบเลขที่ ' + n + ' · กำลังตรวจกับชีตว่าเป็นข้อมูลล่าสุด — ' +
      'แก้ได้เลย แต่ยังบันทึกไม่ได้จนตรวจเสร็จ</span>';
  }
  if (state === 'ready') {
    // ชื่อผู้ป่วยบนแถบ (ผู้ใช้สั่ง 29 พ.ย. 2569) — เลขใบอย่างเดียวดูไม่ออกว่ากำลังแก้ใบของใคร
    var who = extra ? ' · <b>' + coEsc(extra) + '</b>' : '';
    return '<span>✎ กำลังแก้ใบเลขที่ ' + n + who + ' · กด “บันทึก” หลังจากแก้ไขเสร็จสิ้น</span>' +
      CO_BTN + 'hide">ปิดข้อความ</button>';
  }
  if (state === 'kept') {
    return '<span>⚠ กำลังแก้ใบเลขที่ ' + n + ' ด้วยข้อความที่พิมพ์ไว้ — บันทึกแล้วจะทับข้อมูลที่อยู่ในชีต</span>' +
      CO_BTN + 'use">ใช้ข้อมูลจากชีตแทน</button>';
  }
  if (state === 'new') {
    return '<span>⚠ ใบเลขที่ ' + n + ' ไม่มีอยู่ในชีต (มีแต่สำเนาที่ส่วนกลาง) — ' +
      'บันทึกแล้วจะเขียนใบนี้ลงชีตใหม่ด้วยเลขเดิม</span>' + CO_BTN + 'hide">ปิดข้อความ</button>';
  }
  if (state === 'diff') {
    return '<span>⚠ ใบเลขที่ ' + n + ' ในชีตไม่เหมือนสำเนาที่แสดงไว้ และคุณพิมพ์แก้ไปแล้ว — เลือกว่าจะใช้อันไหน</span>' +
      CO_BTN + 'use">ใช้ข้อมูลจากชีต (ทิ้งที่พิมพ์)</button>' +
      CO_BTN + 'keep">เก็บที่พิมพ์ไว้ (ทับของในชีต)</button>';
  }
  if (state === 'err') {
    return '<span>⚠ ใบเลขที่ ' + n + ': ตรวจกับชีตไม่สำเร็จ — ' + coEsc(extra) +
      ' · ยังบันทึกไม่ได้ เพราะอาจทับงานของคนอื่น</span>' + CO_BTN + 'retry">ลองอีกครั้ง</button>';
  }
  if (state === 'gone') {
    return '<span>⚠ ไม่พบใบเลขที่ ' + n + ' ทั้งในชีตและที่เก็บกลาง</span>' + CO_BTN + 'hide">ปิดข้อความ</button>';
  }
  return '';
}

function coForm() { return window.ConsultForm; }
function coVals() { return coForm() ? coForm().collect() : null; }

function coLock(on) {
  ['btnSave', 'btnPrint'].forEach(function (id) {
    var b = document.getElementById(id);
    if (b) b.disabled = !!on;
  });
}

function coName() {
  var f = coForm();
  try { return (f && f.collect().name) || ''; } catch (e) { return ''; }
}

function coSet(state, lock, extra) {
  CO.state = state;
  coLock(lock);
  var box = document.getElementById('openBar');
  if (!box) return;
  box.hidden = !state;
  box.className = 'open-bar no-print' + (state ? ' ob-' + state : '');
  box.innerHTML = state ? coBarHtml(state, CO.no, extra) : '';
}

// ใบที่เปิดอยู่ถูกพิมพ์แก้ไปจากตอนโหลดไหม (ไม่มีอะไรโหลดอยู่ = ดูว่ามีของบนใบหรือเปล่า)
function coDirty() {
  var v = coVals();
  return CO.snap ? !coSame(v, CO.snap) : coHasWork(v);
}

function coApply(rec, rev) {
  var row = { formNo: CO.no, _rev: rev || '' };
  CO_FIELDS.forEach(function (k) { row[k] = rec[k] == null ? '' : String(rec[k]); });
  // ชีตตัด 0 นำหน้า HN ทิ้ง (000134448 → 134448) — สำเนาบนแชร์เก็บรูปแบบเต็มของ รพ. ไว้
  // เป็นเลขเดียวกันก็ใช้อันที่เต็มกว่า ไม่งั้นใบที่พิมพ์ออกไปมี HN ผิดรูปแบบ
  var sh = CO.shared;
  if (sh && sh.hn && coNorm('hn', sh.hn) === coNorm('hn', row.hn) && String(sh.hn).length > row.hn.length) {
    row.hn = String(sh.hn);
  }
  coForm().apply(row);
  // AN ของใบนั้นอยู่ในสำเนาบนแชร์เท่านั้น (ชีตไม่มีคอลัมน์ AN) — แถวจากชีตจึงห้ามมาล้างทิ้ง
  if (coForm().setAn) coForm().setAn((CO.shared && CO.shared.an) || rec.an || '');
  // คำเตือนของใบที่ prefill มาตอนเปิดหน้า (เช่น ชื่อตึกไม่ตรงรายการ) ไม่เกี่ยวกับใบเก่าที่เพิ่งดึงมา
  var pb = document.getElementById('prefillBar');
  if (pb) pb.hidden = true;
  // ชื่อยาวต้องย่อฟอนต์ให้อยู่บรรทัดเดียว (ตัวย่ออยู่ที่ ui-handler ผูกกับ event 'input')
  var nm = document.querySelector('[data-name-field]');
  if (nm) nm.dispatchEvent(new Event('input', { bubbles: true }));
  CO.snap = coVals();
}

// แชร์เป็นต้นฉบับ ชีตเป็นสำเนารายงาน (ผู้ใช้เคาะ 29 พ.ย. 2569)
// โหมดนี้ห้ามเอาแถวในชีตมาทับสำเนาบนแชร์ — ชีตอาจยังตามไม่ทัน (ส่งขึ้นเบื้องหลัง) ของใหม่จะหาย
// และไม่ต้องรอ _rev จากชีตอีกแล้ว เพราะบันทึกลงแชร์ตรง ๆ ไม่ได้ไปแย่งแถวกับใคร
function coShareFirst() {
  var a = window.pharmoneSide;
  return !!(a && a.issue && a.form);
}

// สำเนาบนแชร์: ขึ้นให้เห็นก่อน ไม่มี _rev จึงยังบันทึกไม่ได้
function coShared(no, seq) {
  if (!(window.pharmoneSide && window.pharmoneSide.form)) { coSharedDone(seq, null); return; }
  Promise.resolve().then(function () { return window.pharmoneSide.form(no); })
    .then(function (res) { coSharedDone(seq, (res && res.ok && res.data) ? res.data : null); })
    .catch(function () { coSharedDone(seq, null); });   // อ่านสำเนาไม่ได้ก็ยังมีชีตเป็นตัวจริง
}

function coSharedDone(seq, rec) {
  if (seq !== CO.seq) return;
  CO.sharedDone = true;
  CO.shared = rec;
  // จำไว้ว่าตอนดึงใบนี้มา สำเนาในที่เก็บกลางเป็นรุ่นไหน — ตอนกดบันทึกจะได้รู้ว่ามีใครแก้แซงหรือยัง
  // (เจ้าหน้าที่แก้ทีละช่องจากตารางรายงานได้ตลอดเวลา ดู consult-store.saveConflict)
  if (coForm().setBase) coForm().setBase((rec && rec.stamp) || '');
  // ชีตเอาของจริงขึ้นใบไปแล้ว = ห้ามเอาสำเนาที่มาช้าทับ · ชีตล้ม/ไม่มีแถว = สำเนานี่แหละที่ต้องให้เห็น
  if (rec && !CO.sheetApplied) coApply(rec, '');
  if (CO.share1) {                      // แชร์เป็นต้นฉบับ = รู้ผลครบแล้วตั้งแต่ตรงนี้ ไม่มีใครตามมาทีหลัง
    CO.final = true;
    coSet(rec ? 'ready' : 'gone', false, coName());
    // ใบของผู้ป่วยรายอื่น = แผงข้างต้องเปลี่ยนตามไปด้วย (ผู้ใช้สั่ง 29 พ.ย. 2569)
    // main ย้ายผู้ป่วยของหน้าต่างให้แล้วตอนอ่านสำเนา (consult:form) ที่นี่แค่สั่งโหลดใหม่
    if (rec && window.ConsultSidePane && window.ConsultSidePane.reload) window.ConsultSidePane.reload();
    return;
  }
  coSettle();
}

function coSheet(no, seq) {
  if (!(window.ConsultApi && window.ConsultApi.get)) { coSheetDone(seq, null, 'หน้านี้ไม่มีตัวต่อกับชีต'); return; }
  window.ConsultApi.get('?action=get&formNo=' + encodeURIComponent(no)).then(function (r) {
    if (r && r.ok && r.row) { coSheetDone(seq, r.row, ''); return; }
    var msg = (r && r.error) || 'ไม่ทราบสาเหตุ';
    coSheetDone(seq, null, /ไม่พบเลขฟอร์ม/.test(msg) ? '' : msg);   // ไม่พบ = ไม่ใช่ error
  }, function (e) { coSheetDone(seq, null, e.message || 'ไม่ทราบสาเหตุ'); });
}

function coSheetDone(seq, row, err) {
  if (seq !== CO.seq) return;
  CO.sheetDone = true;
  CO.sheet = row;
  CO.sheetErr = err || '';
  coSettle();
}

// ตัดสินสถานะเมื่อรู้ผลพอจะตัดสิน — เรียกได้หลายครั้ง ตัดสินแล้วไม่กลับไปแก้ (CO.final)
function coSettle() {
  if (CO.final || !CO.sheetDone) return;
  if (CO.sheetErr) { CO.final = true; coSet('err', true, CO.sheetErr); return; }
  if (!CO.sheet) {
    if (!CO.sharedDone) return;        // ยังไม่รู้ว่ามีสำเนาไหม = ยังบอกไม่ได้ว่า "ไม่มีในชีต" หรือ "ไม่มีเลย"
    CO.final = true;
    coSet(CO.shared ? 'new' : 'gone', false);
    return;
  }
  // ไม่ได้พิมพ์อะไรระหว่างรอ = เอาของจริงจากชีตขึ้นใบได้เลย
  if (!coDirty()) {
    CO.final = true;
    CO.sheetApplied = true;
    coApply(CO.sheet, CO.sheet._rev);
    coSet('ready', false, coName());
    return;
  }
  if (!CO.sharedDone) return;          // พิมพ์แก้ไปแล้ว — รอสำเนามาเทียบก่อน จะได้ไม่ทักผิด
  CO.final = true;
  if (CO.shared && coSame(CO.shared, CO.sheet)) {   // ชีตเหมือนที่โชว์อยู่ = เอาแค่ _rev ไม่ทับที่พิมพ์
    coForm().setRev(CO.sheet._rev);
    CO.snap = coVals();
    coSet('ready', false, coName());
    return;
  }
  coSet('diff', true);
}

function coStart(no) {
  var seq = ++CO.seq;
  CO.no = no;
  CO.shared = null;
  CO.sharedDone = false;
  CO.sheet = null;
  CO.sheetDone = false;
  CO.sheetErr = '';
  CO.sheetApplied = false;
  CO.final = false;
  CO.share1 = coShareFirst();
  CO.snap = coVals();
  coSet(CO.share1 ? '' : 'load', true);
  coShared(no, seq);
  if (!CO.share1) coSheet(no, seq);
}

function consultOpenForm(formNo) {
  var no = String(formNo == null ? '' : formNo).trim();
  if (!no || !coForm()) return;
  if (typeof consultShowTab === 'function') consultShowTab('form');
  // หน้าแรกของหน้าต่างเป็นตารางใบ — ใบที่สั่งเปิด (ยิง QR/กดใบในหน้ารายงาน) ต้องสลับไปที่กระดาษให้เอง
  if (window.ConsultList) window.ConsultList.show('form');
  if (no === String(coForm().getFormNo() || '')) return;     // ใบนี้อยู่บนจอแล้ว
  if (coDirty()) { CO.no = no; coSet('ask', false); return; }
  coStart(no);
}

// ใบถูกเปลี่ยนด้วยทางอื่น (กดล้าง / ดึงด้วยเลขฟอร์ม) = เลิกรอชีตของใบเดิม
function coCancel() {
  CO.seq++;
  CO.final = true;
  CO.shared = null;
  CO.sheet = null;
  CO.snap = coVals();
  coSet('', false);
}

function coAct(act) {
  if (act === 'go') { coStart(CO.no); return; }
  if (act === 'cancel' || act === 'hide') { coSet('', CO.state === 'load'); return; }
  if (act === 'retry') {
    CO.final = false;
    CO.sheetDone = false;
    CO.sheetErr = '';
    coSet('load', true);
    coSheet(CO.no, ++CO.seq);
    return;
  }
  if (act === 'use' && CO.sheet) { coApply(CO.sheet, CO.sheet._rev); coSet('ready', false, coName()); return; }
  if (act === 'keep' && CO.sheet) {
    coForm().setRev(CO.sheet._rev);
    CO.snap = coVals();
    coSet('kept', false);
  }
}

function consultOpenInit() {
  // ของที่ prefill.js เติมไว้ตอนเปิดหน้า (ผู้ป่วยที่ PharmOne ส่งมา) ยังไม่ใช่ "งานที่พิมพ์ค้าง"
  // ตั้งเป็นจุดอ้างอิงไว้เลย — กดใบในประวัติทั้งที่ไม่ได้พิมพ์อะไร จะได้ไม่ต้องตอบคำถามก่อน
  CO.snap = coVals();
  var box = document.getElementById('openBar');
  if (box) {
    box.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-co]') : null;
      if (b) coAct(b.getAttribute('data-co'));
    });
  }
  document.addEventListener('consult:cleared', coCancel);
  document.addEventListener('consult:loaded', coCancel);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { coNorm, coSame, coHasWork, coBarHtml, CO_FIELDS };
}
