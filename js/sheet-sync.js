// บันทึก/ดึงข้อมูล consult เข้า-ออก Google Sheet ผ่าน Apps Script Web App.
// แหล่งความจริงของเลขฟอร์มคือ <span data-f="formNo"> บนกระดาษ (ไม่เก็บ state แยก).

(function () {
  function url() {
    return (window.CONSULT_CONFIG && window.CONSULT_CONFIG.appsScriptUrl || '').trim();
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function scope() { return q('.sheet') || document; }

  function getFormNo() {
    var el = q('[data-f="formNo"]');
    if (!el) return '';
    var t = (el.textContent || '').trim();
    return (t === '—' || t === '-') ? '' : t;
  }
  // เลขใบเป็นแหล่งความจริงเดียว — QR บนหัวใบวาดจากตรงนี้ที่เดียว จะได้ไม่มีทางเป็นคนละเลขกัน
  function setFormNo(n) {
    var el = q('[data-f="formNo"]');
    if (el) el.textContent = n || '—';
    if (typeof renderFormQr === 'function') renderFormQr(n);
  }
  // _rev = โทเคนเวอร์ชันของแถว (เก็บบน span เลขฟอร์ม) ใช้ตรวจว่ามีคนแก้แซงก่อนบันทึก
  function getRev() {
    var el = q('[data-f="formNo"]');
    return el ? (el.getAttribute('data-rev') || '') : '';
  }
  function setRev(v) {
    var el = q('[data-f="formNo"]');
    if (el) el.setAttribute('data-rev', v || '');
  }
  // _op = รหัสการบันทึกที่ยังไม่ได้คำตอบชัดเจน (หมดเวลา/หลุด) — กดบันทึกใหม่ใช้รหัสเดิม
  // server เจอแถวที่มีรหัสนี้แล้ว = เขียนแถวเดิม ไม่ออกเลขใหม่ (ต้นเหตุใบ consult ซ้ำคนละเลข)
  function getOp() {
    var el = q('[data-f="formNo"]');
    return el ? (el.getAttribute('data-op') || '') : '';
  }
  function setOp(v) {
    var el = q('[data-f="formNo"]');
    if (el) el.setAttribute('data-op', v || '');
  }
  // _base = ลายนิ้วมือของสำเนาในที่เก็บกลาง ตอนที่ใบนี้ถูกโหลดขึ้นจอ
  // เจ้าหน้าที่แก้ทีละช่องจากตารางรายงานได้ตลอดเวลา — เปิดใบค้างไว้แล้วกดบันทึกคือทับงานเขาทั้งหมด
  // ส่งค่านี้ไปด้วยทุกครั้ง main จะได้รู้ว่าเราเห็นใบรุ่นไหนอยู่ (ดู consult-store.saveConflict)
  function getBase() {
    var el = q('[data-f="formNo"]');
    return el ? (el.getAttribute('data-base') || '') : '';
  }
  function setBase(v) {
    var el = q('[data-f="formNo"]');
    if (el) el.setAttribute('data-base', v || '');
  }

  function labelOf(checkbox) {
    var sp = checkbox.parentElement && checkbox.parentElement.querySelector('span');
    return sp ? sp.textContent.trim() : '';
  }
  // อายุ/น้ำหนัก: เก็บลงชีตเป็นตัวเลขล้วน (ตัดหน่วย), ดึงกลับมาเติมหน่วยเสมอ
  function stripUnit(s, unit) {
    return String(s == null ? '' : s).replace(new RegExp('\\s*' + unit + '\\s*$'), '').trim();
  }
  function addUnit(v, unit) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    return new RegExp(unit + '\\s*$').test(s) ? s : s + ' ' + unit;
  }

  // รวมข้อมูล 14 คอลัมน์จากฟอร์ม
  function collect() {
    var s = scope();
    var val = function (sel) { var e = q(sel, s); return e ? e.value.trim() : ''; };
    var checkedVals = function (sel) {
      return qa(sel, s).filter(function (c) { return c.checked; })
        .map(function (c) { return c.getAttribute('data-v'); }).join(', ');
    };
    var errors = qa('[data-f="error"]', s).filter(function (c) { return c.checked; })
      .map(labelOf).filter(Boolean).join('; ');
    var resultDetail = qa('[data-f="resultDetail"]', s)
      .map(function (e) { return e.value.trim(); }).filter(Boolean).join(' | ');

    return {
      formNo: getFormNo(),
      date: val('[data-f="date"]'),
      ptype: checkedVals('[data-f="ptype"]'),
      hn: val('[data-f="hn"]'),
      name: val('[data-f="name"]'),
      age: stripUnit(val('[data-f="age"]'), 'ปี'),
      weight: stripUnit(val('[data-f="weight"]'), 'kg'),
      ward: val('[data-f="ward"]'),
      error: errors,
      otherDetail: val('[data-f="otherDetail"]'),
      detail: val('[data-f="detail"]'),
      pharmacist: val('[data-f="pharmacist"]'),
      result: checkedVals('[data-f="result"]'),
      resultDetail: resultDetail,
      doctor: val('[data-f="doctor"]'),
      _rev: getRev()
    };
  }

  // เติมข้อมูลที่ดึงกลับมาลงฟอร์ม
  function apply(o) {
    var s = scope();
    // AN ไม่ได้อยู่ในชีต — แถวที่ดึงมาจากชีตจึงไม่มีค่านี้ติดมาด้วย
    // ใบคนละใบ = ต้องล้าง AN ของใบก่อนทิ้ง (ไม่งั้นติดค้างไปอยู่บนใบใหม่)
    // ใบเดิม (เช่นโหลดทับตอนชนกัน) = คงค่าที่โชว์อยู่ไว้
    var keepAn = String((o && o.formNo) || '') === getFormNo() ? anValue() : '';
    var set = function (sel, v) { var e = q(sel, s); if (e) e.value = v || ''; };
    set('[data-f="date"]', o.date);
    set('[data-f="hn"]', o.hn);
    set('[data-f="name"]', o.name);
    set('[data-f="age"]', addUnit(o.age, 'ปี'));
    set('[data-f="weight"]', addUnit(o.weight, 'kg'));
    set('[data-f="ward"]', o.ward);
    set('[data-f="otherDetail"]', o.otherDetail);
    set('[data-f="detail"]', o.detail);
    set('[data-f="pharmacist"]', o.pharmacist);
    set('[data-f="doctor"]', o.doctor);
    setFormNo(o.formNo);
    setRev(o._rev);
    setOp('');
    setAn(o.an != null ? o.an : keepAn);

    qa('[data-f="ptype"]', s).forEach(function (c) {
      c.checked = (o.ptype || '').indexOf(c.getAttribute('data-v')) >= 0;
    });
    qa('[data-f="result"]', s).forEach(function (c) {
      c.checked = (o.result || '').indexOf(c.getAttribute('data-v')) >= 0;
    });
    qa('[data-f="error"]', s).forEach(function (c) {
      var t = labelOf(c);
      c.checked = !!t && (o.error || '').indexOf(t) >= 0;
    });
    var rd = (o.resultDetail || '').split(' | ');
    qa('[data-f="resultDetail"]', s).forEach(function (e, i) { e.value = rd[i] || ''; });
  }

  function getList(q) {
    var qs = '?action=list&limit=10';
    if (q) qs += '&q=' + encodeURIComponent(q);
    return ConsultApi.get(qs);
  }

  function fillDatalist(id, arr) {
    var dl = document.getElementById(id);
    if (!dl) return;
    dl.innerHTML = '';
    arr.forEach(function (n) { var o = document.createElement('option'); o.value = n; dl.appendChild(o); });
  }
  // เภสัชกรที่เคยใช้ (พิมพ์ชื่อใหม่เองได้ ครั้งหน้าจะขึ้นในรายการเอง)
  function loadPharmacists() {
    if (!url()) return;
    ConsultApi.cachedList('consult_pharmacists', '?action=pharmacists',
      function (r) { return r.names; }, function (a) { fillDatalist('pharmacistList', a); });
  }
  // หอผู้ป่วย (แก้รายการได้ในชีต 'Wards')
  function loadWards() {
    if (!url()) return;
    ConsultApi.cachedList('consult_wards', '?action=wards',
      function (r) { return r.wards; }, function (a) { fillDatalist('wardList', a); });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // บังคับกรอกช่องจำเป็นก่อนบันทึก/พิมพ์ — คืนรายการช่องที่ยังไม่กรอก (ว่าง = ผ่าน)
  function validate() {
    var d = collect();
    var miss = [];
    if (!d.name) miss.push('ชื่อ – สกุล ผู้ป่วย');
    if (!d.hn) miss.push('HN');
    if (!d.date) miss.push('วันที่');
    if (!d.ward) miss.push('ตึก (หอผู้ป่วย)');
    if (!d.ptype) miss.push('ประเภทผู้ป่วย');
    if (!d.error) miss.push('ความคลาดเคลื่อนทางยา (ติ๊กอย่างน้อย 1 ข้อ)');
    if (!d.detail) miss.push('รายละเอียดอุบัติการณ์เพิ่มเติม');
    if (!d.pharmacist) miss.push('เภสัชกรผู้ส่งปรึกษา');
    return miss;
  }
  function checkValid() {
    var miss = validate();
    if (!miss.length) return true;
    alert('กรุณากรอกข้อมูลให้ครบก่อนบันทึก / ออกเลข & พิมพ์:\n\n• ' + miss.join('\n• '));
    return false;
  }

  // เก็บสำเนาใบลงที่เก็บกลาง "หลังบันทึกขึ้น Sheet สำเร็จ" — ใช้เฉพาะทางเดิม (เปิดเว็บเดี่ยว ๆ ไม่มีสะพาน)
  // เปิดจาก PharmOne จะไม่ผ่านทางนี้แล้ว: เขียนลงแชร์ก่อนแล้วชีตตามทีหลัง (ดู shareFirst / consult-sync.js)
  // ล้มก็ไม่กระทบการบันทึกหลัก — ทางนี้ชีตเป็นที่เดียวที่มีใบอยู่แล้ว
  function keepCopy(row) {
    if (!(window.pharmoneSide && window.pharmoneSide.saveCopy)) return;
    Promise.resolve().then(function () { return window.pharmoneSide.saveCopy(row); })
      .then(function (r) {
        if (r && r.ok === false) toast('บันทึกลง Sheet แล้ว แต่เก็บสำเนาที่ส่วนกลางไม่สำเร็จ: ' + r.error);
      })
      .catch(function (err) { toast('บันทึกลง Sheet แล้ว แต่เก็บสำเนาที่ส่วนกลางไม่สำเร็จ: ' + err.message); });
  }

  // ── แชร์เป็นต้นฉบับ ชีตเป็นสำเนาไว้ทำรายงาน (ผู้ใช้เคาะ 29 พ.ย. 2569) ──
  // เขียนใบลงที่เก็บกลางให้เสร็จก่อน (~0.1 วิ) แล้วให้ js/consult-sync.js ส่งขึ้นชีตเบื้องหลัง
  // เปิดเว็บเดี่ยว ๆ (ไม่มีสะพาน) = ไม่มีที่เก็บกลาง ต้องใช้ทางเดิม คือยิงชีตตรงแล้วรอ (1.6–56 วิ)
  function shareFirst() {
    return !!(window.pharmoneSide && window.pharmoneSide.issue && window.ConsultSync);
  }

  // ใบใหม่: ขอเลขจากที่เก็บกลาง + เขียนใบลงไป ในจังหวะเดียว
  function issueToShare(data, silent) {
    return Promise.resolve().then(function () { return window.pharmoneSide.issue(data); })
      .then(function (r) {
        if (!r || !r.ok) return issueFallback(data, silent, (r && r.error) || 'ไม่ทราบสาเหตุ');
        var no = (r.data && r.data.formNo) || '';
        setFormNo(no);
        setRev('');
        setBase((r.data && r.data.stamp) || '');
        if (!silent) toast('บันทึกแล้ว · เลขฟอร์ม ' + no);
        window.ConsultSync.push(Object.assign({}, data, { formNo: no, sheetNew: true }));
        return no;
      }, function (err) { return issueFallback(data, silent, err.message); });
  }

  // ที่เก็บกลางเข้าไม่ถึง (แชร์ล่ม/เน็ตใน รพ. มีปัญหา) — ยังต้องออกเลขแล้วพิมพ์ใบส่งหอให้ได้
  // ถอยไปใช้ทางเดิม: ให้ชีตออกเลขให้ ช้ากว่ามาก (1.6–56 วิ) แต่ดีกว่าพิมพ์ใบไม่ได้เลย
  // สำเนาลงแชร์ตามเก็บทีหลังด้วย keepCopy เหมือนทางเดิมทุกอย่าง
  function issueFallback(data, silent, why) {
    if (!url()) { alert('ออกเลข/บันทึกไม่สำเร็จ: ' + why); return null; }
    toast('ที่เก็บกลางมีปัญหา — ขอเลขจากชีตแทน (อาจช้า)');
    return saveViaSheet(data, silent);
  }

  // ใบที่มีเลขแล้ว: ทับสำเนาในที่เก็บกลาง แล้วส่งขึ้นชีตตามไป
  // force = ผู้ใช้ตอบในกล่องถามแล้วว่าให้ทับ (ครั้งแรกส่ง _base ไปให้ main ตรวจว่ามีใครแก้แซงไหม)
  function saveToShare(data, silent, force) {
    var body = Object.assign({}, data, { _base: getBase() });
    if (force) body._force = true;
    return Promise.resolve().then(function () { return window.pharmoneSide.saveCopy(body); })
      .then(function (r) {
        if (r && r.ok === false && r.error === 'conflict') {
          if (!(window.ConsultAsk && window.ConsultAsk.overwrite)) {
            alert('ใบนี้ถูกผู้อื่นแก้ไปแล้ว — ดึงใบขึ้นมาใหม่ก่อนบันทึก');
            return null;
          }
          return window.ConsultAsk.overwrite(r.data).then(function (yes) {
            return yes ? saveToShare(data, silent, true) : null;
          });
        }
        if (!r || !r.ok) { alert('บันทึกไม่สำเร็จ: ' + ((r && r.error) || 'ไม่ทราบสาเหตุ')); return null; }
        setBase((r.data && r.data.stamp) || '');
        if (!silent) toast('อัปเดตแล้ว · เลขฟอร์ม ' + data.formNo);
        window.ConsultSync.push(Object.assign({}, data, { sheetNew: !!(r.data && r.data.sheetNew) }));
        return data.formNo;
      }, function (err) { alert('บันทึกไม่สำเร็จ: ' + err.message); return null; });
  }

  // บันทึก: ถ้ามีเลขฟอร์มแล้ว = อัปเดตแถวเดิม, ถ้ายังไม่มี = ออกเลขใหม่
  // (ตรวจช่องจำเป็นแล้วที่ปุ่มก่อนเรียกฟังก์ชันนี้)
  function save(silent) {
    var data = collect();
    if (shareFirst()) return getFormNo() ? saveToShare(data, silent) : issueToShare(data, silent);
    return saveViaSheet(data, silent);
  }

  // ทางเดิม: ยิงชีตแล้วรอ (ใช้ตอนเปิดเว็บเดี่ยว ๆ และตอนที่เก็บกลางล่ม)
  function saveViaSheet(data, silent) {
    if (!getOp()) setOp(ConsultApi.newOp());
    data._op = getOp();
    return ConsultApi.post(data).then(function (r) {
      setOp('');
      if (r && r.ok) {
        setFormNo(r.formNo);
        setRev(r.rev);
        keepCopy(Object.assign({}, data, { formNo: r.formNo }));
        if (!silent) toast((r.mode === 'update' ? 'อัปเดตแล้ว' : 'บันทึกแล้ว') + ' · เลขฟอร์ม ' + r.formNo);
        return r.formNo;
      }
      if (r && r.error === 'conflict') {
        if (r.row) apply(r.row);
        alert('ข้อมูลฟอร์มนี้ถูกผู้ใช้อื่นแก้ไขไปก่อนแล้ว\nระบบดึงข้อมูลล่าสุดมาให้แล้ว — กรุณาตรวจ/แก้ไขแล้วบันทึกอีกครั้ง');
        return null;
      }
      if (r && r.error === 'no_data') { alert('ยังไม่มีข้อมูลให้บันทึก'); return null; }
      alert('บันทึกไม่สำเร็จ: ' + ((r && r.error) || 'ไม่ทราบสาเหตุ'));
      return null;
    }).catch(function (err) {
      alert('บันทึกไม่สำเร็จ: ' + err.message);
      return null;
    });
  }

  // เวลาพิมพ์ = จุดเริ่มนับ "หอส่งใบคืนภายใน 24 ชม." (ผู้ใช้สั่ง 10 ธ.ค. 2569)
  // ยิงหลัง window.print() เสมอ แล้วไม่รอผล: การเก็บเวลาพิมพ์พลาดห้ามขั้นการพิมพ์เด็ดขาด
  // (หน้าเว็บเดี่ยว ๆ ไม่มี pharmoneSide = ไม่เก็บ ไม่พัง)
  function notePrinted(no) {
    var f = String(no || getFormNo() || '').trim();
    if (!f || !(window.pharmoneSide && window.pharmoneSide.printed)) return;
    Promise.resolve().then(function () { return window.pharmoneSide.printed(f); })
      .catch(function () { /* เก็บเวลาพิมพ์ไม่ได้ กระดาษออกไปแล้ว ห้ามรบกวนคนกดปุ่ม */ });
  }

  // ออกเลขตอนปริ้น: ถ้ายังไม่มีเลข ให้บันทึก(ออกเลข)ก่อน แล้วค่อยพิมพ์
  function issueAndPrint() {
    // มีที่เก็บกลาง = ออกเลขได้เองแม้ยังไม่ได้ตั้ง URL ชีต (ชีตตามไปทีหลัง)
    if (getFormNo() || (!url() && !shareFirst())) {
      window.print();
      notePrinted();
      return Promise.resolve();
    }
    return save(true).then(function (no) {
      if (!no && !window.confirm('ออกเลข/บันทึกไม่สำเร็จ — พิมพ์โดยไม่มีเลขฟอร์มหรือไม่?')) return;
      window.print();
      notePrinted(no);
    });
  }

  // แจ้งผลแบบไม่บล็อก (toast มุมล่าง) สำหรับ success — ลดความรู้สึกหน่วง
  function toast(msg) {
    var t = document.getElementById('__toast');
    if (!t) {
      t = document.createElement('div');
      t.id = '__toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  // กันกดซ้ำระหว่างรอ server (กันส่งซ้ำ→ข้อมูลซ้ำ) + แสดงสถานะ "กำลัง…" บนปุ่ม
  var _inflight = false;
  function runExclusive(btn, label, fn) {
    if (_inflight) return;
    _inflight = true;
    var prevText, wasDisabled;
    if (btn) { prevText = btn.textContent; wasDisabled = btn.disabled; btn.textContent = label; btn.disabled = true; }
    var done = function () {
      _inflight = false;
      if (btn) { btn.textContent = prevText; btn.disabled = wasDisabled; }
    };
    Promise.resolve().then(fn).then(done, done);
  }

  // ===== modal ดึงข้อมูลผู้ป่วย (ดึงจาก server ล่าสุด 10, ค้นหาผ่าน server) =====
  // สถานะรับใบคืนมีเฉพาะใบที่มีสำเนาบนแชร์ (ใบที่ค้นเจอในชีตเฉย ๆ ไม่มีสถานะให้โชว์)
  function backHtml(r) {
    if (!r._store) return '';
    if (r.returnedAt) return ' · <span class="rec-back rb-ok">✓ รับคืนแล้ว</span>';
    return ' · <span class="rec-back rb-wait">● ยังไม่ได้รับใบคืน</span>';
  }

  function renderRecords(rows, meta) {
    var box = document.getElementById('loadList');
    if (!box) return;
    if (!rows || !rows.length) { box.innerHTML = '<div class="modal-empty">ไม่พบรายการ</div>'; return; }
    var head = (meta && window.ConsultFind && window.ConsultFind.meta) ? window.ConsultFind.meta(meta) : '';
    box.innerHTML = head ? '<div class="modal-note">' + esc(head) + '</div>' : '';
    rows.forEach(function (r) {
      var div = document.createElement('div');
      div.className = 'rec';
      var sub = [r.date, r.ptype, r.ward].filter(Boolean).join(' · ');
      div.innerHTML = '<span class="rec-no">' + esc(r.formNo) + '</span>' +
        '<div class="rec-main"><div class="rec-name">' + esc(r.name || '(ไม่ระบุชื่อ)') +
        '</div><div class="rec-sub">' + esc(sub) + backHtml(r) + '</div></div>';
      div.addEventListener('click', function () {
        if (r._store) {
          // ใบจากสำเนาบนแชร์ส่งมาแค่ช่องที่ใช้โชว์ — ดึงของจริงผ่านทางเดียวกับแผงประวัติ
          // (ทางนั้นรอ _rev จากชีตก่อน บันทึกทับงานคนอื่นไม่ได้) · ห้ามยิง consult:loaded ตัวนั้นจะยกเลิกการดึง
          closeModal();
          if (typeof consultOpenForm === 'function') consultOpenForm(r.formNo);
          return;
        }
        apply(r);
        // บอก module อื่นว่าใบบนจอเปลี่ยนด้วยทางนี้แล้ว (consult-open.js เลิกรอชีตของใบก่อนหน้า)
        document.dispatchEvent(new Event('consult:loaded'));
        closeModal();
      });
      box.appendChild(div);
    });
  }

  // คำค้นเก่าที่ตอบช้ากว่าอาจมาทีหลังแล้วทับผลของคำค้นใหม่ → รับเฉพาะผลของคำค้นล่าสุด
  var _searchSeq = 0;
  function searchRecords(q) {
    var seq = ++_searchSeq;
    var box = document.getElementById('loadList');
    if (box) box.innerHTML = '<div class="modal-empty">' + (q ? 'กำลังค้นหา…' : 'กำลังโหลด…') + '</div>';
    // เปิดจาก PharmOne = ค้นจากสำเนาใบบนแชร์ (ชีตช้า 2.5–56 วิ และค้น AN ไม่ได้เพราะไม่มีคอลัมน์ AN)
    var store = (q && window.ConsultFind && window.ConsultFind.search) ? window.ConsultFind.search(q) : null;
    if (store) {
      store.then(function (d) {
        if (seq !== _searchSeq) return;
        renderRecords((d.rows || []).map(function (r) { r._store = true; return r; }), d);
      }).catch(function (err) {
        if (seq !== _searchSeq) return;
        if (box) box.innerHTML = '<div class="modal-empty">ค้นไม่สำเร็จ: ' + esc(err.message) + '</div>';
      });
      return;
    }
    getList(q).then(function (r) {
      if (seq !== _searchSeq) return;
      renderRecords((r && r.ok && r.rows) ? r.rows : []);
    }).catch(function (err) {
      if (seq !== _searchSeq) return;
      if (box) box.innerHTML = '<div class="modal-empty">โหลดไม่สำเร็จ: ' + esc(err.message) + '</div>';
    });
  }

  // q = คำค้นตั้งต้นจากช่องบนแถบ (js/consult-find.js) — ไม่ส่งมา = รายการล่าสุดเหมือนกดปุ่มดึงใบ
  function openModal(q) {
    if (!url()) { alert('ยังไม่ได้ตั้งค่า URL ใน js/config.js'); return; }
    var m = document.getElementById('loadModal');
    if (!m) return;
    var pre = String(q || '');
    m.style.display = 'flex';
    var search = document.getElementById('loadSearch');
    if (search) { search.value = pre; search.focus(); search.select(); }
    searchRecords(pre);
  }

  function closeModal() {
    var m = document.getElementById('loadModal');
    if (m) m.style.display = 'none';
  }

  function init() {
    var bp = document.getElementById('btnPrint');
    if (bp) bp.addEventListener('click', function () { if (checkValid()) runExclusive(bp, 'กำลังออกเลข…', issueAndPrint); });
    var bs = document.getElementById('btnSave');
    if (bs) bs.addEventListener('click', function () { if (checkValid()) runExclusive(bs, 'กำลังบันทึก…', function () { return save(false); }); });
    var bl = document.getElementById('btnLoad');
    if (bl) bl.addEventListener('click', function () { openModal(''); });

    var lc = document.getElementById('loadModalClose');
    if (lc) lc.addEventListener('click', closeModal);
    var ls = document.getElementById('loadSearch');
    if (ls) {
      var searchTimer;
      ls.addEventListener('input', function (e) {
        var v = e.target.value.trim();
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { searchRecords(v); }, 350); // debounce กันยิง server ทุกตัวอักษร
      });
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

    // ล้างใบแล้ว QR ของใบเก่าต้องหายไปด้วย (doClear เขียน span เลขใบตรง ๆ ไม่ผ่าน setFormNo)
    document.addEventListener('consult:cleared', function () { setRev(''); setOp(''); setBase(''); setFormNo(''); });

    loadPharmacists();
    loadWards();
  }

  // js/prefill.js เติมฟอร์มด้วยตัวเดียวกับปุ่ม "ดึงด้วยเลขฟอร์ม" — ตัวเติมมีชุดเดียว จะได้ไม่เพี้ยนกัน
  // AN บนใบ (ผู้ใช้สั่ง 1 ธ.ค. 2569) — กรอกเองไม่ได้ และไม่ได้อยู่ใน 15 ช่องที่ส่งขึ้นชีต
  // ใบใหม่: มาจากการนอนที่แผงข้างกำลังโชว์ · ใบเก่า: มาจากสำเนาบนแชร์ (ชีตไม่มีคอลัมน์ AN)
  function anValue() {
    var el = q('[data-f="an"]');
    return el ? el.value.trim() : '';
  }
  function setAn(v) {
    var el = q('[data-f="an"]');
    if (el) el.value = v == null ? '' : String(v);
  }

  // setRev/getFormNo: consult-open.js ใช้ตอนดึงใบเก่ามาแก้ — รับ _rev จากชีตมาแปะใบที่โชว์อยู่
  window.ConsultForm = {
    apply: apply, collect: collect, validate: validate,
    setRev: setRev, getFormNo: getFormNo, setAn: setAn, setBase: setBase, getBase: getBase,
  };

  // ช่องค้นหาบนแถบบน (js/consult-find.js) สั่งเปิดหน้าต่างผลค้นหาพร้อมคำค้นที่พิมพ์มา
  window.ConsultLoad = { open: openModal, search: searchRecords };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
