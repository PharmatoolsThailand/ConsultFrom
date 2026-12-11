// ป๊อปอัปแก้ตารางปรับขนาดยาตามไต ทีละตัว (ผู้ใช้กำหนด 4 พ.ย. 2569 — เดิมกางอยู่ในรายการ)
// แก้ลง "ร่าง" ในหน้าก่อน แล้วกด "บันทึก" ทีเดียว — กันพิมพ์ผิดแล้วค่าลงค่าตั้งกลางทันทีโดยไม่ตั้งใจ
// ปิดได้ด้วยปุ่มเท่านั้น (กฎของโปรแกรม) · มีของค้างแล้วจะปิด/เอาออก = ถามยืนยันในกล่องเดิม ไม่ใช้ confirm ของระบบ
(function () {
  var api = window.pharmoneSide;
  if (!api || !api.saveRenal) return;

  var R = window.ConsultSetRenal;
  var M = null;    // งานที่กำลังแก้ · null = ป๊อปอัปปิดอยู่
  var box = null;  // #srModal (สร้างครั้งเดียวตอนเปิดครั้งแรก)
  var uid = 0;

  function el(id) { return document.getElementById(id); }
  function esc(s) { return window.ConsultSideRender.esc(s); }
  function toast(m) { window.ConsultSidePane.toast(m); }

  function newReg(nBands) {
    var g = { id: 'g' + Date.now() + (++uid), label: '', why: '', doses: [] };
    for (var i = 0; i < nBands; i++) g.doses.push('');
    R.FIXED.forEach(function (f) { g[f[0]] = ''; });
    return g;
  }

  // ร่าง = สิ่งที่กำลังพิมพ์ ยังไม่ลงค่าตั้งกลาง
  // ยาที่ยังไม่มีตาราง ต้องมีคอลัมน์ว่างมาให้ 1 ช่องเลย (ผู้ใช้กำหนด) ไม่ต้องกดเพิ่มคอลัมน์ก่อน
  function draftOf(e, name) {
    var d = {
      name: (e && e.name) || name || '',
      note: (e && e.note) || '', ref: (e && e.ref) || '',
      bands: ((e && e.bands) || []).map(function (b) { return { id: b.id, lo: b.lo, hi: b.hi }; }),
      regs: ((e && e.regs) || []).map(function (g) {
        var o = { id: g.id, label: g.label, why: g.why, doses: (g.doses || []).slice() };
        R.FIXED.forEach(function (f) { o[f[0]] = g[f[0]] || ''; });
        return o;
      }),
    };
    if (!d.regs.length) d.regs.push(newReg(d.bands.length));
    return d;
  }

  function build() {
    box = document.createElement('div');
    box.id = 'srModal';
    box.className = 'modal-overlay no-print';
    box.style.display = 'none';
    box.innerHTML =
      '<div class="modal-card srm-card">' +
        '<div class="modal-head"><span class="srm-ttl" id="srmTitle"></span>' +
          '<button type="button" class="modal-x" data-act="close" aria-label="ปิด">✕</button></div>' +
        '<div class="srm-body" id="srmBody"></div>' +
        '<div class="srm-foot" id="srmFoot"></div>' +
      '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', onClick);
    box.addEventListener('input', onInput);
    // ช่องในตารางเป็นค่าบรรทัดเดียว (ไปต่อเป็นประโยคบนใบ) — ยืดให้อ่านครบได้ แต่กด Enter ขึ้นบรรทัดไม่ได้
    // ปล่อยให้พิมพ์ \n ได้ = เห็นบนจอ 2 บรรทัด แต่ main ยุบเป็นช่องว่างตอนเก็บ (ของที่เห็นกับที่เก็บไม่ตรงกัน)
    box.addEventListener('keydown', function (e) {
      var t = e.target;
      if (e.key === 'Enter' && t.classList && t.classList.contains('sr-in')) e.preventDefault();
    });
  }

  // o = { key, name, atb, entry (null = ยาใหม่ยังไม่อยู่ในรายการ), max, onSaved }
  function open(o) {
    if (!box) build();
    M = {
      key: o.key, atb: !!o.atb, isNew: !o.entry, max: o.max || {},
      onSaved: o.onSaved, ask: '', busy: false,
    };
    M.draft = draftOf(o.entry, o.name);
    M.base = JSON.stringify(M.draft);
    el('srmTitle').innerHTML = '<b>' + esc(M.draft.name || M.key) + '</b>' +
      (M.atb ? '<span class="sr-grp">ATB</span>' : '') +
      (M.isNew ? '<span class="sr-none">ยาใหม่ — กดบันทึกถึงจะเข้ารายการ</span>' : '');
    box.style.display = 'flex';   // ต้องโชว์ก่อนวาด ไม่งั้นวัดความสูงช่องข้อความไม่ได้ (scrollHeight = 0)
    render();
  }

  function close() {
    if (box) box.style.display = 'none';
    M = null;
  }

  function dirty() { return JSON.stringify(M.draft) !== M.base; }

  function render() {
    el('srmBody').innerHTML = R.editHtml(M.draft, M.max);
    growAll();
    foot();
  }

  // ── ช่องข้อความยืดตามเนื้อ ไม่ต้องเลื่อนดูในช่องแคบ ๆ ──
  // ยืดเป็น "กลุ่ม" ไม่ใช่ทีละช่อง: ช่องชนิดเดียวกัน (แถวเดียวกันในตาราง · หมายเหตุคู่กับอ้างอิง)
  // ต้องสูงเท่ากัน ไม่งั้นช่องสั้นลอยอยู่ในช่องว่าง ดูไม่เป็นระเบียบ (ผู้ใช้กำหนด 4 พ.ย. 2569)
  // box-sizing เป็น border-box ทั้งโปรเจกต์ — ตั้งสูงเท่า scrollHeight เฉย ๆ เส้นขอบจะกินเนื้อไป 2px
  // (บรรทัดท้ายโดนตัดนิดเดียว มองไม่ค่อยออก แต่ยังต้องเลื่อนอยู่ดี) จึงบวกส่วนที่ไม่ใช่เนื้อกลับไป
  function growGroup(list, min) {
    var h = min || 0;
    Array.prototype.forEach.call(list, function (t) {
      t.style.height = 'auto';
      h = Math.max(h, t.scrollHeight + (t.offsetHeight - t.clientHeight));
    });
    Array.prototype.forEach.call(list, function (t) { t.style.height = h + 'px'; });
  }

  function growCells(part) {
    growGroup(el('srmBody').querySelectorAll('.sr-tb textarea[data-part="' + part + '"]'), 25);
  }

  function growTas() { growGroup(el('srmBody').querySelectorAll('.sr-ta'), 34); }

  function growAll() {
    var seen = {};
    Array.prototype.forEach.call(el('srmBody').querySelectorAll('.sr-tb textarea.sr-in'), function (t) {
      var p = t.getAttribute('data-part');
      if (seen[p]) return;
      seen[p] = 1;
      growCells(p);
    });
    growTas();
  }

  function foot() {
    var f = el('srmFoot');
    if (M.ask) {
      f.innerHTML = '<span class="srm-hint">' + esc(M.ask === 'del'
        ? 'เอา ' + (M.draft.name || M.key) + ' ออกจากรายการ? ตารางที่กรอกไว้จะหายไปด้วย' +
          (M.atb ? ' และหายจากหน้า ATB ด้วย' : '')
        : 'ยังไม่ได้บันทึกสิ่งที่แก้ไว้ ปิดเลยไหม?') + '</span>' +
        '<span class="srm-gap"></span>' +
        '<button type="button" class="srm-btn" data-act="askno">กลับไปแก้</button>' +
        '<button type="button" class="srm-btn is-del" data-act="askyes">' +
        (M.ask === 'del' ? 'เอาออกจากรายการ' : 'ปิดโดยไม่บันทึก') + '</button>';
      return;
    }
    var ch = dirty();
    f.innerHTML =
      (M.isNew ? '' : '<button type="button" class="srm-btn is-del" data-act="del">เอาออกจากรายการ</button>') +
      '<span class="srm-gap"></span>' +
      (ch ? '<span class="srm-hint">แก้ไว้แล้วยังไม่ได้บันทึก</span>' : '') +
      '<button type="button" class="srm-btn" data-act="cancel">ยกเลิก</button>' +
      '<button type="button" class="srm-btn is-save" data-act="save"' +
        (ch || M.isNew ? '' : ' disabled') + '>บันทึก</button>';
  }

  // พิมพ์แล้วลงร่างเลย แต่ไม่วาดตารางใหม่ (วาดใหม่ = โฟกัสหลุดกลางคำ) — วาดใหม่เฉพาะตอนเพิ่ม/ลบแถว
  function onInput(e) {
    var t = e.target;
    if (!M || !t.hasAttribute || !t.hasAttribute('data-part')) return;
    var part = t.getAttribute('data-part'), v = t.value;
    if (t.classList.contains('sr-ta')) growTas();
    else if (t.tagName === 'TEXTAREA') growCells(part);
    var tr = t.closest('tr'), cell = t.closest('td') || t.closest('th');
    var bandId = tr ? tr.getAttribute('data-band') : null;
    var regId = cell ? cell.getAttribute('data-reg') : null;
    if (part === 'note' || part === 'ref') {
      M.draft[part] = v;
    } else if (bandId && (part === 'lo' || part === 'hi')) {
      M.draft.bands.forEach(function (b) { if (b.id === bandId) b[part] = v === '' ? null : v; });
    } else {
      M.draft.regs.forEach(function (g) {
        if (g.id !== regId) return;
        var m = /^d(\d+)$/.exec(part);
        if (m) g.doses[Number(m[1])] = v; else g[part] = v;
      });
    }
    foot();
  }

  function onClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled || !M) return;
    var what = b.getAttribute('data-act');
    if (what === 'close' || what === 'cancel') return dirty() ? ask('close') : close();
    if (what === 'askno') { M.ask = ''; return foot(); }
    if (what === 'askyes') {
      var a = M.ask;
      M.ask = '';
      return a === 'del' ? doDelete() : close();
    }
    if (what === 'del') return ask('del');
    if (what === 'save') return doSave();
    if (what === 'bandadd') {
      if (M.draft.bands.length >= (M.max.bands || 14)) return;
      M.draft.bands.push({ id: 'b' + Date.now() + (++uid), lo: null, hi: null });
      M.draft.regs.forEach(function (g) { g.doses.push(''); });   // ช่องต้องเท่าจำนวนแถวเสมอ
      return render();
    }
    if (what === 'regadd') {
      if (M.draft.regs.length >= (M.max.regs || 6)) return;
      M.draft.regs.push(newReg(M.draft.bands.length));
      return render();
    }
    if (what === 'banddel') {
      var i = M.draft.bands.map(function (x) { return x.id; }).indexOf(b.getAttribute('data-band'));
      if (i < 0) return;
      M.draft.bands.splice(i, 1);
      M.draft.regs.forEach(function (g) { g.doses.splice(i, 1); });
      return render();
    }
    if (what === 'regdel') {
      var rid = b.getAttribute('data-reg');
      M.draft.regs = M.draft.regs.filter(function (g) { return g.id !== rid; });
      return render();
    }
  }

  function ask(kind) { M.ask = kind; foot(); }

  // บันทึก/เอาออก: ส่งทั้งตารางไปให้ main ตรวจ แล้วเอาค่าที่เก็บจริงกลับมาให้หน้ารายการวาดใหม่
  // (ความยาว/จำนวนแถวถูกตัดที่ main ตามกฎเดียวกับหน้า ATB — ไม่เดาเองว่าเก็บได้)
  function send(arg, done) {
    if (M.busy) return;
    M.busy = true;
    var job = M;
    api.saveRenal(arg).then(function (res) {
      if (M) M.busy = false;
      if (!res || !res.ok) { toast('บันทึกไม่สำเร็จ: ' + ((res && res.error) || 'ไม่ทราบสาเหตุ')); return; }
      if (job.onSaved) job.onSaved(res.data);
      close();
      done(job);
    }, function (err) {
      if (M) M.busy = false;
      toast('บันทึกไม่สำเร็จ: ' + err.message);
    });
  }

  function doSave() {
    send({ key: M.key, name: M.draft.name, entry: M.draft }, function (job) {
      toast('บันทึกตาราง ' + (job.draft.name || job.key) + ' แล้ว');
    });
  }

  function doDelete() {
    send({ key: M.key, off: true }, function (job) {
      toast('เอา ' + (job.draft.name || job.key) + ' ออกจากรายการแล้ว');
    });
  }

  window.ConsultSetEdit = { open: open };
})();
