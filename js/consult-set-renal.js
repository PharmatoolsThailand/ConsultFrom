// วาดตัวแก้ตารางปรับขนาดยาตามไต ของหน้าตั้งค่าบนใบ — ยาทุกตัวที่กำกับไว้ ทั้ง ATB และยาอื่น
// วาดอย่างเดียว ไม่บันทึกเอง — รายการ/ค่าตั้งอยู่ที่ js/consult-set.js · ตัวแก้อยู่ที่ js/consult-set-edit.js
//
// โครงตารางชุดเดียวกับหน้า ATB (src/js/atb/atb-renal.js):
//   แถว = ช่วง CrCl + แถวตายตัว HD/CAPD/CRRT · คอลัมน์ = ขนาดยาตั้งต้น 1 ชุด · ช่อง = ขนาดที่ปรับแล้ว
// ยาตัวเดียวมีขนาดตั้งต้นได้หลายชุดตามข้อบ่งใช้ จึงต้องเป็นคอลัมน์ ไม่ใช่ค่าเดียว
(function () {
  var esc = function (s) { return window.ConsultSideRender.esc(s); };
  var FIXED = [['hd', 'HD'], ['capd', 'CAPD'], ['crrt', 'CRRT']];

  function val(v) { return v == null ? '' : String(v); }

  function inp(part, v, cls, extra) {
    return '<input type="text" class="sr-in' + (cls ? ' ' + cls : '') + '" data-part="' + esc(part) +
      '" value="' + esc(val(v)) + '"' + (extra || '') + '>';
  }

  // ช่องข้อความในตาราง = textarea บรรทัดเดียวที่ยืดเองเมื่อข้อความยาว (ผู้ใช้กำหนด 4 พ.ย. 2569)
  // ขนาดยาบางช่องยาวมาก (เช่น MIC < 16 / MIC > 16) ถ้าเป็น <input> จะเห็นแค่ท่อนเดียว ต้องเลื่อนอ่าน
  // ขึ้นบรรทัดใหม่จริงไม่ได้ (กันไว้ที่ keydown) เพราะ main ยุบ \n เป็นช่องว่างตอนเก็บอยู่แล้ว
  function tin(part, v, cls, ph) {
    return '<textarea rows="1" class="sr-in' + (cls ? ' ' + cls : '') + '" data-part="' + esc(part) +
      '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(val(v)) + '</textarea>';
  }

  // หัวคอลัมน์ 2 บรรทัด: ข้อบ่งใช้ก่อน แล้วค่อยขนาดยาปกติ (ผู้ใช้กำหนด 4 พ.ย. 2569)
  // ทั้งคู่ไปอยู่ในวงเล็บบนใบ
  function headHtml(regs) {
    return '<tr><th class="sr-band">ช่วง CrCl (ml/min)</th>' + regs.map(function (g) {
      return '<th data-reg="' + esc(g.id) + '">' +
        '<div class="sr-coltop">' +
        tin('why', g.why, 'sr-ind', 'ข้อบ่งใช้… (ไม่ใส่ก็ได้)') +
        '<button type="button" class="sr-x" data-act="regdel" data-reg="' + esc(g.id) +
        '" title="ลบคอลัมน์นี้">✕</button></div>' +
        '<div class="sr-dose">' +
        tin('label', g.label, 'sr-lbl', 'ขนาดยาปกติ เช่น 1 g IV q 8 hr') + '</div></th>';
    }).join('') + '</tr>';
  }

  function bandRow(b, regs, i) {
    var cells = regs.map(function (g) {
      return '<td data-reg="' + esc(g.id) + '">' + tin('d' + i, g.doses[i], '', '—') + '</td>';
    }).join('');
    return '<tr data-band="' + esc(b.id) + '"><td class="sr-band">' +
      inp('lo', b.lo, 'sr-num', ' inputmode="numeric" placeholder="ต่ำ"') + ' – ' +
      inp('hi', b.hi, 'sr-num', ' inputmode="numeric" placeholder="สูง"') +
      '<button type="button" class="sr-x" data-act="banddel" data-band="' + esc(b.id) +
      '" title="ลบแถวนี้">✕</button></td>' + cells + '</tr>';
  }

  function fixedRow(f, regs) {
    return '<tr><td class="sr-band sr-fix">' + f[1] + '</td>' + regs.map(function (g) {
      return '<td data-reg="' + esc(g.id) + '">' + tin(f[0], g[f[0]], '', '—') + '</td>';
    }).join('') + '</tr>';
  }

  function tableHtml(e) {
    var regs = e.regs || [];
    if (!regs.length) {
      return '<div class="set-note">ยังไม่มีคอลัมน์ขนาดยาตั้งต้น — กด “+ เพิ่มขนาดยาตั้งต้น” ก่อน' +
        ' แล้วค่อยเพิ่มช่วง CrCl</div>';
    }
    return '<table class="sr-tb"><thead>' + headHtml(regs) + '</thead><tbody>' +
      (e.bands || []).map(function (b, i) { return bandRow(b, regs, i); }).join('') +
      FIXED.map(function (f) { return fixedRow(f, regs); }).join('') +
      '</tbody></table>';
  }

  // ปลายช่วงว่าง = ไม่จำกัดด้านนั้น · กฎเดียวกับฝั่ง PharmOne (atbRenalBandLabel)
  function filled(e) {
    if (!e) return false;
    if ((e.bands || []).length) return true;
    return (e.regs || []).some(function (g) {
      return FIXED.some(function (f) { return !!String(g[f[0]] || '').trim(); });
    });
  }

  function editedText(e) {
    var at = String((e && e.at) || '');
    if (!at) return '';
    var d = new Date(at);
    if (isNaN(d.getTime())) return '';
    var day = d.getDate() + '/' + (d.getMonth() + 1) + '/' + (d.getFullYear() + 543);
    return 'แก้ล่าสุด ' + day + (e.by ? ' โดย ' + e.by : '');
  }

  // 1 แถว = 1 ยา · กดแล้วเปิดป๊อปอัปแก้ทีละตัว (ผู้ใช้กำหนด 4 พ.ย. 2569 — กางในหน้าแล้วอ่านยาก)
  function rowHtml(key, e) {
    var atb = e.grp === 'atb';     // ตารางเดียวกันกับที่หน้า ATB เห็น — แก้ที่นี่ได้ แต่ต้องรู้ว่ามีผลที่นั่นด้วย
    return '<button type="button" class="sr-h" data-act="open" data-k="' + esc(key) + '">' +
      '<b>' + esc(e.name || key) + '</b>' +
      (atb ? '<span class="sr-grp" title="อยู่ในรายการ Renal Adjusted ATB ด้วย' +
        ' — แก้ที่นี่แล้วหน้า ATB เห็นตารางเดียวกันนี้">ATB</span>' : '') +
      (filled(e) ? '' : '<span class="sr-none">ยังไม่ได้ใส่ตาราง</span>') +
      '<span class="sr-by">' + esc(editedText(e)) + '</span>' +
      '<span class="sr-go">แก้ไข</span></button>';
  }

  // เนื้อในป๊อปอัป: ตาราง → ปุ่มเพิ่มแถว/คอลัมน์ → หมายเหตุ/อ้างอิง
  // ช่องหมายเหตุ/อ้างอิงยืดตามข้อความเอง (ตัวยืดอยู่ใน consult-set-edit.js) จึงไม่ต้องเลื่อนดูในช่องแคบ ๆ
  function editHtml(e, max) {
    var m = max || {};
    return tableHtml(e) +
      '<div class="sr-foot">' +
        '<button type="button" class="sr-btn" data-act="bandadd"' +
          ((e.bands || []).length >= (m.bands || 14) ? ' disabled' : '') + '>+ เพิ่มช่วง CrCl</button>' +
        '<button type="button" class="sr-btn" data-act="regadd"' +
          ((e.regs || []).length >= (m.regs || 6) ? ' disabled' : '') + '>+ เพิ่มขนาดยาตั้งต้น</button>' +
      '</div>' +
      '<div class="sr-tas">' +
        '<label class="sr-tal">หมายเหตุใต้ตาราง' +
          '<textarea class="sr-ta" data-part="note" rows="2" placeholder="เช่น ** แนะนำให้ Loading dose ก่อน — ขึ้นบรรทัดใหม่ได้">' +
          esc(val(e.note)) + '</textarea></label>' +
        '<label class="sr-tal">อ้างอิง' +
          '<textarea class="sr-ta" data-part="ref" rows="2" placeholder="เช่น อ้างอิง : … — ขึ้นบรรทัดใหม่ได้">' +
          esc(val(e.ref)) + '</textarea></label>' +
      '</div>';
  }

  // ยาที่ยังไม่ได้อยู่ในรายการ — ขึ้นเฉพาะตอนพิมพ์ค้น (บัญชียา รพ. เป็นพันรายการ)
  function addHtml(found, q, busy) {
    if (!q) return '';
    if (busy) return '<div class="sr-addh">เพิ่มจากบัญชียา รพ.</div><div class="set-note">กำลังค้น…</div>';
    var f = found || { rows: [] };
    var rows = f.rows.map(function (d) {
      return '<div class="sr-add"><span class="sr-add-n">' + esc(d.generic) + '</span>' +
        '<span class="sr-add-s">' + esc(d.name) + '</span>' +
        '<button type="button" class="sr-btn" data-act="add" data-k="' + esc(d.key) +
        '" data-name="' + esc(d.generic) + '">+ เพิ่มเข้ารายการ</button></div>';
    }).join('');
    return '<div class="sr-addh">เพิ่มจากบัญชียา รพ.</div>' +
      (rows || '<div class="set-note">ไม่พบชื่อนี้ในบัญชียา รพ. (หรืออยู่ในรายการแล้ว)</div>');
  }

  window.ConsultSetRenal = {
    rowHtml: rowHtml, editHtml: editHtml, addHtml: addHtml, filled: filled, FIXED: FIXED,
  };
})();
