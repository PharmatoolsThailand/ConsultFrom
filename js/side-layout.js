'use strict';

// ── โครงแผงซ้าย: แถบกล่องไอคอน + แผงของหมวดที่กดอยู่ (ผู้ใช้สั่ง 10 ธ.ค. 2569) ──
// ของเดิมวาง 3 หมวดต่อกันเป็นแถวเดียว กางพร้อมกันได้ แล้วต้องเลื่อนหาของที่จะใช้
// ใหม่: กล่องไอคอนเรียงลงมาแนวตั้ง เห็นทั้งหมดในจอเดียว → กดกล่องไหน แผงนั้นกางออกมาข้างกล่อง
//   กางได้ทีละหมวด (กดกล่องเดิมซ้ำ = ปิด) · แผงกางแล้วกระดาษเลื่อนไปขวา ไม่ถูกแผงทับ
//
// ประวัติ Consult ย้ายออกจากแผงนี้ไปเป็น "หน้าแรก" ของหน้าต่าง (js/consult-list.js)
// สิ่งที่ตาเปล่าต้องเห็นแม้ปิดแผงทุกหมวด: จำนวนที่บันทึกไว้ของแต่ละหมวด (ป้ายบนกล่อง)
//   แพ้ยาเป็นเรื่องความปลอดภัย ป้ายจึงเป็นสีแดง และ "ไม่มีบันทึก" ต้องเขียนว่าไม่มีบันทึก ไม่ใช่เว้นว่าง
// ชื่อผู้ป่วยไม่ได้ติดอยู่บนแผงแล้ว — กระดาษใบที่อยู่ข้าง ๆ มีชื่อ/HN อยู่บนหัวใบตลอดเวลา

(function () {
  function R() { return window.ConsultSideRender; }
  function esc(s) { return R().esc(s); }

  // ไอคอน SVG (stroke = สีตัวอักษรของกล่อง) ไม่ใช่อิโมจิ — ขนาดคงที่ 22px ทุกเครื่อง
  var SL_ICON = {
    info: '<circle cx="12" cy="8" r="3.2"></circle><path d="M5 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5"></path>',
    alg: '<path d="M12 3.6 2.8 19.4h18.4z"></path><path d="M12 9.4v4.2"></path><path d="M12 16.4v.6"></path>',
    meds: '<rect x="3.2" y="9" width="17.6" height="6" rx="3"></rect><path d="M12 9v6"></path>',
    labs: '<path d="M9 3h6"></path><path d="M10 3v13a2 2 0 0 0 4 0V3"></path><path d="M10 11.5h4"></path>',
  };

  // หมวดในแผง — ลำดับนี้คือลำดับกล่องบนแถบ (ผู้ใช้กำหนดลำดับไว้ในคำสั่ง)
  // rl = ชื่อบนกล่องไอคอน แยกบรรทัดเอง — ปล่อยให้เบราว์เซอร์ตัดเองแล้วได้ "ประวัติการใช้ / ยา"
  var SL_TABS = [
    { id: 'info', t: 'ข้อมูลทั่วไป', rl: ['ข้อมูลทั่วไป'], tip: 'ชื่อ · HN/AN · อายุ · น้ำหนัก/ส่วนสูง · CrCl — กดบรรทัดชื่อเพื่อใส่ลงใบ' },
    { id: 'alg', t: 'ประวัติแพ้ยา', rl: ['ประวัติแพ้ยา'], tip: 'ที่บันทึกไว้ใน HosXP — กดรายการเพื่อใส่ลงใบ' },
    { id: 'meds', t: 'ประวัติการใช้ยา', rl: ['ประวัติ', 'การใช้ยา'], tip: 'กดชื่อยา = ใส่ชื่อยา · กดบรรทัดวิธีใช้ = ใส่ชื่อยา + วิธีใช้' },
    { id: 'labs', t: 'ผลทางห้องปฏิบัติการ', rl: ['ผลทาง', 'ห้องปฏิบัติการ'], tip: 'ที่ปักหมุดไว้อยู่บนสุด · กดค่าใดค่าหนึ่งเพื่อใส่ลงใบ' },
  ];

  // เปิดมาถึงยังไม่กางหมวดไหน — ผู้ใช้สั่งให้เห็น "กล่องไอคอน" ก่อน แล้วค่อยกดเลือก
  // กดกางแล้วจำไว้ต่อเครื่อง (เภสัชแต่ละคนใช้ไม่เหมือนกัน)
  var SL_OPEN = { form: '', allergy: 'alg' };

  function slOpenDefault(kind) { return SL_OPEN[kind] == null ? SL_OPEN.form : SL_OPEN[kind]; }

  function slTabs() { return SL_TABS; }

  // ── ป้ายบนกล่อง ──
  // n = ข้อความบนป้าย · kind: alert = มีของที่ต้องระวัง (แพ้ยา) · none = ไม่มีบันทึก
  function slBadge(b, id) {
    if (id === 'alg') {
      var n = ((b.allergy || {}).rows || []).length;
      return n ? { n: String(n), kind: 'alert' } : { n: '—', kind: 'none' };
    }
    if (id === 'meds') {
      var m = ((b.meds || {}).rows || []).length;
      return m ? { n: String(m), kind: '' } : { n: '—', kind: 'none' };
    }
    if (id === 'labs') {
      var g = ((b.labs || {}).grid) || {};
      var l = (g.rows || []).length;
      return l ? { n: String(l), kind: '' } : { n: '—', kind: 'none' };
    }
    return null;
  }

  function slRailHtml(b, open) {
    return '<nav class="side-rail" id="sideRail" aria-label="หมวดข้อมูลผู้ป่วย">' +
      SL_TABS.map(function (s) {
        var bd = slBadge(b, s.id);
        return '<button type="button" class="rl' + (open === s.id ? ' on' : '') + '"' +
          ' data-sec="' + s.id + '" aria-expanded="' + (open === s.id ? 'true' : 'false') + '"' +
          R().tip(s.tip) + '>' +
          '<svg class="rl-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SL_ICON[s.id] + '</svg>' +
          (s.rl || [s.t]).map(function (l) { return '<span class="rl-t">' + esc(l) + '</span>'; }).join('') +
          (bd ? '<span class="rl-n' + (bd.kind ? ' rl-n-' + bd.kind : '') + '">' + esc(bd.n) + '</span>' : '') +
        '</button>';
      }).join('') + '</nav>';
  }

  // ── หมวด "ข้อมูลทั่วไป" ──
  // บรรทัดชื่อยังคลิกใส่ลงใบได้เหมือนเดิม (data-ins)
  function slInfoHtml(b) {
    var p = b.patient || {};
    var id = ['HN ' + (p.hn || '—')];
    if (p.an) id.push('AN ' + esc(p.an));
    if (p.ptype) id.push(esc(p.ptype));
    if (p.ward) id.push(esc(p.ward));
    var body = [];
    if (p.weight) body.push(esc(p.weight) + ' kg');
    if (p.height) body.push(esc(p.height) + ' cm');
    var age = [p.sexText || '', p.age ? p.age + ' ปี' : ''].filter(Boolean).join(' ');
    return '<div class="sp-head">' +
      '<div class="sp-id"' + R().ins(p.ins) + '>' +
        '<div class="sp-name">' + esc(p.name || '—') +
          (age ? '<span class="sp-age">' + esc(age) + '</span>' : '') + '</div>' +
        '<div class="sp-sub">' + id.join(' · ') + '</div>' +
        (body.length ? '<div class="sp-sub">' + body.join(' · ') + '</div>' : '') +
      '</div>' + slCrClHtml(b.crcl) + '</div>';
  }

  // อ่านค่าไม่ได้ต้องเขียนว่าทำไม — ช่องว่างเฉย ๆ ทำให้เข้าใจผิดว่าไตปกติ
  function slCrClHtml(c) {
    var o = c || {};
    if (o.value == null) {
      return '<div class="sp-crcl-row"><span class="sp-crcl sp-crcl-no"' + R().tip(o.why || '') +
        '>CrCl —</span><span class="sp-crcl-w">' + esc(o.why || 'ไม่มีค่า Cr ที่ใช้คิดได้') + '</span></div>';
    }
    var tip = ['Cr ' + (o.scr == null ? '—' : o.scr), o.at ? 'เมื่อ ' + o.at : '', o.stage]
      .filter(Boolean).join(' · ');
    return '<div class="sp-crcl-row"><span class="sp-crcl"' + R().tip(tip) + '>CrCl ' +
      esc(String(o.value)) + '</span><span class="sp-crcl-w">' + esc(tip) + '</span></div>';
  }

  // ── หมวด "ประวัติแพ้ยา" ──
  // "ไม่มีบันทึก" ไม่เท่ากับ "ไม่แพ้" — เขียนลงใบแทนกันไม่ได้ จึงกดใส่ไม่ได้
  // ระดับความสัมพันธ์มาจากตาราง allergy_relation ของ HosXP (ในฐานสะกด "Unclassifled")
  var ALG_REL = {
    certain: 'alg-rel-c', probable: 'alg-rel-p', possible: 'alg-rel-m',
    unlikely: 'alg-rel-u', unclassifled: 'alg-rel-x', unclassified: 'alg-rel-x',
  };

  function slAlgRel(v) {
    if (!v) return '<span class="alg-rel alg-rel-no">ไม่ได้ระบุระดับ</span>';
    return '<span class="alg-rel ' + (ALG_REL[String(v).toLowerCase()] || 'alg-rel-x') + '">' +
      esc(v) + '</span>';
  }

  // ช่องว่างไม่ซ่อน: "ไม่ได้บันทึกไว้" กับ "ไม่มี" คนละเรื่อง และทุกการ์ดสูงเท่ากันอ่านไล่ลงมาง่ายกว่า
  function slAlgField(k, v) {
    return '<span class="alg-f"><span class="alg-k">' + k + '</span>' +
      (v ? '<span class="alg-v">' + esc(v) + '</span>'
         : '<span class="alg-v alg-vno">— ไม่ได้บันทึกไว้</span>') + '</span>';
  }

  function slAlgHtml(b) {
    var rows = ((b.allergy || {}).rows) || [];
    if (!rows.length) {
      return '<div class="sc-note">ไม่มีบันทึกการแพ้ยาใน HosXP<br>' +
        '<b>ไม่มีบันทึก ไม่ได้แปลว่าไม่แพ้</b> — ถามผู้ป่วยก่อนเขียนลงใบ</div>';
    }
    return '<div class="alg-list">' + rows.map(function (r) {
      return '<button type="button" class="alg-r"' + R().ins(r.ins) +
        R().tip('กดเพื่อใส่ลงใบ') + '>' +
        '<span class="alg-h"><span class="alg-a">' + esc(r.agent) + '</span>' +
          slAlgRel(r.relation) + '</span>' +
        slAlgField('อาการ', r.symptom) +
        slAlgField('หมายเหตุ', r.note) +
        slAlgField('รายงาน', r.reportDate) +
      '</button>';
    }).join('') + '</div>';
  }

  function slBodyHtml(b, open) {
    if (open === 'info') return slInfoHtml(b);
    if (open === 'alg') return slAlgHtml(b);
    if (open === 'meds') return R().medsBody(b);
    if (open === 'labs') return R().labsBody(b);
    return '';
  }

  function slTitleOf(id) {
    var hit = SL_TABS.filter(function (s) { return s.id === id; })[0];
    return hit ? hit.t : '';
  }

  // แผงของหมวดที่กางอยู่ — ปิดทุกหมวด = ไม่มีแผง (เหลือแถบกล่องไอคอนกับกระดาษ)
  function slPanelHtml(b, open) {
    if (!open) return '';
    return '<div class="sc-b">' + slBodyHtml(b, open) + '</div>';
  }

  function slSideHtml(b, open) {
    var o = open == null ? slOpenDefault('form') : open;
    return R().notesHtml(b) + slPanelHtml(b, o);
  }

  window.ConsultSideLayout = {
    sideHtml: slSideHtml, openDefault: slOpenDefault, railHtml: slRailHtml,
    panelHtml: slPanelHtml, infoHtml: slInfoHtml, algHtml: slAlgHtml,
    badge: slBadge, tabs: slTabs, titleOf: slTitleOf, SL_TABS: SL_TABS, SL_OPEN: SL_OPEN,
  };
})();
