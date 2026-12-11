'use strict';

// ── หน้าแรกของหน้าต่างใบ Consult (ผู้ใช้สั่ง 10 ธ.ค. 2569) ──
// เปิดหน้าต่างมาถึง = ตารางใบ Consult ของผู้ป่วยรายนั้น ไม่ใช่ใบเปล่ารอกรอก
//   กดแถว = เปิดใบนั้นขึ้นมาแก้/พิมพ์ซ้ำ · ปุ่ม + = สร้างใบใหม่ (เลือกชนิดใบ)
// เปิดใบเปล่า (ไม่ได้เลือกผู้ป่วยบนแถบหลัก) = ใบของห้องยาทั้งหมดของวันนี้
// เปิดเว็บเดี่ยว ๆ นอก PharmOne = ไม่มีที่เก็บกลางให้อ่าน ข้ามหน้านี้ไปที่ใบเปล่าเหมือนเดิม
//
// แถวในตารางรูปเดียวกับหน้า "รายการ Consult ของผู้ป่วยทั้งหมด" (reportRow ฝั่ง main)
// คอลัมน์/ช่องสถานะ/ชนิดใบ จึงอยู่ที่ js/consult-table.js ที่เดียว (cstTableHtml) ไม่เขียนขึ้นใหม่อีกชุด

var CL = {
  view: 'list',        // list = ตารางใบ · form = กระดาษใบ
  scope: '',           // patient = ใบของผู้ป่วยรายนี้ · today = ใบของห้องยาวันนี้
  rows: [], more: 0, visit: null, patient: null,
  filter: 'all',       // all | visit | ipd | opd
  loading: false, err: '', menu: false,
};

function clEl(id) { return document.getElementById(id); }
function clApi() { var a = window.pharmoneSide; return (a && a.report) ? a : null; }
function clForm() { return window.ConsultForm || null; }

// ประเภทผู้ป่วยบนใบพิมพ์เอง/ติ๊กเอง — ตัดสินจากคำว่า "ใน"/"นอก" เหมือน ckPtype ของหน้ารายงานผล
// ใบที่ไม่ได้ติ๊กประเภทไม่อยู่ในทั้งสองกลุ่ม (ห้ามเดาให้)
function clPtype(r) {
  var p = String((r && r.ptype) || '');
  if (p.indexOf('ใน') >= 0) return 'ipd';
  if (p.indexOf('นอก') >= 0) return 'opd';
  return '';
}

// เรียงใหม่สุดก่อน: วันที่บนใบก่อน แล้วค่อยเลขใบ (วันเดียวกันหลายใบ)
// อ่านวันที่ไม่ออกไปอยู่ท้ายสุด ไม่ใช่ปนอยู่กลางรายการ
function clSort(rows) {
  return (rows || []).slice().sort(function (a, b) {
    var da = crParseThaiDate(a.date), db = crParseThaiDate(b.date);
    if (da !== db) {
      if (!da) return 1;
      if (!db) return -1;
      return da < db ? 1 : -1;
    }
    return consultNoDesc(a.formNo, b.formNo);
  });
}

function clPass(r, filter) {
  if (filter === 'visit') return !!r.visit;
  if (filter === 'ipd') return clPtype(r) === 'ipd';
  if (filter === 'opd') return clPtype(r) === 'opd';
  return true;
}

function clCount(rows, filter) {
  return (rows || []).filter(function (r) { return clPass(r, filter); }).length;
}

// ── หัวหน้าแรก ──
// ตัวตนผู้ป่วย + แพ้ยา + CrCl: ของที่ต้องเห็นก่อนตัดสินใจว่าจะเปิดใบไหน/เขียนใบใหม่
// อ่านจากก้อนเดียวกับแผงข้าง (ไม่ยิง HosXP เพิ่ม) — ไม่มีก้อน = หัวเป็นของห้องยาวันนี้
function clHeadHtml() {
  if (CL.scope !== 'patient') {
    return '<div class="cl-head cl-head-day"><div class="cl-h-name">ใบ Consult ของห้องยา วันนี้</div>' +
      '<div class="cl-h-sub">' + crEsc(crThaiOf(crTodayIso())) +
      ' · หน้าต่างนี้เปิดมาโดยไม่ได้เลือกผู้ป่วย จึงไม่มีแผงข้อมูลผู้ป่วย</div></div>';
  }
  var b = CL.patient || {};
  var p = b.patient || {};
  var id = ['HN ' + (p.hn || '—')];
  if (p.an) id.push('AN ' + p.an);
  if (p.ptype) id.push(p.ptype);
  if (p.ward) id.push(p.ward);
  var who = [p.sexText || '', p.age ? p.age + ' ปี' : '', p.weight ? p.weight + ' kg' : '']
    .filter(Boolean).join(' · ');
  var alg = (b.allergy && b.allergy.rows) || [];
  // "ไม่มีบันทึก" ไม่เท่ากับ "ไม่แพ้" — เขียนแทนกันไม่ได้
  var algHtml = alg.length
    ? '<span class="cl-alg">⚠ แพ้ ' + alg.length + ': ' + crEsc(alg.map(function (a) {
      return a.agent;
    }).join(' · ')) + '</span>'
    : '<span class="cl-alg cl-alg-no">แพ้ยา: ไม่มีบันทึกใน HosXP</span>';
  var c = b.crcl || {};
  var crcl = c.value == null
    ? '<span class="cl-crcl cl-crcl-no" title="' + crEsc(c.why || '') + '">CrCl —</span>'
    : '<span class="cl-crcl" title="' + crEsc(['Cr ' + (c.scr == null ? '—' : c.scr),
      c.at ? 'เมื่อ ' + c.at : '', c.stage].filter(Boolean).join(' · ')) + '">CrCl ' +
      crEsc(String(c.value)) + '</span>';
  return '<div class="cl-head">' +
    '<div class="cl-h-id">' +
      '<div class="cl-h-name">' + crEsc(p.name || '—') +
        (who ? '<span class="cl-h-who">' + crEsc(who) + '</span>' : '') + '</div>' +
      '<div class="cl-h-sub">' + crEsc(id.join(' · ')) + '</div>' +
    '</div>' +
    '<div class="cl-h-risk">' + algHtml + crcl + '</div>' +
  '</div>';
}

// ── ปุ่มกรอง ──
// ปุ่ม "Visit นี้" ขึ้นเฉพาะตอนมีการนอนให้แยก — ไม่มีแล้วยังขึ้นปุ่มที่กดได้ 0 ใบคือหลอกตา
function clFiltersHtml() {
  var v = CL.visit || {};
  var btn = function (k, t, n, tip) {
    return '<button type="button" class="cl-fb' + (CL.filter === k ? ' on' : '') + '"' +
      ' data-clf="' + k + '"' + (tip ? ' title="' + crEsc(tip) + '"' : '') + '>' +
      crEsc(t) + '<span class="cl-fb-n">' + n + '</span></button>';
  };
  var out = btn('all', 'ทั้งหมด', CL.rows.length, 'ใบทุกใบที่อยู่ในที่เก็บกลาง');
  if (CL.scope === 'patient' && v.an && clCount(CL.rows, 'visit')) {
    out += btn('visit', v.open ? 'Visit นี้' : 'Visit ล่าสุด', clCount(CL.rows, 'visit'),
      'ใบของการนอน AN ' + v.an + (v.span ? ' (' + v.span + ')' : ''));
  }
  out += btn('ipd', 'ผู้ป่วยใน', clCount(CL.rows, 'ipd'));
  out += btn('opd', 'ผู้ป่วยนอก', clCount(CL.rows, 'opd'),
    'ใบที่ไม่ได้ติ๊กประเภทบนกระดาษจะไม่อยู่ในทั้งผู้ป่วยในและผู้ป่วยนอก');
  return '<div class="cl-filters">' + out +
    '<span class="cl-sp"></span>' +
    '<button type="button" class="btn btn-ghost btn-sm" data-clf="reload" title="อ่านใบจากที่เก็บกลางใหม่">⟳ โหลดใหม่</button>' +
    '<span id="clNewWrap" class="cl-new">' +
      '<button type="button" id="btnNew" class="btn btn-primary btn-sm" aria-haspopup="true"' +
      ' aria-expanded="' + (CL.menu ? 'true' : 'false') + '"' +
      ' title="สร้างใบใหม่ของผู้ป่วยรายนี้ — เลือกชนิดใบ">+ สร้างใบ Consult</button>' +
      '<div id="clMenu" class="cl-menu"' + (CL.menu ? '' : ' hidden') + '>' + clMenuHtml() + '</div>' +
    '</span>' +
  '</div>';
}

var CL_TIP = 'กดเพื่อเปิดใบนี้ขึ้นมาแก้ / พิมพ์ซ้ำ';

function clTableHtml(rows) {
  if (!rows.length) {
    return '<div class="cl-none">' + (CL.rows.length
      ? 'ไม่มีใบที่ตรงกับตัวกรองนี้'
      : (CL.scope === 'patient'
        ? 'ยังไม่มีใบ Consult ของผู้ป่วยรายนี้ในที่เก็บกลาง<br>' +
          '<span class="cl-none-s">(เก็บสำเนาตั้งแต่รุ่นนี้เป็นต้นไป ใบก่อนหน้าดูที่ Google Sheet)</span>'
        : 'วันนี้ยังไม่มีใบที่บันทึกไว้')) + '</div>';
  }
  return '<div class="cl-twrap">' + cstTableHtml(rows.map(function (r) {
    return { r: r, cls: r.visit ? 'cl-vs' : '', tip: CL_TIP };
  })) + '</div>';
}

function clMenuHtml() {
  return CL_FORMS.map(function (f) {
    return '<button type="button" class="cl-mi" data-clnew="' + f.id + '">' +
      '<span class="cl-mi-n">' + crEsc(f.name) + '</span>' +
      '<span class="cl-mi-c">' + crEsc(f.code) + '</span></button>';
  }).join('');
}

function clRender() {
  var box = clEl('pageList');
  if (!box) return;
  if (CL.loading && !CL.rows.length) {
    box.innerHTML = clHeadHtml() + '<div class="cl-load">กำลังอ่านใบจากที่เก็บกลาง…</div>';
    return;
  }
  if (CL.err) {
    box.innerHTML = clHeadHtml() + '<div class="cl-err">เปิดรายการใบไม่ได้: ' + crEsc(CL.err) +
      ' <button type="button" class="btn btn-ghost btn-sm" data-clf="reload">ลองใหม่</button></div>';
    return;
  }
  var rows = clSort(CL.rows).filter(function (r) { return clPass(r, CL.filter); });
  box.innerHTML = clHeadHtml() + clFiltersHtml() + clTableHtml(rows) +
    (CL.more ? '<div class="cl-note">และอีก ' + CL.more + ' ใบที่ไม่ได้ส่งมาแสดง</div>' : '');
}

// ── ข้อมูล ──
// ผู้ป่วยผูกกับหน้าต่าง = ใบของรายนั้น (มาพร้อมก้อนของแผงข้าง ไม่ยิง HosXP ซ้ำ)
function clTakeBundle(b) {
  if (!b) return;
  CL.scope = 'patient';
  CL.patient = b;
  var h = b.history || { rows: [], more: 0 };
  CL.rows = h.rows || [];
  CL.more = h.more || 0;
  CL.visit = h.visit || null;
  CL.loading = false;
  CL.err = '';
  clRender();
}

// ไม่มีผู้ป่วย = ใบของห้องยาวันนี้ (ผู้ใช้เลือก 10 ธ.ค. 2569) — ดึงย้อนหลัง 1 เดือนแล้วกรองวันนี้
function clLoadToday(fresh) {
  var api = clApi();
  if (!api) return;
  CL.scope = 'today';
  CL.loading = true;
  CL.err = '';
  clRender();
  Promise.resolve().then(function () { return api.report(1, !!fresh); }).then(function (res) {
    CL.loading = false;
    if (!res || !res.ok) { CL.err = (res && res.error) || 'ไม่ทราบสาเหตุ'; clRender(); return; }
    var today = crTodayIso();
    CL.rows = ((res.data && res.data.rows) || []).filter(function (r) {
      return crParseThaiDate(r.date) === today;
    });
    CL.more = 0;
    CL.visit = null;
    clRender();
  }, function (e) { CL.loading = false; CL.err = e.message; clRender(); });
}

function clReload() {
  if (CL.scope === 'patient') {
    CL.loading = true;
    clRender();
    if (window.ConsultSidePane && window.ConsultSidePane.reload) window.ConsultSidePane.reload();
    return;
  }
  clLoadToday(true);
}

// ── สลับหน้า ──
// หน้าหลัก = ตารางใบ + แท็บสลับหน้า · ในใบ = กระดาษ + แถบของใบ (ปุ่มบันทึก/พิมพ์/ล้าง + ทางกลับ)
// แท็บรายงาน/ตั้งค่าไม่ขึ้นตอนอยู่ในใบ — ของพวกนั้นเป็นงานของหน้าหลัก (ผู้ใช้สั่ง 10 ธ.ค. 2569)
function clShow(view) {
  CL.view = view === 'form' ? 'form' : 'list';
  var onList = CL.view === 'list';
  document.body.classList.toggle('cl-list', onList);
  var box = clEl('pageList');
  if (box) box.hidden = !onList;
  var back = clEl('btnBackList');
  // ไม่มีสะพาน = ไม่มีหน้าแรกให้กลับไป (เปิดเว็บเดี่ยว ๆ)
  if (back) back.hidden = onList || !clApi();
  if (!onList) CL.menu = false;
  // มีแท็บ (เปิดจาก PharmOne) = ให้ consult-set.js จัดแถบให้ เพราะต้องดูแท็บที่กำลังเปิดอยู่ด้วย
  if (typeof window.consultSyncBars === 'function') window.consultSyncBars();
  else { var fb = clEl('formBar'); if (fb) fb.hidden = onList; }
  if (onList) clRender();
}

function clMenu(on) {
  CL.menu = !!on;
  var m = clEl('clMenu');
  var b = clEl('btnNew');
  if (m) m.hidden = !CL.menu;
  if (b) b.setAttribute('aria-expanded', CL.menu ? 'true' : 'false');
}

function clOpen(no) {
  if (typeof consultOpenForm !== 'function') return;
  clShow('form');
  consultOpenForm(no);
}

// ใบใหม่: ล้างของเดิมบนจอ แล้วเติมหัวใบของผู้ป่วยรายนี้ด้วยตัวเติมชุดเดียวกับที่ PharmOne ส่งเข้ามา
function clNew(id) {
  var cf = clForm();
  var pf = window.ConsultPrefill;
  if (!cf || !CL_FORMS.some(function (f) { return f.id === id; })) return;
  clMenu(false);
  clShow('form');
  var seed = pf ? pf.head(pf.payload()) : {};
  if (CL.scope === 'patient' && CL.patient && CL.patient.patient) {
    // ผู้ป่วยที่แผงข้างกำลังโชว์เป็นตัวจริงกว่าค่าที่ส่งมาตอนเปิดหน้าต่าง (เปิดใบของรายอื่นไปแล้วก็ได้)
    var p = CL.patient.patient;
    seed = Object.assign({}, seed, {
      hn: p.hn || seed.hn, name: p.name || seed.name,
      ward: p.ward || seed.ward, ptype: p.ptype || seed.ptype,
      age: p.age == null ? seed.age : String(p.age),
      weight: p.weight == null ? seed.weight : String(p.weight),
    });
  }
  if (pf) pf.apply(seed); else cf.apply(Object.assign({ formNo: '', _rev: '' }, seed));
  cf.setBase('');
  if (CL.scope === 'patient' && CL.patient && CL.patient.patient && cf.setAn) {
    cf.setAn(CL.patient.patient.an || '');
  }
  // ใบบนจอเปลี่ยนแล้ว — เลิกรอชีตของใบก่อนหน้า (js/consult-open.js)
  document.dispatchEvent(new Event('consult:loaded'));
}

// กดช่องสถานะในตารางเปลี่ยนได้เลย 4 สถานะ (ผู้ใช้สั่ง 10 ธ.ค. 2569) — เมนู/การเขียนอยู่ที่ consult-table.js
var CL_STX = {
  row: function (no) { return clRow(no); },
  render: clRender,
  toast: function (m) { clToast(m); },
  apply: function (row) {
    for (var i = 0; i < CL.rows.length; i++) {
      if (CL.rows[i].formNo === (row || {}).formNo) {
        // แถวที่ main ส่งกลับไม่มีธง visit ของมันเอง (visit เป็นเรื่องของหน้าต่างนี้) — คงไว้
        CL.rows[i] = Object.assign({}, CL.rows[i], row);
        return;
      }
    }
  },
};

function clRow(no) {
  return CL.rows.filter(function (r) { return r.formNo === no; })[0] || null;
}

function clToast(msg) {
  if (window.ConsultSidePane && window.ConsultSidePane.toast) window.ConsultSidePane.toast(msg);
}

function consultListInit() {
  var box = clEl('pageList');
  if (!box) return;
  var mode = window.ConsultPrefill ? window.ConsultPrefill.mode() : 'none';

  // เปิดเว็บเดี่ยว ๆ (ไม่มีสะพาน) = ไม่มีที่เก็บกลางให้อ่าน — ใบเปล่าเหมือนเดิมทุกอย่าง
  if (!clApi()) { clShow('form'); return; }

  box.addEventListener('click', function (e) {
    var stx = e.target.closest('[data-stx]');
    if (stx) {    // ช่องสถานะอยู่ในแถวใบ ต้องจับก่อน data-form ไม่งั้นกดแล้วใบเด้งขึ้นมาแทน
      var row = clRow(stx.getAttribute('data-stx'));
      if (row) cstMenuToggle(stx, row, CL_STX);
      return;
    }
    if (e.target.closest('#btnNew')) { clMenu(!CL.menu); return; }
    var mi = e.target.closest('[data-clnew]');
    if (mi) { clNew(mi.getAttribute('data-clnew')); return; }
    var f = e.target.closest('[data-clf]');
    if (f) {
      var k = f.getAttribute('data-clf');
      if (k === 'reload') { clReload(); return; }
      CL.filter = k;
      clRender();
      return;
    }
    var row = e.target.closest('[data-form]');
    if (row) clOpen(row.getAttribute('data-form'));
  });
  box.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('[data-stx]') || e.target.closest('[data-clf]')) return;
    var row = e.target.closest('[data-form]');
    if (!row) return;
    e.preventDefault();
    clOpen(row.getAttribute('data-form'));
  });

  // เมนูเลือกชนิดใบปิดเมื่อกดที่อื่น/Esc (ไม่ใช่ป๊อปอัปที่ต้องกดปุ่มปิด — เป็นเมนูของปุ่ม)
  document.addEventListener('click', function (e) {
    if (!CL.menu) return;
    if (e.target.closest('#clNewWrap')) return;
    clMenu(false);
  });
  var back = clEl('btnBackList');
  if (back) back.addEventListener('click', function () { clShow('list'); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (CL.menu) { clMenu(false); return; }
    // Esc บนหน้าใบ = กลับไปหน้าแรก · แต่ต้องไม่แย่งงาน Esc ของป๊อปอัป/ช่องค้นหา
    if (CL.view !== 'form' || !clApi()) return;
    if (document.querySelector('.modal-overlay[style*="flex"]')) return;
    if (e.target && e.target.id === 'findInput') return;
    clShow('list');
  });

  document.addEventListener('consult:side-data', function () {
    var d = window.ConsultSidePane && window.ConsultSidePane.data();
    clTakeBundle(d);
  });
  document.addEventListener('consult:side-none', function () { clLoadToday(false); });

  // เปิดมาเพื่อดู/เขียนใบใบหนึ่งโดยเฉพาะ = เข้าใบเลย (หน้าแรกยังกดกลับไปดูได้)
  clShow(mode === 'open' || mode === 'write' ? 'form' : 'list');
  CL.loading = true;
  var d0 = window.ConsultSidePane && window.ConsultSidePane.data();
  if (d0) clTakeBundle(d0); else clRender();
}

// ตัวอื่นสั่งสลับหน้าได้ — ดึงใบขึ้นมาแก้จากที่ไหนก็ตาม (ยิง QR · กดใบในหน้ารายงาน) ต้องเห็นกระดาษ
window.ConsultList = { show: clShow, reload: clReload, view: function () { return CL.view; } };

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', consultListInit);
  else consultListInit();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { clPtype, clSort, clPass, clCount, CL };
}
