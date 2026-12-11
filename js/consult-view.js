'use strict';

// ── ป๊อปอัป "ดูใบ Consult เก่า" (ผู้ใช้สั่ง 28 พ.ย. 2569) ──
// กดจากแผงประวัติข้างใบ หรือจากหน้ารายงาน แล้วเห็นเนื้อใบทั้งใบโดยไม่ต้องไปเปิด Google Sheet
// อ่านจากสำเนาบนแชร์ (ไฟล์เดียว เร็วมาก) · อ่านอย่างเดียว ไม่แก้ ไม่ทับใบที่กรอกค้างอยู่
// อยากแก้ใบเก่าให้ใช้ปุ่ม "ดึงด้วยเลขฟอร์ม" เหมือนเดิม — ทางนั้นดึง _rev จากชีตมาด้วย บันทึกทับได้ถูกต้อง
// ปิดด้วยปุ่ม/Esc เท่านั้น ไม่ปิดด้วยการคลิกพื้นที่ว่าง (กฎของโปรแกรม)

var CV = { open: false, no: '', rec: null, loading: false, err: '' };

function cvEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cvWhen(iso) {
  var d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + (d.getFullYear() + 543) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

// สถานะใบ 4 แบบ ตัวตัดสินอยู่ที่ js/consult-table.js ที่เดียว (cstStatusOf) ไม่เขียนกฎขึ้นใหม่
function cvBack(rec) {
  var k = cstStatusOf(rec);
  if (k === 'canceled') return '<span class="cv-old">✕ ยกเลิกใบ Consult</span>';
  if (k === 'dc') return '<span class="cv-dc">⊘ ผู้ป่วย D/C ไม่ได้รับคืน</span>';
  // ใบที่ยังไม่มีใครลงสถานะ = ยังไม่ได้รับคืน ไม่ว่าจะมาจากชีตหรือไม่ (ผู้ใช้สั่ง 10 ธ.ค. 2569)
  // ใบยุคก่อน QR ถูกติ๊กรับคืนย้อนหลังไว้แล้ว — ที่เหลือคือใบที่ค้างจริง
  if (k === 'none') return '<span class="cv-wait">● ยังไม่ได้รับใบคืน</span>';
  var who = rec.returnedBy ? ' โดย ' + cvEsc(rec.returnedBy) : '';
  if (rec.returnedBulk) return '<span class="cv-ok">✓ รับใบคืนแล้ว</span> <span class="cv-old">(ยืนยันย้อนหลัง)</span>';
  return '<span class="cv-ok">✓ รับใบคืนแล้ว ' + cvEsc(cvWhen(rec.returnedAt)) + '</span>' + who;
}

// แถวข้อมูล — ไม่มีค่าก็ไม่ต้องขึ้นหัวข้อเปล่า ๆ ให้รก
function cvRow(label, value, cls) {
  var v = String(value == null ? '' : value).trim();
  if (!v) return '';
  return '<div class="cv-row' + (cls ? ' ' + cls : '') + '">' +
    '<div class="cv-lbl">' + cvEsc(label) + '</div>' +
    '<div class="cv-val">' + cvEsc(v).replace(/\n/g, '<br>') + '</div></div>';
}

function cvBodyHtml(rec) {
  if (!rec) return '';
  var who = [rec.name, rec.hn ? 'HN ' + rec.hn : '', rec.age ? rec.age + ' ปี' : '',
    rec.weight ? rec.weight + ' kg' : ''].filter(Boolean).join(' · ');
  var head = [rec.date ? 'วันที่ ' + rec.date : '', rec.ptype, rec.ward].filter(Boolean).join(' · ');
  return '<div class="cv-head">' + cvEsc(head) + '</div>' +
    '<div class="cv-who">' + cvEsc(who) + '</div>' +
    cvRow('เภสัชกรผู้ส่งปรึกษา', rec.pharmacist) +
    '<div class="cv-sep"></div>' +
    cvRow('ความคลาดเคลื่อนทางยา', rec.error) +
    cvRow('กรณีอื่นๆ', rec.otherDetail) +
    cvRow('รายละเอียดอุบัติการณ์', rec.detail, 'cv-long') +
    '<div class="cv-sep"></div>' +
    cvRow('ผลการปรึกษา', rec.result) +
    cvRow('ระบุผลการปรึกษาแพทย์', rec.resultDetail, 'cv-long') +
    cvRow('แพทย์ผู้รับ consult', rec.doctor) +
    '<div class="cv-sep"></div>' +
    '<div class="cv-back">' + cvBack(rec) + '</div>';
}

function cvRender() {
  var box = document.getElementById('consultView');
  if (!box) return;
  box.hidden = !CV.open;
  if (!CV.open) { box.innerHTML = ''; return; }
  var body = CV.loading ? '<div class="cv-load">กำลังอ่านใบจากที่เก็บกลาง…</div>'
    : CV.err ? '<div class="cv-err">เปิดใบไม่ได้: ' + cvEsc(CV.err) + '</div>'
      : CV.rec ? cvBodyHtml(CV.rec)
        : '<div class="cv-err">ไม่พบใบเลข ' + cvEsc(CV.no) + ' ในที่เก็บกลาง</div>';
  box.innerHTML = '<div class="cv-modal">' +
    '<div class="cv-bar"><span>ใบ Consult เลขที่ ' + cvEsc(CV.no) + '</span>' +
    '<button type="button" class="btn btn-ghost btn-sm" data-cv="close">ปิด</button></div>' +
    '<div class="cv-body">' + body + '</div></div>';
}

function consultViewOpen(formNo) {
  var no = String(formNo == null ? '' : formNo).trim();
  if (!no) return;
  CV.open = true;
  CV.no = no;
  CV.rec = null;
  CV.err = '';
  CV.loading = true;
  cvRender();
  if (!(window.pharmoneSide && window.pharmoneSide.form)) {
    CV.loading = false;
    CV.err = 'ใบนี้เปิดมาโดยไม่ได้ผ่าน PharmOne';
    cvRender();
    return;
  }
  Promise.resolve().then(function () { return window.pharmoneSide.form(no); })
    .then(function (res) {
      CV.loading = false;
      if (!res || !res.ok) CV.err = (res && res.error) || 'ไม่ทราบสาเหตุ';
      else CV.rec = res.data || null;
      cvRender();
    })
    .catch(function (e) { CV.loading = false; CV.err = e.message; cvRender(); });
}

function consultViewClose() {
  CV.open = false;
  CV.rec = null;
  cvRender();
}

function consultViewInit() {
  var box = document.getElementById('consultView');
  if (!box) return;
  box.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-cv]') : null;
    if (b && b.getAttribute('data-cv') === 'close') consultViewClose();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && CV.open) consultViewClose();
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cvBodyHtml, cvBack, cvRow, cvWhen };
}
