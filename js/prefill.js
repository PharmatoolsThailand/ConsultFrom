// เติมฟอร์มจากข้อมูลผู้ป่วยที่โปรแกรมอื่นส่งมา (PharmOne — หน้า Timeline ยา ATB ของผู้ป่วยรายนั้น)
//   index.html#c=<JSON ที่ encodeURIComponent แล้ว>
// ค่าที่อยู่หลัง # ไม่ถูกส่งขึ้น server — ชื่อ/HN ผู้ป่วยอยู่แค่ในเครื่องที่เปิดใบนี้
//
// สัญญาระหว่าง 2 โปรแกรม: ฝั่งที่ส่งมาบอกเป็น "คีย์หัวข้อ" (dup/dose) ไม่ได้ส่งข้อความบนใบมา
// ข้อความช่องติ๊กบนใบจึงแก้ได้โดยไม่ต้องไปแก้โปรแกรมต้นทาง — ตารางคำค้นอยู่ที่ไฟล์นี้ที่เดียว
//
// ไม่ออกเลขฟอร์ม ไม่บันทึกลงชีต ไม่สั่งพิมพ์ให้ — เภสัชกรตรวจแล้วกดปุ่มเอง

(function () {
  var TOPIC_FIND = {
    dup: 'ยาซ้ำซ้อน',                 // ผู้ป่วยได้รับยาซ้ำซ้อน
    dose: 'เลือกใช้ยาไม่เหมาะสม',      // …แต่มีการเลือกใช้ยาไม่เหมาะสม (รูปแบบ/ขนาด/วิธีใช้/วิถีทางให้ยา)
  };

  function payload() {
    var m = String(location.hash || '').match(/[#&]c=([^&]+)/);
    if (!m) return null;
    try {
      var o = JSON.parse(decodeURIComponent(m[1]));
      return o && typeof o === 'object' ? o : null;
    } catch (e) {
      return null;   // ลิงก์เพี้ยน = เปิดเป็นใบเปล่าตามปกติ ไม่ต้องขึ้นกล่องเตือน
    }
  }

  function labelOf(cb) {
    var sp = cb.parentElement && cb.parentElement.querySelector('span');
    return sp ? sp.textContent.trim() : '';
  }

  // คีย์หัวข้อ → ข้อความช่องติ๊กจริงบนใบ (apply() ติ๊กด้วยการเทียบข้อความ)
  // หาไม่เจอ = ไม่ติ๊กให้ แล้วบอกบนแถบด้านบน ไม่ติ๊กช่องมั่ว ๆ ให้
  function errorText(topics) {
    var want = [], missing = [];
    (topics || []).forEach(function (id) {
      var find = TOPIC_FIND[id];
      if (!find) { missing.push(id); return; }
      var hit = Array.prototype.filter.call(document.querySelectorAll('[data-f="error"]'), function (cb) {
        return labelOf(cb).indexOf(find) >= 0;
      });
      if (hit.length !== 1) { missing.push(id); return; }   // เจอหลายช่อง = ข้อความบนใบกำกวม ต้องแก้คำค้นก่อน
      want.push(labelOf(hit[0]));
    });
    return { text: want.join('; '), missing: missing };
  }

  var MSGS = [];
  function addMsg(html) {
    MSGS.push(html);
    banner(MSGS.join('<br>'), MSGS.length > 1);
  }

  function banner(html, warn) {
    var bar = document.getElementById('prefillBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'prefillBar';
      bar.className = 'no-print';
      bar.style.cssText = 'margin:0 auto;max-width:886px;padding:9px 14px;border-radius:8px;' +
        'font-size:16px;line-height:1.45;';
      var wrap = document.querySelector('.page-wrap');
      var sheet = document.querySelector('.sheet');
      if (wrap && sheet) wrap.insertBefore(bar, sheet); else document.body.appendChild(bar);
    }
    bar.style.background = warn ? '#fef3c7' : '#ccfbf1';
    bar.style.border = '1px solid ' + (warn ? '#f59e0b' : '#5eead4');
    bar.style.color = warn ? '#78350f' : '#115e59';
    bar.innerHTML = html;
  }

  function apply(p) {
    var er = errorText(p.topics);
    window.ConsultForm.apply({
      formNo: '', _rev: '',
      date: p.date || '', ptype: p.ptype || '',
      hn: p.hn || '', name: p.name || '', age: p.age || '', weight: p.weight || '', ward: p.ward || '',
      error: er.text, otherDetail: '', detail: p.detail || '',
      pharmacist: p.pharmacist || '', result: '', resultDetail: '', doctor: '',
    });

    // ชื่อยาวต้องย่อฟอนต์ให้อยู่บรรทัดเดียว — ตัวย่ออยู่ที่ ui-handler ผูกกับ event 'input'
    var nm = document.querySelector('[data-name-field]');
    if (nm) nm.dispatchEvent(new Event('input', { bubbles: true }));

    // ไม่ขึ้นแถบ "ข้อมูลมาจาก PharmOne…" และ "ยังต้องกรอก…" แล้ว (ผู้ใช้สั่ง 2 พ.ย. 2569)
    // ตัวใบบอกอยู่แล้วว่าอะไรยังว่าง และปุ่มออกเลขก็ตรวจซ้ำตอนกด — แถบนี้บังหัวใบเฉย ๆ
    // เหลือไว้เฉพาะ ⚠ ที่เป็นเรื่องที่ "ตาเปล่ามองไม่เห็น" (ติ๊กไม่ได้ · ข้อความล้นกรอบ · ชื่อตึกไม่ตรงรายการ)
    if (er.missing.length) {
      addMsg('⚠ หาช่องติ๊กของหัวข้อ <b>' + er.missing.join(', ') + '</b> บนใบไม่เจอ — ติ๊กเอง');
    }
    // ช่องรายละเอียดสูงคงที่ ข้อความเกินกรอบจะหายตอนพิมพ์ (ดู capToHeight ใน ui-handler.js)
    var dt = document.querySelector('[data-f="detail"]');
    if (dt && dt.scrollHeight > dt.clientHeight) {
      addMsg('⚠ รายละเอียดยาวเกินกรอบ — ตัดให้สั้นลง ไม่งั้นส่วนที่เกินจะไม่ติดตอนพิมพ์');
    }
    checkWard(p.wmap === 1 || p.wmap === '1');

    // เหลือช่องเดียวที่โปรแกรมต้นทางไม่รู้ = พาเคอร์เซอร์ไปที่ช่องนั้นให้เลย
    var who = document.querySelector('[data-f="pharmacist"]');
    if (who && !who.value.trim()) who.focus();
  }

  // ชื่อหอที่ส่งมาเป็นชื่อเต็มของ HosXP ส่วนช่อง "ตึก" บนใบใช้ชื่อย่อที่ห้องยาเขียนกันเอง (เก็บในชีต)
  // ตรงกันพอดี = ใช้ตัวสะกดของชีต · ไม่ตรง = คงค่าที่ส่งมาแล้วบอกให้ตรวจ
  // ห้ามจับแบบ "มีคำนี้อยู่ในชื่อ" เด็ดขาด — หอชายของ HosXP ไปตรงกับ "Sx ชาย" ได้ ทั้งที่คนละหอ
  function checkWard(mapped) {
    var el = document.querySelector('[data-f="ward"]');
    if (!el || !el.value.trim()) return;
    // ชื่อที่มาจากตารางจับคู่ของห้องยาเอง (ATB_CONSULT_WARDS) ถือว่าตั้งใจ ไม่ต้องทักว่าไม่ตรงรายการ
    if (mapped) return;
    var want = el.value.replace(/\s+/g, ' ').trim().toLowerCase();
    var t0 = Date.now();
    (function wait() {
      var opts = Array.prototype.map.call(document.querySelectorAll('#wardList option'),
        function (o) { return o.value; });
      if (!opts.length) {
        if (Date.now() - t0 < 8000) return setTimeout(wait, 300);
        return;   // ดึงรายการหอไม่ได้ (ออฟไลน์) — ไม่ต้องทักอะไร ใช้ค่าที่ส่งมาตามเดิม
      }
      var hit = opts.filter(function (o) { return o.replace(/\s+/g, ' ').trim().toLowerCase() === want; });
      if (hit.length === 1) { el.value = hit[0]; return; }
      addMsg('⚠ ช่อง <b>ตึก</b> ใส่ชื่อหอจาก HosXP ไว้ให้ (“' + el.value + '”) ' +
        'ซึ่งไม่ตรงกับรายการหอที่ใช้ในใบ — เลือกใหม่จากช่องนั้น');
    })();
  }

  // หัวใบของผู้ป่วยรายนี้ — ใบใหม่ที่สร้างจากหน้าแรกเติมเท่านี้ (ไม่เอาหัวข้อ/ข้อความที่ส่งมารอบแรกซ้ำ)
  var HEAD = ['date', 'ptype', 'hn', 'name', 'age', 'weight', 'ward', 'pharmacist', 'wmap'];

  function headOf(p) {
    var o = {};
    HEAD.forEach(function (k) { if (p && p[k] != null) o[k] = p[k]; });
    return o;
  }

  // หน้าต่างใบเปิดมาทำอะไร — หน้าแรกเป็นตารางใบหรือกระโดดเข้าใบเลย (js/consult-list.js อ่านค่านี้)
  //   open  = ดูใบที่มีเลขแล้ว (กดเลขใบจากตารางหน้ารายงาน / ยิง QR)
  //   write = มีเรื่องที่จะปรึกษามาด้วย (จากหน้า Timeline ATB) = ตั้งใจให้เขียนใบเดี๋ยวนี้
  //   head  = ส่งมาแค่หัวใบ (ปุ่มบนแถบหลัก) = ยังไม่รู้ว่าจะเขียนใบใหม่หรือเปิดใบเก่า → ตารางใบก่อน
  function mode(p) {
    if (!p) return 'none';
    if (p.openNo) return 'open';
    return ((p.topics && p.topics.length) || p.detail) ? 'write' : 'head';
  }

  // ใบใหม่จากหน้าแรก (js/consult-list.js) ใช้ตัวเติมตัวเดียวกับที่ PharmOne ส่งข้อมูลเข้ามา
  // ตัวเติมมีชุดเดียวทั้งโปรแกรม — เช็คชื่อหอ/เตือนข้อความล้นกรอบจึงทำงานเหมือนกันทุกทาง
  window.ConsultPrefill = {
    apply: apply, payload: payload, head: headOf,
    mode: function () { return mode(payload()); },
  };

  function init() {
    var p = payload();
    if (!p || !window.ConsultForm) return;
    var m = mode(p);
    // หน่วงหนึ่งจังหวะให้ตัวจัดการใบเก่า (consult-open.js) ผูกตัวเองเสร็จก่อน
    if (m === 'open') {
      setTimeout(function () {
        if (typeof consultOpenForm === 'function') consultOpenForm(p.openNo);
      }, 0);
      return;
    }
    if (m === 'head') return;   // ใบยังว่างไว้ก่อน — กด "+ สร้างใบ" ที่หน้าแรกแล้วค่อยเติมหัวใบ
    apply(p);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
