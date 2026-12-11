// แผงข้อมูลผู้ป่วยฝั่งซ้ายของใบ Consult (เปิดจาก PharmOne เท่านั้น)
//   ซ้าย = ยาที่ใช้อยู่ · ผลแลป · ตัวผู้ป่วย/แพ้ยา   ขวา = กระดาษใบ FM-PTC-011
// คลิกรายการไหนก็แปะข้อความของรายการนั้นลงช่อง "รายละเอียดอุบัติการณ์เพิ่มเติม" ที่ตำแหน่งเคอร์เซอร์
//
// ข้อจำกัดที่คุมทุกอย่างในไฟล์นี้: ช่องรายละเอียดสูงคงที่ 9 บรรทัด (ขยายจาก 7 เมื่อ 8 พ.ย. 2569) — ข้อความที่ล้นกรอบจะไม่ติดตอนพิมพ์
//   (ui-handler.js: capToHeight ตีกลับการพิมพ์ที่ทำให้ล้น) จึงต้องวัดก่อนใส่ทุกครั้ง + โชว์ตัวนับบรรทัด
// ไม่มี window.pharmoneSide (เปิดเว็บเดี่ยว ๆ) = ไฟล์นี้ไม่ทำอะไรเลย ใบเหมือนเดิมทุกอย่าง
(function () {
  var api = window.pharmoneSide;
  if (!api || !api.get) return;

  var LINE = 26;            // ความสูง 1 บรรทัดของช่องรายละเอียด (ตรงกับเส้นบรรทัดบนใบ)
  var W_KEY = 'consultSideW', HIDE_KEY = 'consultSideHide';
  var W_MIN = 320, W_MAX = 620, W_DEF = 420;
  var data = null;
  var mirror = null;

  function el(id) { return document.getElementById(id); }
  function detail() { return document.querySelector('[data-f="detail"]'); }
  function esc(s) { return window.ConsultSideRender.esc(s); }

  // localStorage ใช้ไม่ได้ในบางสภาพแวดล้อม (โหมดส่วนตัว/ปิดการเก็บข้อมูล) — ห้ามให้ทั้งแผงพังเพราะเรื่องนี้
  function pref(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { /* จำความกว้างไม่ได้ ก็ใช้ค่าตั้งต้นไป */ }
    return null;
  }

  // ── หมวดไหนกางอยู่ (กางได้ทีละหมวด · '' = ปิดหมด เหลือแถบกล่องไอคอน) ──
  // จำต่อเครื่อง: เภสัชแต่ละคนดูไม่เหมือนกัน (บางคนเปิดแลปค้างไว้ บางคนไม่เคยเปิด)
  // อ่าน/เขียนไม่ได้ (โหมดส่วนตัว) = ใช้ค่าตั้งต้นของชนิดใบนั้น ไม่ใช่แผงพัง
  var OPEN_KEY = 'consult_side_tab';

  function openState() {
    var raw = pref(OPEN_KEY);
    if (raw == null) return window.ConsultSideLayout.openDefault(formKind());
    var ok = window.ConsultSideLayout.tabs().some(function (s) { return s.id === raw; });
    return ok ? raw : '';
  }

  function openSet(id) {
    open = id || '';
    pref(OPEN_KEY, open);
  }

  var open = null;   // ตั้งค่าจริงตอน build() — อ่าน localStorage ครั้งเดียวต่อการเปิดหน้าต่าง

  // ชนิดใบ: ตอนนี้มีใบเดียว · อนาคตมีใบแพ้ยาด้วย แล้วชุดหมวดที่กางไว้ต่างกัน (ดู SL_OPEN)
  function formKind() { return 'form'; }

  function toast(msg) {
    var t = el('__toast');
    if (!t) { t = document.createElement('div'); t.id = '__toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }

  // ── วัดจำนวนบรรทัดจริงของข้อความ (หลังตัดคำแล้ว) ด้วยกล่องเงาที่กว้าง/ฟอนต์เท่าช่องจริง ──
  // ต้องวัดแบบนี้ ไม่ใช่นับ \n: ข้อความยาวบรรทัดเดียวกินได้ 2-3 บรรทัดบนใบ
  function lines(text) {
    var d = detail();
    var s = String(text == null ? '' : text);
    if (!d || !s.trim()) return 0;
    if (!mirror) {
      mirror = document.createElement('div');
      mirror.className = 'side-mirror';
      document.body.appendChild(mirror);
    }
    var cs = getComputedStyle(d);
    mirror.style.width = d.clientWidth + 'px';
    mirror.style.fontSize = cs.fontSize;
    mirror.style.fontFamily = cs.fontFamily;
    mirror.style.fontWeight = cs.fontWeight;
    mirror.style.letterSpacing = cs.letterSpacing;
    mirror.style.lineHeight = LINE + 'px';
    mirror.textContent = s + '​';   // ปิดท้ายด้วยอักขระกว้าง 0 ให้บรรทัดว่างท้ายข้อความถูกนับด้วย
    return Math.round(mirror.scrollHeight / LINE);
  }

  function capacity() {
    var d = detail();
    return d && d.clientHeight ? Math.round(d.clientHeight / LINE) : 7;
  }

  // ตัวนับบรรทัด + ติ๊ก ✓ รายการที่อยู่ในใบแล้ว (คิดจากข้อความในช่องจริง ไม่เก็บสถานะไว้เอง
  // — เภสัชแก้ข้อความด้วยมือแล้ว ✓ ต้องหายตามเอง)
  function sync() {
    var d = detail();
    if (!d) return;
    var v = d.value;
    Array.prototype.forEach.call(document.querySelectorAll('#sideBody [data-ins]'), function (n) {
      var parts = String(n.getAttribute('data-ins') || '').split('\n').filter(Boolean);
      var inAll = parts.length > 0 && parts.every(function (p) { return v.indexOf(p) >= 0; });
      n.classList.toggle('is-in', inAll);
    });
  }

  // ── ตำแหน่งเคอร์เซอร์ล่าสุดในช่องรายละเอียด ──
  // กดรายการในแผง = โฟกัสย้ายไปที่รายการนั้น ช่องรายละเอียดเลยไม่ใช่ activeElement แล้ว
  // ถ้าไม่จำไว้ ข้อความจะไปต่อท้ายเสมอ แทรกกลางข้อความไม่ได้ (ผู้ใช้แจ้ง 8 พ.ย. 2569)
  var caret = null;

  // ผูกไว้กับช่องรายละเอียดเท่านั้น จึงไม่ต้องเช็ค activeElement (ตอน blur โฟกัสย้ายไปแล้ว)
  // เก็บทั้งหัวและท้ายช่วงที่เลือก: ลากคลุม/ดับเบิลคลิกจุดไข่ปลาไว้ แล้วกดรายการ = เอาข้อความทับช่วงนั้น
  function markCaret() {
    var d = detail();
    if (d) caret = { s: d.selectionStart, e: d.selectionEnd };
  }

  function caretAt(d) {
    if (document.activeElement === d) return { s: d.selectionStart, e: d.selectionEnd };
    if (!caret) return { s: d.value.length, e: d.value.length };
    var n = d.value.length;
    return { s: Math.min(caret.s, n), e: Math.min(caret.e, n) };
  }

  // แปะข้อความลงช่องรายละเอียดตรงเคอร์เซอร์ (ยังไม่เคยคลิกในช่องเลย = ต่อท้ายข้อความเดิม)
  // ต่อในบรรทัดเดิมเสมอ ไม่ขึ้นบรรทัดใหม่ให้ (ผู้ใช้กำหนด 8 พ.ย. 2569 — จะขึ้นบรรทัดก็กด Enter เอง)
  // เว้นวรรคให้เฉพาะตอนที่ตัวอักษรข้าง ๆ ติดกันพอดี ไม่งั้นชื่อยาเชื่อมกับคำเดิมเป็นคำเดียว
  // ใช้ execCommand เพื่อให้ Ctrl+Z ย้อนได้เหมือนพิมพ์เอง
  function insert(text) {
    var d = detail();
    if (!d || !text) return;
    var pos = caretAt(d);
    var before = d.value.slice(0, pos.s), after = d.value.slice(pos.e);
    // ข้อความบรรทัดเดียว (ชื่อยา/ค่าแลป) = ต่อในบรรทัดเดิม
    // ก้อนหลายบรรทัด (ข้อความ Consult จากป๊อปอัป) = ขึ้นย่อหน้าใหม่ เพราะมันเป็นย่อหน้าของตัวเองอยู่แล้ว
    var block = text.indexOf('\n') >= 0;
    var sep = block ? '\n' : ' ';
    var headNeed = block ? /\n$/ : /\s$/, tailNeed = block ? /^\n/ : /^\s/;
    var chunk = (before && !headNeed.test(before) ? sep : '') + text +
      (after && !tailNeed.test(after) ? sep : '');
    var next = before + chunk + after;
    var cap = capacity(), need = lines(next);
    if (need > cap) {
      toast('ช่องรายละเอียดมีที่ ' + cap + ' บรรทัด · ใส่แล้วจะเป็น ' + need +
        ' บรรทัด — ลบข้อความเดิมออกก่อน (ส่วนที่ล้นจะไม่ติดตอนพิมพ์)');
      return;
    }
    d.focus();
    d.setSelectionRange(pos.s, pos.e);   // เลือกไว้เท่าไร = ทับเท่านั้น (จุดไข่ปลาหายไปพร้อมกัน)
    var ok = false;
    try { ok = document.execCommand('insertText', false, chunk); } catch (e) { ok = false; }
    if (!ok) {
      d.setRangeText(chunk, pos.s, pos.e, 'end');
      d.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (d.value !== next) toast('ใส่ไม่ได้ — ข้อความจะล้นกรอบช่องรายละเอียด');
    // ใส่ต่อ ๆ กันหลายรายการต้องไหลต่อจากของที่เพิ่งใส่ ไม่ใช่ย้อนกลับไปที่เดิม
    var end = pos.s + chunk.length;
    caret = { s: end, e: end };
    sync();
  }

  // ── popup ขนาดยาตามการทำงานของไต (ผู้ใช้กำหนด 3 พ.ย. 2569) ──
  // ปิดได้ด้วยปุ่ม ✕ / ปิด เท่านั้น — คลิกพื้นหลังแล้วปิดไม่ได้ (กฎของโปรแกรม: กันปิดโดยไม่ตั้งใจ)
  var rnNow = null;   // แถวที่กดได้ของกล่องที่เปิดอยู่ (ตัวจริงของการเลือกคือ radio ในหน้าจอ)

  function rnRow() {
    var p = document.querySelector('#rnmBody input[name="rnmBand"]:checked');
    var i = p ? Number(p.value) : -1;
    return (rnNow && rnNow[i]) || null;
  }

  function rnIns() {
    var r = rnRow();
    return (r && r.ins) || '';
  }

  function rnPreview() {
    var pv = el('rnmPrev');
    if (!pv) return;
    var ta = el('rnmTa'), row = rnRow();
    // กำลังพิมพ์แก้ข้อความอยู่ = โชว์ตัวอย่างตามที่พิมพ์ (ของจริงยังเป็นข้อความที่บันทึกไว้)
    var t = ta && row ? window.ConsultSideRender.fillTpl(ta.value, row.vars || {}) : rnIns();
    pv.textContent = t || 'ยังไม่ได้ติ๊กแถวของช่วง CrCl';
    var add = el('rnmAdd');
    if (add) add.disabled = !rnIns();
  }

  var rnAt = { i: -1, kind: '', topic: '' };   // กล่องที่เปิดอยู่ (ไว้เปิดซ้ำหลังบันทึกข้อความ)

  function rnOpen(i, kind) {
    var row = data && data.meds && data.meds.rows[i];
    var R = window.ConsultSideRender;
    if (!row) return;
    if (kind === 'dup') {
      if (!row.dup) return;
      rnNow = row.dup.pairs;
      rnAt = { i: i, kind: 'dup', topic: 'dup' };
      el('rnmTitle').textContent = 'Consult ยาซ้ำซ้อน';
      el('rnmBody').innerHTML = R.dupModalHtml(row.dup);
    } else {
      if (!row.renal) return;
      rnNow = row.renal.rows;
      rnAt = { i: i, kind: 'renal', topic: 'dose' };
      el('rnmTitle').textContent = 'Consult ปรับยาตามไต';
      el('rnmBody').innerHTML = R.renalModalHtml(row.renal);
    }
    rnEdit(false);
    el('rnModal').style.display = 'flex';
    rnPreview();
  }

  // ── แก้ "ข้อความในใบ" (Template) จากในป๊อปอัป — ย้ายมาจากหน้า ATB (ผู้ใช้กำหนด 3 พ.ย. 2569) ──
  // แก้ตรงที่เห็นตัวอย่างของผู้ป่วยรายนี้จริง ๆ · ค่าตั้งเป็นของกลาง บันทึกแล้วทุกเครื่องเห็นเหมือนกัน
  function tplOf() { return (data && data.tpl && data.tpl[rnAt.topic]) || null; }

  // ตัวอย่างข้อความต้องอยู่ติดช่องพิมพ์ตอนกำลังแก้ ไม่งั้นมันค้างอยู่เหนือตารางที่ต้องเลื่อนขึ้นไปดู
  function rnMovePv(toEdit) {
    var h = document.querySelector('.rnm-pv-h'), p = el('rnmPrev');
    var dest = toEdit ? el('rnmEd') : el('rnmBody');
    if (h && p && dest) { dest.appendChild(h); dest.appendChild(p); }
  }

  function rnEdit(on) {
    var box = el('rnmEd');
    var t = tplOf();
    if (!box || !t) return;
    box.innerHTML = on ? window.ConsultSideRender.tplEditHtml(t) : '';
    box.hidden = !on;
    // กำลังแก้ข้อความ = ย่อส่วนตารางลง (ยังเลื่อนดูได้) ให้ช่องพิมพ์กับตัวอย่างอยู่ในจอพร้อมกัน
    document.querySelector('.rnm-card').classList.toggle('is-editing', !!on);
    rnMovePv(on);
    el('rnmTpl').classList.toggle('is-on', !!on);
    el('rnmSave').hidden = !on;
    el('rnmReset').hidden = !on || !t.own;
    if (on) el('rnmTa').focus();
    rnPreview();
  }

  function rnEditing() { return !!(el('rnmEd') && !el('rnmEd').hidden); }

  function rnSaveTpl() {
    var t = tplOf(), ta = el('rnmTa');
    if (!t || !ta || !api.saveTpl) return;
    var btn = el('rnmSave');
    btn.disabled = true;
    api.saveTpl(rnAt.topic, ta.value).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) { toast('บันทึกข้อความไม่สำเร็จ: ' + ((r && r.error) || 'ไม่ทราบสาเหตุ')); return; }
      // ข้อความจริงที่จะลงใบประกอบฝั่ง PharmOne — ต้องดึงก้อนใหม่มาทั้งชุด ไม่ใช่เดาเอง
      reload(function () { rnOpen(rnAt.i, rnAt.kind); toast('บันทึกข้อความในใบแล้ว'); });
    }, function (e) { btn.disabled = false; toast('บันทึกข้อความไม่สำเร็จ: ' + e.message); });
  }

  function rnClose() {
    var m = el('rnModal');
    if (m) m.style.display = 'none';
    rnNow = null;
  }

  function width(w) {
    var v = Math.max(W_MIN, Math.min(W_MAX, Math.round(w)));
    document.documentElement.style.setProperty('--side-w', v + 'px');
    return v;
  }

  function hide(on) {
    document.body.classList.toggle('side-off', !!on);
    pref(HIDE_KEY, on ? '1' : '');
  }

  // ปีกกาจับคู่ยาซ้ำซ้อนวาดจากพิกัดจริงของปุ่ม — ต้องวาดใหม่ทุกครั้งที่แถวขยับ (วาดใหม่/ลากปรับความกว้าง)
  function brk() {
    var body = el('sideBody');
    if (body) window.ConsultSideRender.dupBrackets(body);
  }

  // วาดได้ก่อนข้อมูลมาถึง (ป้ายบนกล่องยังเป็น — ) เพื่อให้แถบกล่องไอคอนขึ้นตั้งแต่เปิดหน้าต่าง
  function render(loading) {
    var L = window.ConsultSideLayout;
    var b = data || {};
    var rail = el('sideRail');
    if (rail) rail.outerHTML = L.railHtml(b, open);
    el('sideBody').innerHTML = loading
      ? '<div class="sc-note">กำลังดึงข้อมูลผู้ป่วยจาก HosXP…</div>'
      : L.sideHtml(b, open);
    // ปิดทุกหมวด = เหลือแค่แถบกล่องไอคอน (กระดาษกินที่ที่เหลือทั้งหมด)
    document.body.classList.toggle('side-shut', !open);
    var t = el('sideTitle');
    if (t) t.textContent = open ? L.titleOf(open) : '';
    brk();
    sync();
  }

  function load(done) {
    var body = el('sideBody');
    if (!done) render(true);
    api.get().then(function (res) {
      if (!res || !res.ok || !res.data) {
        // ใบเปล่า (เปิดจากแถบหลักโดยไม่ได้เลือกผู้ป่วย) = ไม่มีแผงข้าง ไม่ใช่แผงที่ดึงข้อมูลไม่สำเร็จ
        // หน้าแรกไปโชว์ใบของห้องยาวันนี้แทน (js/consult-list.js ฟัง consult:side-none)
        if (res && res.unbound) {
          document.body.classList.add('side-none');
          document.dispatchEvent(new Event('consult:side-none'));
          return;
        }
        body.innerHTML = '<div class="sc-warn">ดึงข้อมูลผู้ป่วยไม่สำเร็จ<br>' +
          esc((res && res.error) || 'ไม่ทราบสาเหตุ') + '</div>';
        document.dispatchEvent(new Event('consult:side-fail'));
        return;
      }
      data = res.data;
      render();
      // หน้าแรกใช้ก้อนเดียวกับแผงนี้ (ประวัติใบ + หัวผู้ป่วย) — ยิง HosXP รอบเดียวต่อการเปิดผู้ป่วยหนึ่งราย
      document.dispatchEvent(new Event('consult:side-data'));
      // AN ลงใบให้เฉพาะ "ใบใหม่" (ยังไม่มีเลขใบ) — ใบเก่าที่ดึงขึ้นมาถือ AN ของการนอนครั้งนั้นอยู่แล้ว
      // แผงจะตามไปที่ผู้ป่วยของใบที่เปิด ถ้าเขียนทับตรงนี้ ใบเก่าจะได้ AN ของการนอนครั้งใหม่ไปแทน
      var cf = window.ConsultForm;
      if (cf && cf.setAn && !cf.getFormNo()) cf.setAn((data.patient && data.patient.an) || '');
      if (done) done();
    }, function (e) {
      body.innerHTML = '<div class="sc-warn">ดึงข้อมูลผู้ป่วยไม่สำเร็จ<br>' + esc(e && e.message) + '</div>';
    });
  }

  // ดึงก้อนใหม่โดยไม่ล้างหน้าจอทิ้งก่อน (ใช้หลังบันทึกข้อความ — กล่องยังเปิดค้างอยู่)
  function reload(done) { load(done || function () {}); }

  function grip(e) {
    e.preventDefault();
    var startX = e.clientX;
    var start = el('sidePane').getBoundingClientRect().width;
    function move(ev) { width(start + (ev.clientX - startX)); brk(); }
    function up() {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      document.body.classList.remove('side-drag');
      pref(W_KEY, String(el('sidePane').getBoundingClientRect().width));
      sync();   // ช่องรายละเอียดกว้างเท่าเดิม แต่กล่องเงาต้องวัดใหม่หลังหน้าจัดวางเสร็จ
    }
    document.body.classList.add('side-drag');
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  }

  function build() {
    var aside = document.createElement('aside');
    aside.id = 'sidePane';
    aside.className = 'side no-print';
    aside.innerHTML =
      // แถบบนเหลือแค่คำแนะนำสั้น ๆ กับปุ่ม — ชื่อ "ข้อมูลผู้ป่วย" ซ้ำกับหัวผู้ป่วยที่ติดอยู่ใต้ลงไป
      // ปุ่มต้องอยู่นอกส่วนที่เลื่อน: ตอนกำลังโหลด เนื้อข้างในถูกแทนด้วยข้อความ ปุ่มจะหายไปด้วย
      // แถบกล่องไอคอนอยู่นอกแผง: กดสลับหมวดได้ตลอด แม้ตอนแผงกำลังโหลดหรือปิดอยู่
      '<nav class="side-rail" id="sideRail"></nav>' +
      '<div class="side-panel" id="sidePanel">' +
        '<div class="side-top">' +
          '<div class="side-tools">' +
            '<span class="side-title" id="sideTitle"></span>' +
            '<span class="side-hint" title="กดรายการในแผง เพื่อแปะลงช่องรายละเอียดของใบ">' +
              'กดรายการเพื่อใส่ลงใบ</span>' +
            '<button type="button" id="sideReload" class="side-icon" title="ดึงข้อมูลใหม่จาก HosXP">⟳</button>' +
            '<button type="button" id="sideHide" class="side-icon" title="ซ่อนแผง">◀</button>' +
          '</div>' +
        '</div>' +
        '<div class="side-body" id="sideBody"></div>' +
        '<div class="side-grip" id="sideGrip" title="ลากเพื่อปรับความกว้าง"></div>' +
      '</div>';
    // อยู่ในแถวเดียวกับกระดาษ ใต้แถบชื่อเรื่อง/แถบสลับหน้า (ไม่ใช่ลูกตรงของ body แล้ว)
    var main = el('appMain') || document.body;
    main.insertBefore(aside, main.firstChild);

    // popup ขนาดยาตามไต — สร้างจากที่นี่ ไม่แตะ index.html (เปิดใบเดี่ยว ๆ จะไม่มีกล่องนี้เลย)
    // ใช้คลาส modal-* ชุดเดียวกับ popup ดึงข้อมูลผู้ป่วย จึงถูกซ่อนตอนพิมพ์ให้เองอยู่แล้ว
    var rnm = document.createElement('div');
    rnm.id = 'rnModal';
    rnm.className = 'modal-overlay no-print';
    rnm.style.display = 'none';
    rnm.innerHTML =
      '<div class="modal-card rnm-card">' +
        '<div class="modal-head"><span id="rnmTitle">Consult ปรับยาตามไต</span>' +
          '<button type="button" id="rnmClose" class="modal-x" aria-label="ปิด">✕</button></div>' +
        '<div class="modal-list" id="rnmBody"></div>' +
        '<div id="rnmEd" class="rnm-edwrap" hidden></div>' +
        '<div class="rnm-foot">' +
          '<button type="button" id="rnmTpl" class="rnm-btn rnm-tplbtn" ' +
            'title="แก้ข้อความที่หัวข้อนี้จะพิมพ์ลงใบ (ใช้ร่วมกันทุกเครื่อง)">⚙ ข้อความในใบ</button>' +
          '<button type="button" id="rnmReset" class="rnm-btn" hidden>คืนข้อความตั้งต้น</button>' +
          '<span class="rnm-gap"></span>' +
          '<button type="button" id="rnmSave" class="rnm-btn" hidden>บันทึกข้อความ</button>' +
          '<button type="button" id="rnmCancel" class="rnm-btn">ปิด</button>' +
          '<button type="button" id="rnmAdd" class="rnm-btn is-go">ใส่ในช่องรายละเอียด</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(rnm);

    var show = document.createElement('button');
    show.id = 'sideShow';
    show.type = 'button';
    show.className = 'side-show no-print';
    show.title = 'แสดงแผงข้อมูลผู้ป่วย';
    show.textContent = '▶';
    document.body.appendChild(show);

    document.body.classList.add('has-side');
    open = openState();
    render(true);
    width(parseInt(pref(W_KEY), 10) || W_DEF);
    if (pref(HIDE_KEY)) hide(true);

    aside.addEventListener('click', function (e) {
      // กล่องไอคอน (และปุ่ม ✕ บนหัวแผง) = สลับหมวด · กดกล่องที่กางอยู่ซ้ำ = ปิดแผง
      // จับก่อนทุกอย่าง และต้องวาดใหม่ทั้งแผง เพราะปีกกายาซ้ำซ้อนวาดจากพิกัดจริง (วัดตอนซ่อนไม่ได้)
      var sh = e.target.closest ? e.target.closest('[data-sec]') : null;
      if (sh) {
        var want = sh.getAttribute('data-sec');
        openSet(want === open ? '' : want);
        render();
        return;
      }
      // ปุ่ม "ไต" อยู่ในแถวยาที่คลิกใส่ได้ — ต้องจับก่อน ไม่งั้นกดแล้วชื่อยาลงใบแทนที่จะเปิด popup
      var rn = e.target.closest ? e.target.closest('[data-rn],[data-dup]') : null;
      if (rn) {
        var dup = rn.getAttribute('data-dup');
        rnOpen(Number(dup == null ? rn.getAttribute('data-rn') : dup), dup == null ? 'renal' : 'dup');
        return;
      }
      var hit = e.target.closest ? e.target.closest('[data-ins]') : null;
      if (hit) { insert(hit.getAttribute('data-ins')); return; }
      if (e.target.id === 'sideReload') load();
      if (e.target.id === 'sideHide') hide(true);
    });
    // จำเคอร์เซอร์ทุกครั้งที่ช่องรายละเอียดขยับ — รวม blur ด้วย เพราะคลิกรายการในแผงคือการ blur
    var dt = detail();
    if (dt) {
      ['keyup', 'mouseup', 'select', 'input', 'blur'].forEach(function (ev) {
        dt.addEventListener(ev, markCaret);
      });
    }
    // คีย์บอร์ด: แถวที่คลิกได้มี tabindex อยู่แล้ว ให้ Enter/Space ทำงานเหมือนคลิก
    aside.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var fv = e.target.closest ? e.target.closest('[data-form]') : null;
      if (fv && typeof consultOpenForm === 'function') {
        e.preventDefault();
        consultOpenForm(fv.getAttribute('data-form'));
        return;
      }
      var hit = e.target.closest ? e.target.closest('[data-ins]') : null;
      if (!hit) return;
      e.preventDefault();
      insert(hit.getAttribute('data-ins'));
    });
    aside.addEventListener('input', function (e) {
      if (e.target.id !== 'sideLabQ' || !data) return;
      el('sideLabList').innerHTML = window.ConsultSideRender.labGridHtml(data, e.target.value);
      sync();
    });
    rnm.addEventListener('change', function (e) { if (e.target.name === 'rnmBand') rnPreview(); });
    rnm.addEventListener('input', function (e) { if (e.target.id === 'rnmTa') rnPreview(); });
    rnm.addEventListener('click', function (e) {
      if (e.target.id === 'rnmClose' || e.target.id === 'rnmCancel') { rnClose(); return; }
      if (e.target.id === 'rnmAdd') { insert(rnIns()); rnClose(); return; }
      if (e.target.id === 'rnmTpl') { rnEdit(!rnEditing()); return; }
      if (e.target.id === 'rnmSave') { rnSaveTpl(); return; }
      if (e.target.id === 'rnmReset') {
        var t = tplOf();
        if (t && el('rnmTa')) { el('rnmTa').value = t.def; rnPreview(); }
        return;
      }
      // กดชื่อช่องเพื่อแทรกตรงตำแหน่งเคอร์เซอร์ (พิมพ์วงเล็บเองก็ได้ แต่กดเอาไม่พิมพ์ผิด)
      var tok = e.target.closest ? e.target.closest('[data-tok]') : null;
      if (tok && el('rnmTa')) {
        var ta = el('rnmTa'), s = ta.selectionStart, en = ta.selectionEnd;
        var txt = '{' + tok.getAttribute('data-tok') + '}';
        ta.value = ta.value.slice(0, s) + txt + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + txt.length;
        ta.focus();
        rnPreview();
      }
    });

    show.addEventListener('click', function () { hide(false); });
    el('sideGrip').addEventListener('mousedown', grip);

    var d = detail();
    if (d) {
      d.addEventListener('input', sync);
      d.addEventListener('change', sync);
    }
    // ล้างฟอร์ม/ดึงใบเก่ามาแก้ = ข้อความในช่องเปลี่ยนโดยไม่มี event input
    document.addEventListener('consult:cleared', sync);
    // กดล้างใบ = ไม่ได้ดูใบของใครแล้ว แผงข้างกลับไปที่ผู้ป่วยที่เปิดหน้าต่างนี้มาแต่แรก
    document.addEventListener('consult:cleared', function () {
      if (!api.resetPatient) return;
      Promise.resolve().then(function () { return api.resetPatient(); })
        .then(function (r) { if (r && r.ok) load(); }, function () {});
    });
  }

  function init() {
    build();
    load();
  }

  // หน้าตั้งค่า (แท็บที่สอง) ใช้กล่องข้อความแจ้งเตือนตัวเดียวกับแผงนี้ — มีตัวเดียวทั้งหน้า
  // reload = ดึงผู้ป่วยใหม่ทั้งแผง (ใช้ตอนเปิดใบของผู้ป่วยรายอื่นขึ้นมาแก้ — ดู js/consult-open.js)
  // data = ก้อนข้อมูลผู้ป่วยก้อนล่าสุด (หน้าแรกอ่านต่อ ไม่ยิง HosXP ซ้ำ — ดู js/consult-list.js)
  window.ConsultSidePane = {
    toast: toast, reload: function () { load(); }, data: function () { return data; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
