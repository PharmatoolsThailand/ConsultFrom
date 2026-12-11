// หน้าตั้งค่าของใบ Consult (แท็บที่สองบนแถบด้านบน) — มีเฉพาะตอนเปิดจาก PharmOne
//   ยาปรับตามไต    = ตารางของยาทุกตัวที่กำกับไว้ ทั้ง ATB และยาอื่น (หน้า ATB โชว์เฉพาะของ ATB)
//                    กดชื่อยาในรายการ = เปิดป๊อปอัปแก้ทีละตัว (js/consult-set-edit.js)
//   ข้อความในใบ    = Template ของหัวข้อปรับตามไต/ยาซ้ำซ้อน (แก้จากในป๊อปอัปบนใบก็ได้ ที่นั่นเห็นตัวอย่างจริง)
// ทุกอย่างเก็บในค่าตั้งกลางชุดเดียวกับหน้า ATB — แก้ที่นี่ทุกเครื่องเห็นเหมือนกัน
// เปิดเว็บใบเดี่ยว ๆ (ไม่มี window.pharmoneSide) = ไม่มีแท็บนี้เลย ใบเหมือนเดิมทุกอย่าง
(function () {
  var api = window.pharmoneSide;
  if (!api || !api.getSet) return;

  var R = window.ConsultSetRenal;
  var SET = { renal: {}, tpl: {}, max: {} };
  var UI = { tab: 'form', sub: 'renal', q: '', found: null, busy: false, loaded: false };

  function el(id) { return document.getElementById(id); }
  function esc(s) { return window.ConsultSideRender.esc(s); }
  function toast(msg) { window.ConsultSidePane.toast(msg); }

  function keys() {
    var q = UI.q.toUpperCase().trim();
    return Object.keys(SET.renal).filter(function (k) {
      return !q || (String(SET.renal[k].name || '') + ' ' + k).toUpperCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      return String(SET.renal[a].name || a).localeCompare(String(SET.renal[b].name || b), 'th');
    });
  }

  function renderRenal() {
    var box = el('setRnBody');
    var ks = keys();
    var list = ks.length
      ? ks.map(function (k) { return R.rowHtml(k, SET.renal[k]); }).join('')
      : '<div class="set-note">' + (UI.q ? 'ไม่มียาในรายการที่ตรงกับที่ค้น'
        : 'ยังไม่มียาในรายการ — พิมพ์ชื่อยาที่ช่องค้นด้านบนแล้วกด “+ เพิ่มเข้ารายการ”') + '</div>';
    // ผลค้นจาก main เป็นของตอนนั้น — ยาที่เพิ่งเพิ่มเข้ารายการต้องหายจากรายการเสนอทันที ไม่ต้องรอค้นใหม่
    var found = UI.found && { rows: UI.found.rows.filter(function (d) { return !SET.renal[d.key]; }) };
    box.innerHTML = list + R.addHtml(found, UI.q.trim(), UI.busy);
  }

  // ไม่มีตัวอย่างข้อความจริงในหน้านี้: ค่าทุกช่องเป็นของผู้ป่วยรายนั้น ๆ
  // เอาข้อมูลสมมติมาโชว์แล้วแยกไม่ออกว่าอันไหนของจริง — ดูตัวอย่างสดได้ในป๊อปอัป Consult ของยาแต่ละตัว
  function renderTpl() {
    var box = el('setTplBody');
    box.innerHTML = '<div class="set-note">กดชื่อช่องเพื่อแทรกตรงตำแหน่งเคอร์เซอร์ ·' +
      ' บรรทัดที่มีช่องแต่ผู้ป่วยรายนั้นไม่มีข้อมูล จะถูกตัดทั้งบรรทัด ·' +
      ' ข้อความจริงดูได้ในป๊อปอัป Consult ของยาแต่ละตัว</div>' +
      [['dose', 'ปรับขนาดยาตามการทำงานของไต'], ['dup', 'รายการยาที่ซ้ำซ้อน']].map(function (t) {
        var d = SET.tpl[t[0]] || { text: '', own: false, vars: [] };
        return '<div class="st-c">' +
          '<div class="st-h"><b>' + esc(t[1]) + '</b>' +
            '<span class="st-t' + (d.own ? ' is-own' : '') + '">' +
            (d.own ? 'แก้ไว้เอง' : 'ข้อความตั้งต้น') + '</span><span class="st-gap"></span>' +
            (d.own ? '<button type="button" class="sr-btn" data-tplreset="' + t[0] +
              '">คืนข้อความตั้งต้น</button>' : '') +
          '</div>' +
          '<div class="st-toks">' + (d.vars || []).map(function (v) {
            return '<button type="button" class="st-tok" data-tok="' + esc(v.k) + '" data-for="' + t[0] +
              '" title="' + esc(v.d) + '">{' + esc(v.k) + '}</button>';
          }).join('') + '</div>' +
          '<textarea class="st-ta" data-tpl="' + t[0] + '" rows="6" spellcheck="false">' +
          esc(d.text) + '</textarea></div>';
      }).join('');
  }

  function render() {
    el('setRenal').hidden = UI.sub !== 'renal';
    el('setTpl').hidden = UI.sub !== 'tpl';
    Array.prototype.forEach.call(document.querySelectorAll('#pageSet [data-set]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-set') === UI.sub);
    });
    if (UI.sub === 'tpl') renderTpl(); else renderRenal();
  }

  function load(done) {
    api.getSet().then(function (res) {
      if (!res || !res.ok) { toast('อ่านค่าตั้งไม่สำเร็จ: ' + ((res && res.error) || 'ไม่ทราบสาเหตุ')); return; }
      SET = res.data;
      UI.loaded = true;
      render();
      if (done) done();
    }, function (e) { toast('อ่านค่าตั้งไม่สำเร็จ: ' + e.message); });
  }

  // ── แก้ตาราง ──
  // ตัวแก้อยู่ในป๊อปอัป (js/consult-set-edit.js): แก้ลงร่างก่อน กด "บันทึก" ถึงจะลงค่าตั้งกลาง
  // หน้านี้มีหน้าที่แค่เปิดให้ถูกตัว แล้วรับก้อนใหม่กลับมาวาดรายการ
  function edit(key, entry, name) {
    window.ConsultSetEdit.open({
      key: key, name: name || (entry && entry.name) || '',
      atb: !!(entry && entry.grp === 'atb'), entry: entry || null, max: SET.max,
      onSaved: function (data) { SET = data; render(); },
    });
  }

  function act(btn) {
    var k = btn.getAttribute('data-k');
    var what = btn.getAttribute('data-act');
    if (what === 'open') return edit(k, SET.renal[k]);
    if (what === 'add') return edit(k, null, btn.getAttribute('data-name'));
  }

  function tplSave(topic, text) {
    api.saveTpl(topic, text).then(function (res) {
      if (!res || !res.ok) { toast('บันทึกข้อความไม่สำเร็จ: ' + ((res && res.error) || 'ไม่ทราบสาเหตุ')); return; }
      toast('บันทึกข้อความในใบแล้ว');
      load();
    }, function (e) { toast('บันทึกข้อความไม่สำเร็จ: ' + e.message); });
  }

  function showTab(tab) {
    UI.tab = (tab === 'set' || tab === 'rep') ? tab : 'form';
    el('appMain').hidden = UI.tab !== 'form';
    el('pageSet').hidden = UI.tab !== 'set';
    var rep = el('pageRep');
    if (rep) rep.hidden = UI.tab !== 'rep';
    Array.prototype.forEach.call(document.querySelectorAll('#topTabs [data-tab]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === UI.tab);
    });
    syncBars();
    if (UI.tab === 'set' && !UI.loaded) load(); else if (UI.tab === 'set') render();
    if (UI.tab === 'rep' && typeof consultReportShow === 'function') consultReportShow();
  }

  // แถบของใบ (ปุ่มบันทึก/พิมพ์/ล้าง) กับแถบสลับหน้า สลับกันขึ้น: อยู่ในใบ = แถบของใบ · ที่เหลือ = แท็บ
  // ค่าตั้ง/รายงานบันทึกเองอยู่แล้ว ไม่ต้องมีปุ่มของใบให้กดผิด (ผู้ใช้กำหนด 3 พ.ย. 2569)
  function syncBars() {
    var L = window.ConsultList;
    var inForm = UI.tab === 'form' && (!L || L.view() === 'form');
    var tabs = el('topTabs');
    if (tabs) tabs.hidden = inForm;
    var fb = el('formBar');
    if (fb) fb.hidden = !inForm;
  }

  // กดใบในประวัติ/หน้ารายงาน = ต้องเด้งกลับมาหน้า Consult ให้เอง (js/consult-open.js เรียกตัวนี้)
  window.consultShowTab = showTab;
  window.consultSyncBars = syncBars;

  function init() {
    var tabs = el('topTabs');
    if (!tabs) return;
    syncBars();
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (b) showTab(b.getAttribute('data-tab'));
    });

    if (typeof consultReportInit === 'function') consultReportInit();
    if (typeof consultViewInit === 'function') consultViewInit();
    if (typeof consultOpenInit === 'function') consultOpenInit();

    var page = el('pageSet');
    page.addEventListener('click', function (e) {
      var sub = e.target.closest('[data-set]');
      if (sub) { UI.sub = sub.getAttribute('data-set'); return render(); }
      var rs = e.target.closest('[data-tplreset]');
      if (rs) return tplSave(rs.getAttribute('data-tplreset'), '');
      var tok = e.target.closest('[data-tok]');
      if (tok) {
        var ta = page.querySelector('[data-tpl="' + tok.getAttribute('data-for') + '"]');
        if (!ta) return;
        var txt = '{' + tok.getAttribute('data-tok') + '}';
        var s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + txt + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + txt.length;
        ta.focus();
        return;
      }
      var btn = e.target.closest('[data-act]');
      if (btn && !btn.disabled) act(btn);
    });
    // ข้อความในใบยังบันทึกตอนออกจากช่องเหมือนเดิม (ช่องเดียว ไม่มีตารางให้วาดใหม่)
    page.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-tpl')) return tplSave(t.getAttribute('data-tpl'), t.value);
    });

    var t = null;
    el('setSearch').addEventListener('input', function (e) {
      UI.q = e.target.value;
      clearTimeout(t);      // ค้นในบัญชียาเป็นพันรายการ ยิงทุกตัวอักษรแล้วหน้าหนืด
      t = setTimeout(function () {
        var q = UI.q.trim();
        if (!q) { UI.found = null; UI.busy = false; return renderRenal(); }
        UI.busy = true;
        renderRenal();
        api.findDrugs(q).then(function (res) {
          UI.busy = false;
          UI.found = (res && res.ok) ? res.data : { rows: [] };
          renderRenal();
        }, function () { UI.busy = false; UI.found = { rows: [] }; renderRenal(); });
      }, 180);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
