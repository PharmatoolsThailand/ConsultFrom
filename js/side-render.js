// สร้าง HTML ของแผงข้อมูลผู้ป่วย (ฝั่งซ้ายของใบ) — วาดอย่างเดียว ไม่เรียบเรียงข้อความเอง
// ข้อความที่จะใส่ลงช่อง "รายละเอียดอุบัติการณ์เพิ่มเติม" ติดมากับข้อมูลแล้ว (data-ins)
// คนที่ประกอบข้อความคือ PharmOne (consult/consult-text.js) — อยากเปลี่ยนรูปข้อความต้องแก้ที่นั่น
// เปิดใบเดี่ยว ๆ (ไม่มี PharmOne) จะไม่มีใครเรียกไฟล์นี้เลย
(function () {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // แถวที่คลิกใส่ลงใบได้ต้องมีข้อความจริงเท่านั้น — ไม่มีข้อความ = แสดงเฉย ๆ กดไม่ได้
  function ins(t) { return t ? ' data-ins="' + esc(t) + '" tabindex="0" role="button"' : ''; }
  function tip(t) { return t ? ' title="' + esc(t) + '"' : ''; }
  function dateTip(label, at) { return at ? label + ' ' + at : ''; }

  // แทนค่าลงข้อความ Template — กฎเดียวกับฝั่ง PharmOne (src/js/atb/atb-consult.js: atbConsultFill)
  // ที่นี่ใช้โชว์ตัวอย่างสด ๆ ตอนพิมพ์แก้เท่านั้น · ข้อความจริงที่ลงใบยังประกอบจากฝั่งโน้น
  // มีเทสต์ยึดไว้ว่าผลต้องตรงกับของจริงเสมอ (test/consult-side.test.js)
  function fillTpl(tpl, vars) {
    var out = [];
    String(tpl == null ? '' : tpl).split('\n').forEach(function (line) {
      var miss = false;
      var s = line.replace(/\{([^{}]*)\}/g, function (m, k) {
        var key = k.trim();
        if (!(key in (vars || {}))) return m;          // ชื่อช่องที่ไม่มีจริง = ทิ้งไว้ให้เห็นว่าพิมพ์ผิด
        var v = vars[key];
        if (v == null || v === '') { miss = true; return ''; }
        return v;
      });
      s = s.split('\n').map(function (ln) {
        var lead = (ln.match(/^[ \t]*/) || [''])[0];
        var body = ln.slice(lead.length).replace(/[ \t]+/g, ' ').replace(/[ \t]+$/, '');
        return body ? lead + body : '';
      }).join('\n');
      if (!miss && s) out.push(s);
    });
    return out.join('\n');
  }

  // กล่องแก้ "ข้อความในใบ" (ปุ่ม ⚙ ในป๊อปอัป) — ค่าตั้งใช้ร่วมกันทุกเครื่อง แก้ที่นี่ที่เดียว
  function tplEditHtml(t) {
    return '<div class="rnm-ed">' +
      '<div class="rnm-ed-h">ข้อความที่จะพิมพ์ลงใบ · กดชื่อช่องเพื่อแทรก · ' +
        'บรรทัดไหนมีช่องที่ผู้ป่วยรายนั้นไม่มีข้อมูล บรรทัดนั้นจะถูกตัดทั้งบรรทัด</div>' +
      '<div class="rnm-toks">' + (t.vars || []).map(function (v) {
        return '<button type="button" class="rnm-tok" data-tok="' + esc(v.k) + '"' + tip(v.d) + '>{' +
          esc(v.k) + '}</button>';
      }).join('') + '</div>' +
      '<textarea id="rnmTa" class="rnm-ta" rows="5" spellcheck="false">' + esc(t.text) + '</textarea>' +
      '</div>';
  }

  // ── เนื้อใน popup "ขนาดยาตามการทำงานของไต" (ผู้ใช้กำหนด 3 พ.ย. 2569) ──
  // ชื่อยา + คำสั่งปัจจุบัน · ค่าไตที่ใช้ปรับขนาด · ตารางทั้งตาราง (ติ๊กแถวที่ตรง CrCl ให้ก่อน เปลี่ยนเองได้)
  // ข้อความของแต่ละแถวประกอบมาจาก PharmOne แล้ว (data-ins) — ที่นี่แค่วาด
  function renalModalHtml(r) {
    var cr = r.crcl
      ? 'CrCl ' + r.crcl + ' ml/min' + (r.crclAt ? ' (' + r.crclAt + ')' : '') +
        (r.scr ? ' · SCr ' + r.scr : '') + (r.stage ? ' · ' + r.stage : '')
      : 'ไม่มีค่า CrCl ที่ใช้ปรับขนาดได้';
    var out = '<div class="rnm-top">' +
      '<div class="rnm-drug">' + esc(r.name) + '</div>' +
      '<div class="rnm-sig">คำสั่งปัจจุบัน: ' + esc(r.sig || '(ไม่ทราบวิธีใช้ปัจจุบัน)') + '</div>' +
      '<div class="rnm-cr">' + esc(cr) + '</div></div>';
    if (r.why) out += '<div class="rnm-warn">⚠ ' + esc(r.why) + '</div>';
    if (r.overlap) out += '<div class="rnm-warn">⚠ ช่วง CrCl ในตารางซ้อนกัน — ตรวจที่หน้า ATB</div>';

    var cols = r.cols || [];
    out += '<table class="rnm"><thead><tr>' +
      '<th class="rnm-b">ช่วง CrCl (ml/min)<div class="rnm-cw">หรือ RRT</div></th>' +
      cols.map(function (c) {
        return '<th><div class="rnm-cl">' + esc(c.label) + '</div>' +
          (c.why ? '<div class="rnm-cw">' + esc(c.why) + '</div>' : '') +
          (c.match ? '<div class="rnm-cm">ตรงกับคำสั่งปัจจุบัน</div>' : '') + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      (r.rows || []).map(function (b, i, all) {
        // แถวที่ตารางยังไม่ได้กรอกขนาด เลือกไม่ได้ (ยกไปอ้างบนใบไม่ได้) แต่ต้องเห็นว่ามีช่วงนี้อยู่
        var on = b.ins ? '' : ' disabled';
        // แถวบำบัดทดแทนไตขึ้นต่อท้ายช่วง CrCl — ขีดเส้นคั่นให้รู้ว่าคนละชนิดกัน
        var head = b.mode && !(all[i - 1] || {}).mode ? ' is-rrt' : '';
        return '<tr class="rnm-r' + (b.matched ? ' is-now' : '') + (b.ins ? '' : ' is-off') + head + '">' +
          '<td class="rnm-b"><label><input type="radio" name="rnmBand" value="' + i + '"' + on +
          (b.matched && b.ins ? ' checked' : '') + '><span class="rnm-bt">' + esc(b.range) + '</span>' +
          (b.matched ? '<i class="rnm-nw">ขนาดยาที่แนะนำ</i>' : '') + '</label></td>' +
          b.cells.map(function (d) { return '<td>' + (d ? esc(d) : '—') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';

    if (r.note) out += '<div class="rnm-n">' + esc(r.note) + '</div>';
    if (r.ref) out += '<div class="rnm-ref">' + esc(r.ref) + '</div>';
    out += '<div class="rnm-pv-h">ข้อความที่จะใส่ในช่องรายละเอียด</div>' +
      '<pre class="rnm-pv" id="rnmPrev"></pre>';
    return out;
  }

  // เนื้อใน popup "ยา ATB ซ้ำซ้อน" — 1 แถว = 1 คู่ (ยาตัวที่กดปุ่มขึ้นก่อนเสมอ)
  // คู่เดียวไม่ต้องให้เลือก · หลายคู่ค่อยติ๊กว่าจะปรึกษาคู่ไหน
  function dupModalHtml(d) {
    var ps = (d && d.pairs) || [];
    var one = ps.length < 2;
    var out = '<div class="rnm-top"><div class="rnm-drug">' + esc(ps.length ? ps[0].a : '') + '</div>' +
      '<div class="rnm-sig">คู่ยาที่ครอบคลุมเชื้อซ้ำกัน ' + ps.length + ' คู่</div></div>';
    out += '<table class="rnm rnm-dup"><thead><tr>' +
      (one ? '' : '<th class="rnm-b">เลือกคู่</th>') +
      '<th>ยาที่ซ้ำซ้อนกัน</th><th>เหตุผล</th></tr></thead><tbody>' +
      ps.map(function (p, i) {
        return '<tr class="rnm-r' + (i === 0 ? ' is-now' : '') + '">' +
          (one ? '<td hidden><input type="radio" name="rnmBand" value="0" checked></td>'
            : '<td class="rnm-b"><label><input type="radio" name="rnmBand" value="' + i + '"' +
              (i === 0 ? ' checked' : '') + '>คู่ที่ ' + (i + 1) + '</label></td>') +
          '<td><div class="rnm-pair">' + esc(p.a) + '</div>' +
          '<div class="rnm-ps">' + esc(p.sigA || '(ไม่ทราบวิธีใช้ปัจจุบัน)') + '</div>' +
          '<div class="rnm-pw">ร่วมกับ</div>' +
          '<div class="rnm-pair">' + esc(p.b) + '</div>' +
          '<div class="rnm-ps">' + esc(p.sigB || '(ไม่ทราบวิธีใช้ปัจจุบัน)') + '</div></td>' +
          '<td>' + esc(p.why || '—') + '</td></tr>';
      }).join('') + '</tbody></table>';
    return out + '<div class="rnm-pv-h">ข้อความที่จะใส่ในช่องรายละเอียด</div>' +
      '<pre class="rnm-pv" id="rnmPrev"></pre>';
  }

  function medsHtml(b) {
    var m = b.meds || { rows: [] };
    var ipd = m.source === 'IPD';
    // จำนวนรายการอยู่บนหัวหมวดแล้ว — ตรงนี้บอกแค่ "ยาชุดไหน" พอ ไม่ต้องซ้ำ
    var head = ipd ? 'คำสั่งยาที่ยังเปิดอยู่ของการนอนครั้งนี้'
      : 'ยาผู้ป่วยนอกใน ' + (m.days || 90) + ' วันที่ผ่านมา';
    var body = m.rows.length
      ? '<div class="md-wrap"><ul class="md">' + m.rows.map(function (r, i) {
        var sub = [];
        if (r.sig) sub.push(esc(r.sig));
        if (r.atText) sub.push((ipd ? 'เริ่ม ' : 'รับ ') + esc(r.atText));
        // ปุ่มขึ้นตามของที่มีในค่าตั้งของหน้า ATB: ตารางปรับตามไต · คู่ยาซ้ำซ้อนที่เจอในยาของผู้ป่วยรายนี้
        var act = '';
        if (r.renal) {
          act += '<button type="button" class="md-rn" data-rn="' + i + '"' +
            tip('ขนาดยาตามการทำงานของไต (ตารางจากหน้า ATB)') + '>Consult ปรับยาตามไต</button>';
        }
        if (r.dup && r.dup.pairs.length) {
          act += '<button type="button" class="md-dup" data-dup="' + i + '"' +
            ' data-g="' + (r.dup.g || 1) + '"' +
            tip('ยา ATB ที่ครอบคลุมเชื้อซ้ำกัน (คู่ยาจากหน้า ATB)') + '>Consult ยาซ้ำซ้อน</button>';
        }
        var rn = act ? '<div class="md-act">' + act + '</div>' : '';
        // 2 จุดกดในแถวเดียว (ผู้ใช้กำหนด 8 พ.ย. 2569): บรรทัดชื่อ = เอาแต่ชื่อยา
        // บรรทัดวิธีใช้ = ชื่อยา + วิธีใช้ · ไม่มีวิธีใช้ก็ได้แต่ชื่อเหมือนกัน (บรรทัดล่างเหลือแค่วันที่)
        return '<li class="md-i"><div class="md-row">' +
          '<div class="md-n"' + ins(r.insName || r.ins) + tip('ใส่เฉพาะชื่อยาลงในช่องรายละเอียด') + '>' +
          esc(r.name) + '</div>' +
          (sub.length ? '<div class="md-s"' + ins(r.ins) +
            tip(r.sig ? 'ใส่ชื่อยา + วิธีใช้' : 'ใส่เฉพาะชื่อยา (คำสั่งนี้ไม่มีวิธีใช้)') + '>' +
            sub.join(' · ') + '</div>' : '') + '</div>' + rn + '</li>';
      }).join('') + '</ul><div class="md-brk"></div></div>' +
      (m.more ? '<div class="sc-note">…และอีก ' + m.more + ' รายการ (ดูในคำสั่งแพทย์)</div>' : '')
      : '<div class="sc-note">' + (ipd ? 'ไม่พบคำสั่งยาที่ยังเปิดอยู่ของการนอนครั้งนี้'
        : 'ไม่พบยาผู้ป่วยนอกใน ' + (m.days || 90) + ' วันที่ผ่านมา') + '</div>';

    // คืนเฉพาะเนื้อใน — หัวหมวด (ชื่อ/จำนวน/ปุ่มพับ) อยู่ที่ js/side-layout.js ที่เดียวทุกหมวด
    // คำอธิบายวิธีใช้งานย้ายไปเป็น tooltip ของหัวหมวด: อ่านครั้งเดียวก็พอ แต่เดิมกินที่ถาวร
    return '<div class="md-head">' + esc(head) + '</div>' + body;
  }

  function medsCount(b) {
    var m = b.meds || { rows: [] };
    return m.total ? m.total + ' รายการ' : '';
  }

  // ── ปีกกาเหลี่ยมจับคู่ยาซ้ำซ้อน (ผู้ใช้กำหนด 3 พ.ย. 2569) ──
  // โยงออกทางขวาจากปุ่ม "Consult ยาซ้ำซ้อน" ของทุกแถวในกลุ่ม ไปรวมที่เส้นตั้งเส้นเดียว
  // ต้องวัดพิกัดเอง: แถวยาเป็น <li> คนละอันและสูงไม่เท่ากัน เส้นพาดหลายแถวทำด้วย CSS ของแถวไม่ได้
  // 1 กลุ่ม = 1 เส้น — ยาตัวเดียวกันหลายคำสั่ง/คู่ที่ต่อกันเป็นลูกโซ่ อยู่กลุ่มเดียวกันหมด (เลขกลุ่มมาจาก data-g)
  var BRK_PAD = 5, BRK_LANE = 11;

  function dupBrackets(root) {
    var wrap = root && root.querySelector ? root.querySelector('.md-wrap') : null;
    var layer = wrap ? wrap.querySelector('.md-brk') : null;
    if (!layer) return 0;
    layer.innerHTML = '';
    layer.style.width = '';
    wrap.style.paddingRight = '';

    var gs = [], byG = {};
    Array.prototype.forEach.call(wrap.querySelectorAll('.md-dup[data-g]'), function (b, pos) {
      var g = b.getAttribute('data-g');
      if (!byG[g]) { byG[g] = { btns: [], min: pos, max: pos }; gs.push(byG[g]); }
      byG[g].btns.push(b);
      byG[g].max = pos;
    });
    // คู่ที่อีกตัวไม่ได้อยู่ในรายการที่โชว์ (ถูกตัดด้วยเพดานจำนวนแถว) ไม่ต้องมีเส้น — ปีกกาข้างเดียวอ่านไม่รู้เรื่อง
    gs = gs.filter(function (g) { return g.btns.length > 1; });
    if (!gs.length) return 0;

    // กลุ่มที่ช่วงแถวคร่อมกันต้องไม่วาดทับกัน — ขยับออกไปทางขวาทีละเลน (เรียงตามแถวแรกอยู่แล้ว)
    var lanes = [];
    gs.forEach(function (g) {
      var l = 0;
      while (l < lanes.length && lanes[l] >= g.min) l++;
      g.lane = l;
      lanes[l] = g.max;
    });

    // กันที่ให้เส้นก่อนวัด: ความกว้างรายการเปลี่ยน ชื่อยาตัดบรรทัดใหม่ แถวสูงไม่เท่าเดิม
    var wide = BRK_PAD + (lanes.length - 1) * BRK_LANE + 2;
    layer.style.width = wide + 'px';
    wrap.style.paddingRight = (wide + 3) + 'px';

    var base = wrap.getBoundingClientRect();
    var html = '';
    gs.forEach(function (g) {
      var x = BRK_PAD + g.lane * BRK_LANE;
      var ys = g.btns.map(function (b) {
        var r = b.getBoundingClientRect();
        return Math.round(r.top - base.top + r.height / 2) - 1;
      });
      var names = [];
      g.btns.forEach(function (b) {
        var li = b.closest ? b.closest('.md-i') : null;
        var n = li ? li.querySelector('.md-n') : null;
        var t = n ? n.textContent : '';
        if (t && names.indexOf(t) < 0) names.push(t);
      });
      var t2 = tip('ยา ATB ที่ครอบคลุมเชื้อซ้ำกัน: ' + names.join(' · '));
      var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      html += '<i class="md-bk" style="left:' + x + 'px;top:' + y0 +
        'px;height:' + (y1 - y0 + 2) + 'px"' + t2 + '></i>';
      ys.forEach(function (y) {
        html += '<i class="md-bt" style="top:' + y + 'px;width:' + (x + 2) + 'px"' + t2 + '></i>';
      });
    });
    layer.innerHTML = html;
    return gs.length;
  }

  // สีบนชิป: หลุดช่วงค่าปกติ = แดง (H) / น้ำเงิน (L) ชุดเดียวกับหน้าผลแล็บของ PharmOne
  // อ่านช่วงไม่ออก/ผลเป็นข้อความ = ไม่ติดสี ("ไม่มีสี" ไม่ได้แปลว่าปกติ)
  // ระยะไต (G1–G5) โชว์เป็นตัวอักษรไม่ใช่สี — จานสีระยะไตอยู่ในโปรแกรม PharmOne ที่เดียว ไม่ก๊อปมาไว้ที่นี่
  function flagCls(f) { return f === 'H' ? ' is-hi' : f === 'L' ? ' is-lo' : ''; }

  function chipTip(c) {
    var t = [c.name || c.label];
    if (c.missing) t.push(c.why || 'ไม่มีผล');
    if (c.unit) t.push('หน่วย ' + c.unit);
    if (c.normal) t.push('ค่าปกติ ' + c.normal);
    if (c.note) t.push(c.note);
    if (c.flag === 'H') t.push('สูงกว่าช่วงปกติ');
    if (c.flag === 'L') t.push('ต่ำกว่าช่วงปกติ');
    return t.filter(Boolean).join(' · ');
  }

  // ตารางผลแลป: 1 แถว = 1 รายการ · คอลัมน์ = วันตรวจ (ใหม่อยู่ซ้าย) · q = คำค้นชื่อรายการ
  // ค่าของรายการเดียวกันอยู่ตรงกันในแนวตั้ง — อ่านแนวโน้มได้ และไม่ลายตาเหมือนชิปเรียงต่อกัน
  function labGridHtml(b, q) {
    var g = (b.labs && b.labs.grid) || { cols: [], rows: [] };
    var term = String(q || '').trim().toLowerCase();
    var rows = term
      ? g.rows.filter(function (r) { return r.label.toLowerCase().indexOf(term) >= 0; })
      : g.rows;
    if (!g.cols.length || !rows.length) {
      return '<div class="sc-note">' + (term ? 'ไม่มีรายการที่ตรงกับคำค้น'
        : 'ไม่มีผลแลปที่ยืนยันแล้วในช่วงล่าสุด') + '</div>';
    }
    var head = '<tr><th class="lt-n"></th>' + g.cols.map(function (c) {
      return '<th class="lt-d">' + esc(c.text || c.at) + '</th>';
    }).join('') + '</tr>';
    var body = rows.map(function (r) {
      // ชื่อยาวต้องถูกตัดด้วย … ไม่ใช่ดันตารางให้กว้างจนต้องเลื่อนซ้าย-ขวา
      // คลิปที่ div ข้างใน: overflow ของ <th> เองไม่คลิปจริงในตาราง table-layout:fixed
      var name = '<th class="lt-n"' + tip(chipTip(r)) + '><div class="lt-nw"><span>' + esc(r.label) + '</span>' +
        (r.unit ? '<i class="lt-u">' + esc(r.unit) + '</i>' : '') + '</div></th>';
      // แถวที่ปักหมุดไว้บนแถบหน้าหลักถูกเรียงขึ้นมาบนสุด — ทำเครื่องหมายให้รู้ว่าทำไมอยู่ตรงนี้
      return '<tr' + (r.pinned ? ' class="lt-pin"' : '') + '>' + name + r.cells.map(function (c) {
        if (!c) return '<td class="lt-v lt-0"></td>';
        // ผลที่เป็นข้อความยาว (เพาะเชื้อ/ย้อม) ตัดเหลือ 2 บรรทัด ไม่ให้แถวสูงจนตารางเสียรูป
        // ตัวเต็มอยู่ในคำแนะนำเมื่อชี้ และได้ทั้งก้อนเมื่อคลิกใส่ลงใบ
        return '<td class="lt-v' + flagCls(c.flag) + '"' + ins(c.ins) +
          tip(chipTip({ name: r.label, unit: r.unit, normal: r.normal, flag: c.flag, note: c.note }) +
            (c.value.length > 12 ? ' · ' + c.value : '')) +
          '><span>' + esc(c.value) + '</span></td>';
      }).join('') + '</tr>';
    }).join('');
    // คำนวณ CrCl ไม่ได้ต้องบอกเหตุผล ไม่ใช่แถวหายไปเฉย ๆ
    var note = !term && g.note ? '<div class="sc-note">' + esc(g.note) + '</div>' : '';
    return '<table class="lt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' + note;
  }

  function labsHtml(b) {
    return '<input type="text" id="sideLabQ" class="lab-q" placeholder="ค้นหารายการแลปของผู้ป่วยรายนี้…">' +
      '<div id="sideLabList">' + labGridHtml(b, '') + '</div>';
  }

  function notesHtml(b) {
    if (!b.notes || !b.notes.length) return '';
    return '<div class="sc-warn">⚠ ดึงข้อมูลบางส่วนไม่สำเร็จ<br>' +
      b.notes.map(esc).join('<br>') + '</div>';
  }

  // โครงทั้งแผง (หัวติดบน + หมวดพับได้) อยู่ที่ js/side-layout.js — ที่นี่เหลือแต่เนื้อของแต่ละหมวด
  window.ConsultSideRender = {
    medsBody: medsHtml, medsCount: medsCount, labsBody: labsHtml, notesHtml: notesHtml,
    labGridHtml: labGridHtml, dupBrackets: dupBrackets,
    renalModalHtml: renalModalHtml, dupModalHtml: dupModalHtml,
    tplEditHtml: tplEditHtml, fillTpl: fillTpl, esc: esc, ins: ins, tip: tip,
  };
})();
