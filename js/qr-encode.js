'use strict';

// ── ตัวสร้าง QR code สำหรับเลขใบ Consult ──
// ใบนี้เปิดจาก file:// โหลดไลบรารีจากเน็ตไม่ได้ จึงทำเอง
// ทำเฉพาะ version 1 (21×21) · byte mode · EC level M — เลขใบยาว 9 ตัวอักษร ("c6911-042")
// ข้อความยาวเกินโยน error ทิ้ง ดีกว่าพิมพ์ QR ที่สแกนไม่ออกไปอยู่บนกระดาษที่ส่งให้แพทย์

var QR_N = 21;          // version 1 = 21×21 module
var QR_DATA_CW = 16;    // version 1-M: ข้อมูล 16 ไบต์ + ตรวจสอบความถูกต้อง 10 ไบต์ = 26
var QR_EC_CW = 10;
var QR_MAX_BYTES = QR_DATA_CW - 2;   // หัก 4 บิตโหมด + 8 บิตความยาว + 4 บิตปิดท้าย = 2 ไบต์
var QR_EC_M = 0;        // รหัสระดับการตรวจสอบในบิตรูปแบบ (L=1, M=0, Q=3, H=2)

// ── เลขคณิตบนสนามจำกัด GF(256) ที่ QR ใช้ (พหุนามหลัก 0x11D) ──
var QR_EXP = [], QR_LOG = [];
(function () {
  var x = 1;
  for (var i = 0; i < 255; i++) {
    QR_EXP[i] = x;
    QR_LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (var j = 255; j < 512; j++) QR_EXP[j] = QR_EXP[j - 255];
})();

function qrMul(a, b) {
  return (a === 0 || b === 0) ? 0 : QR_EXP[QR_LOG[a] + QR_LOG[b]];
}

function qrPolyMul(a, b) {
  var out = [];
  for (var i = 0; i < a.length + b.length - 1; i++) out.push(0);
  for (var i2 = 0; i2 < a.length; i2++) {
    for (var j = 0; j < b.length; j++) out[i2 + j] ^= qrMul(a[i2], b[j]);
  }
  return out;
}

// g(x) = ∏ (x − α^i) — ตัวหารที่ใช้คำนวณไบต์ตรวจสอบ
function qrGenPoly(n) {
  var g = [1];
  for (var i = 0; i < n; i++) g = qrPolyMul(g, [1, QR_EXP[i]]);
  return g;
}

// เศษจากการหารด้วย g(x) = ไบต์ตรวจสอบ (Reed–Solomon)
function qrEcc(data, n) {
  var g = qrGenPoly(n);
  var rem = data.slice();
  for (var p = 0; p < n; p++) rem.push(0);
  for (var i = 0; i < data.length; i++) {
    var f = rem[i];
    if (!f) continue;
    for (var j = 0; j < g.length; j++) rem[i + j] ^= qrMul(g[j], f);
  }
  return rem.slice(data.length);
}

function qrUtf8(s) {
  var out = [];
  var t = String(s == null ? '' : s);
  for (var i = 0; i < t.length; i++) {
    var c = t.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

// ไบต์ข้อมูล 16 ตัวของ version 1-M (เติม 0xEC/0x11 สลับกันจนครบตามมาตรฐาน)
function qrCodewords(text) {
  var bytes = qrUtf8(text);
  if (!bytes.length) throw new Error('ไม่มีข้อความให้ทำ QR');
  if (bytes.length > QR_MAX_BYTES) {
    throw new Error('ข้อความยาวเกิน QR version 1 (' + bytes.length + '/' + QR_MAX_BYTES + ' ไบต์)');
  }
  var bits = [];
  var push = function (v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  push(4, 4);                 // โหมด byte
  push(bytes.length, 8);
  for (var b = 0; b < bytes.length; b++) push(bytes[b], 8);
  for (var t = 0; t < 4 && bits.length < QR_DATA_CW * 8; t++) bits.push(0);
  while (bits.length % 8) bits.push(0);

  var cw = [];
  for (var i2 = 0; i2 < bits.length; i2 += 8) {
    var v = 0;
    for (var k = 0; k < 8; k++) v = (v << 1) | bits[i2 + k];
    cw.push(v);
  }
  var pad = [0xec, 0x11], p = 0;
  while (cw.length < QR_DATA_CW) cw.push(pad[p++ % 2]);
  return cw;
}

// ── โครงกระดาน: fixed = ช่องที่ลายประจำตำแหน่งจองไว้แล้ว ห้ามเอาข้อมูลไปทับ ──
function qrBlank() {
  var m = [], f = [];
  for (var r = 0; r < QR_N; r++) {
    m.push([]); f.push([]);
    for (var c = 0; c < QR_N; c++) { m[r].push(0); f[r].push(false); }
  }
  return { m: m, f: f };
}

function qrPut(g, r, c, v) {
  if (r < 0 || c < 0 || r >= QR_N || c >= QR_N) return;
  g.m[r][c] = v ? 1 : 0;
  g.f[r][c] = true;
}

function qrFinder(g, r0, c0) {
  for (var r = -1; r <= 7; r++) {
    for (var c = -1; c <= 7; c++) {
      var inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      var ring = (r === 0 || r === 6 || c === 0 || c === 6);
      var core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      qrPut(g, r0 + r, c0 + c, inBox && (ring || core));
    }
  }
}

function qrPatterns(g) {
  qrFinder(g, 0, 0);
  qrFinder(g, 0, QR_N - 7);
  qrFinder(g, QR_N - 7, 0);
  for (var i = 8; i < QR_N - 8; i++) {
    qrPut(g, 6, i, i % 2 === 0);
    qrPut(g, i, 6, i % 2 === 0);
  }
  qrPut(g, QR_N - 8, 8, 1);   // module ดำถาวร (4×version+9, 8)
  // จองที่ของบิตรูปแบบไว้ก่อน ค่าจริงเติมหลังเลือก mask
  for (var k = 0; k <= 8; k++) {
    if (k !== 6) { qrPut(g, 8, k, 0); qrPut(g, k, 8, 0); }
  }
  for (var j = 0; j < 8; j++) {
    qrPut(g, 8, QR_N - 1 - j, 0);
    if (j < 7) qrPut(g, QR_N - 1 - j, 8, 0);
  }
}

// เรียงบิตข้อมูลแบบงูเลื้อยจากมุมขวาล่าง ข้ามคอลัมน์ 6 (เส้นจังหวะแนวตั้ง)
function qrCells() {
  var cells = [];
  var up = true;
  for (var right = QR_N - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (var n = 0; n < QR_N; n++) {
      var r = up ? QR_N - 1 - n : n;
      cells.push([r, right], [r, right - 1]);
    }
    up = !up;
  }
  return cells;
}

function qrMaskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

// บิตรูปแบบ 15 บิต = ระดับตรวจสอบ 2 + mask 3 + BCH 10 แล้ว XOR 0x5412
function qrFormatBits(ec, mask) {
  var data = (ec << 3) | mask;
  var v = data << 10;
  for (var i = 14; i >= 10; i--) {
    if ((v >> i) & 1) v ^= 0x537 << (i - 10);
  }
  return (((data << 10) | v) ^ 0x5412) & 0x7fff;
}

function qrPutFormat(g, mask) {
  var bits = qrFormatBits(QR_EC_M, mask);
  var bit = function (i) { return (bits >> i) & 1; };
  for (var i = 0; i <= 5; i++) g.m[i][8] = bit(i);
  g.m[7][8] = bit(6);
  g.m[8][8] = bit(7);
  g.m[8][7] = bit(8);
  for (var j = 9; j <= 14; j++) g.m[8][14 - j] = bit(j);
  for (var k = 0; k <= 7; k++) g.m[8][QR_N - 1 - k] = bit(k);
  for (var n = 8; n <= 14; n++) g.m[QR_N - 15 + n][8] = bit(n);
}

// ── คะแนนโทษตามมาตรฐาน (ยิ่งน้อยยิ่งอ่านง่าย) ใช้เลือก mask ──
function qrRun(line) {
  var score = 0, run = 1;
  for (var i = 1; i < line.length; i++) {
    if (line[i] === line[i - 1]) { run++; continue; }
    if (run >= 5) score += 3 + (run - 5);
    run = 1;
  }
  if (run >= 5) score += 3 + (run - 5);
  return score;
}

function qrPenalty(m) {
  var score = 0, r, c;
  for (r = 0; r < QR_N; r++) {
    score += qrRun(m[r]);
    var col = [];
    for (c = 0; c < QR_N; c++) col.push(m[c][r]);
    score += qrRun(col);
  }
  for (r = 0; r < QR_N - 1; r++) {
    for (c = 0; c < QR_N - 1; c++) {
      var s = m[r][c] + m[r][c + 1] + m[r + 1][c] + m[r + 1][c + 1];
      if (s === 0 || s === 4) score += 3;
    }
  }
  var bad = [1, 0, 1, 1, 1, 0, 1];
  var hasAt = function (line, i) {
    for (var k = 0; k < 7; k++) if (line[i + k] !== bad[k]) return false;
    var before = line.slice(Math.max(0, i - 4), i);
    var after = line.slice(i + 7, i + 11);
    var blank = function (a, n) { return a.length >= n && a.every(function (v) { return v === 0; }); };
    return blank(before, 4) || blank(after, 4);
  };
  for (r = 0; r < QR_N; r++) {
    var row = m[r], col2 = [];
    for (c = 0; c < QR_N; c++) col2.push(m[c][r]);
    for (c = 0; c + 7 <= QR_N; c++) {
      if (hasAt(row, c)) score += 40;
      if (hasAt(col2, c)) score += 40;
    }
  }
  var dark = 0;
  for (r = 0; r < QR_N; r++) for (c = 0; c < QR_N; c++) dark += m[r][c];
  var pct = (dark * 100) / (QR_N * QR_N);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

// คืนตาราง 21×21 ของ 0/1 (1 = ช่องดำ)
function qrMatrix(text) {
  var data = qrCodewords(text);
  var cw = data.concat(qrEcc(data, QR_EC_CW));
  var bits = [];
  for (var i = 0; i < cw.length; i++) {
    for (var b = 7; b >= 0; b--) bits.push((cw[i] >> b) & 1);
  }
  var base = qrBlank();
  qrPatterns(base);
  var cells = qrCells();
  var at = 0;
  for (var k = 0; k < cells.length; k++) {
    var r = cells[k][0], c = cells[k][1];
    if (base.f[r][c]) continue;
    base.m[r][c] = at < bits.length ? bits[at] : 0;
    at++;
  }

  var best = null;
  for (var mask = 0; mask < 8; mask++) {
    var g = { m: base.m.map(function (row) { return row.slice(); }), f: base.f };
    for (var rr = 0; rr < QR_N; rr++) {
      for (var cc = 0; cc < QR_N; cc++) {
        if (!g.f[rr][cc] && qrMaskBit(mask, rr, cc)) g.m[rr][cc] ^= 1;
      }
    }
    qrPutFormat(g, mask);
    var p = qrPenalty(g.m);
    if (!best || p < best.p) best = { p: p, m: g.m, mask: mask };
  }
  return best.m;
}

// SVG พิมพ์คมกว่า canvas (เป็นเวกเตอร์ เครื่องพิมพ์วาดตามความละเอียดจริง ไม่ใช่ภาพ 2px/ช่องที่ขยายแล้วเบลอ)
// quiet = ขอบขาวรอบ QR หน่วยเป็น module (มาตรฐาน 4) — ขาดขอบขาวเครื่องยิงอ่านไม่ออก
function qrSvg(text, px, quiet) {
  var m = qrMatrix(text);
  var q = (quiet == null) ? 4 : quiet;
  var n = QR_N + q * 2;
  var box = px || 68;
  var d = [];
  for (var r = 0; r < QR_N; r++) {
    for (var c = 0; c < QR_N; c++) {
      if (m[r][c]) d.push('M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z');
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + box + '" height="' + box +
    '" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges">' +
    '<rect width="' + n + '" height="' + n + '" fill="#fff"/>' +
    '<path fill="#000" d="' + d.join('') + '"/></svg>';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    qrMul, qrGenPoly, qrEcc, qrUtf8, qrCodewords, qrMaskBit, qrFormatBits,
    qrCells, qrMatrix, qrSvg, QR_N, QR_DATA_CW, QR_EC_CW, QR_MAX_BYTES,
  };
}
