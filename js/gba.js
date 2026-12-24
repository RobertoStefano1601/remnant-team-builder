// A small GBA without picture or sound: ARM7TDMI + memory + DMA + the BIOS calls, enough to run the game's battle engine
export function machine(rom, onLog) {
  const BUF = new ArrayBuffer(0x2000000);
  const rom8 = new Uint8Array(BUF); rom8.set(rom.subarray(0, 0x2000000));
  const mk = (n) => { const b = new ArrayBuffer(n); return [new Uint8Array(b), new Uint16Array(b), new Int32Array(b)]; };
  const rom16 = new Uint16Array(BUF), rom32 = new Int32Array(BUF);
  const [ew8, ew16, ew32] = mk(0x40000), [iw8, iw16, iw32] = mk(0x8000), [io8, io16, io32] = mk(0x400), [pal8, pal16, pal32] = mk(0x400), [vr8, vr16, vr32] = mk(0x20000), [oam8, oam16, oam32] = mk(0x400), [sr8] = mk(0x20000);
  const r = new Int32Array(16), usr = new Int32Array(2), irqb = new Int32Array(3), svcb = new Int32Array(3);
  let N = 0, Z = 0, C = 0, V = 0, T = 0, I = 1, mode = 0x1f, stop = false, exit = null, halted = false, steps = 0, line = 0, left = 0, waitMask = 0;
  let logBuf = new Uint8Array(256), flash = 0, flashBank = 0;
  const L16 = (b, a) => b[a] | b[a + 1] << 8;
  function r8(a) {
    switch (a >>> 24) {
      case 2: return ew8[a & 0x3ffff]; case 3: return iw8[a & 0x7fff];
      case 4: if ((a & 0xffffff) < 0x400) return r16(a & ~1) >> ((a & 1) * 8) & 255; return r16(a & ~1) >> ((a & 1) * 8) & 255;
      case 5: return pal8[a & 0x3ff]; case 6: return vr8[a & 0x1ffff]; case 7: return oam8[a & 0x3ff];
      case 8: case 9: case 10: case 11: case 12: case 13: return rom8[a & 0x1ffffff];
      case 14: return flashRead(a & 0xffff);
    } return 0;
  }
  function r16(a) {
    a &= ~1;
    switch (a >>> 24) {
      case 2: return ew16[(a & 0x3ffff) >> 1]; case 3: return iw16[(a & 0x7fff) >> 1];
      case 4: { const o = a & 0xffffff; if (o === 0xfff780) return 0x1dea; if (o >= 0x400) return 0; if (o === 6) return line;
        if (o === 4) return (io16[2] & ~7) | (line >= 160 && line < 227 ? 1 : 0) | (line === (io16[2] >> 8) ? 4 : 0); if (o === 0x130) return 0x3ff;
        if (o >= 0x100 && o < 0x110 && !(o & 2)) return (steps >> 2) & 0xffff; return io16[o >> 1]; }
      case 5: return pal16[(a & 0x3ff) >> 1]; case 6: return vr16[(a & 0x1ffff) >> 1]; case 7: return oam16[(a & 0x3ff) >> 1];
      case 8: case 9: case 10: case 11: case 12: case 13: return rom16[(a & 0x1ffffff) >> 1];
      case 14: return flashRead(a & 0xffff) * 0x101;
    } return 0;
  }
  function r32(a) {
    switch (a >>> 24) {
      case 2: return ew32[(a & 0x3ffff) >> 2]; case 3: return iw32[(a & 0x7fff) >> 2];
      case 8: case 9: case 10: case 11: case 12: case 13: return rom32[(a & 0x1ffffff) >> 2];
      case 4: return r16(a & ~3) | r16((a & ~3) + 2) << 16;
      case 5: return pal32[(a & 0x3ff) >> 2]; case 6: return vr32[(a & 0x1ffff) >> 2]; case 7: return oam32[(a & 0x3ff) >> 2];
    } return 0;
  }
  const r32r = (a) => { const v = r32(a), s = (a & 3) * 8; return s ? (v >>> s | v << (32 - s)) : v; };
  function w8(a, v) {
    switch (a >>> 24) {
      case 2: ew8[a & 0x3ffff] = v; return; case 3: iw8[a & 0x7fff] = v; return;
      case 4: { const o = a & 0xffffff; if (o >= 0xfff600 && o < 0xfff700) { logBuf[o - 0xfff600] = v; return; } if (o < 0x400) { if (o === 0x202 || o === 0x203) { io8[o] &= ~v; return; } if (o === 0x301) { halted = true; return; } const h = o & ~1; w16(0x4000000 | h, o & 1 ? (io16[h >> 1] & 255) | (v & 255) << 8 : (io16[h >> 1] & 0xff00) | (v & 255)); } return; }
      case 5: pal16[(a & 0x3ff) >> 1] = (v & 255) * 0x101; return; case 6: vr16[(a & 0x1ffff) >> 1] = (v & 255) * 0x101; return;
      case 14: flashWrite(a & 0xffff, v & 255); return;
    }
  }
  function w16(a, v) {
    a &= ~1;
    switch (a >>> 24) {
      case 2: ew16[(a & 0x3ffff) >> 1] = v; return; case 3: iw16[(a & 0x7fff) >> 1] = v; return;
      case 4: { const o = a & 0xffffff;
        if (o >= 0xfff600 && o < 0xfff700) { logBuf[o - 0xfff600] = v; logBuf[o - 0xfff600 + 1] = v >> 8; return; }
        if (o === 0xfff700) { let n = logBuf.indexOf(0); if (n < 0) n = 256; onLog(String.fromCharCode(...logBuf.subarray(0, n)), v & 7); logBuf.fill(0); return; }
        if (o >= 0x400) return;
        if (o === 0x202) { io16[0x101] &= ~v; return; }
        const old = io16[o >> 1]; io16[o >> 1] = v;
        if (o === 0xba || o === 0xc6 || o === 0xd2 || o === 0xde) if ((v & 0x8000) && !(old & 0x8000)) dma((o - 0xba) / 12, true);
        return; }
      case 5: pal16[(a & 0x3ff) >> 1] = v; return; case 6: vr16[(a & 0x1ffff) >> 1] = v; return; case 7: oam16[(a & 0x3ff) >> 1] = v; return;
      case 14: flashWrite(a & 0xffff, v & 255); return;
    }
  }
  function w32(a, v) {
    switch (a >>> 24) {
      case 2: ew32[(a & 0x3ffff) >> 2] = v; return; case 3: iw32[(a & 0x7fff) >> 2] = v; return;
      case 5: pal32[(a & 0x3ff) >> 2] = v; return; case 6: vr32[(a & 0x1ffff) >> 2] = v; return; case 7: oam32[(a & 0x3ff) >> 2] = v; return;
      default: a &= ~3; w16(a, v & 0xffff); w16(a + 2, v >>> 16);
    }
  }
  function dma(ch, now) {
    const b = (0xb0 + ch * 12), c = io16[(b + 10) >> 1], timing = c >> 12 & 3;
    if (now && timing !== 0) return;
    let s = io32[b >> 2] & 0xfffffff, d = io32[(b + 4) >> 2] & 0xfffffff, n = io16[(b + 8) >> 1] || (ch === 3 ? 0x10000 : 0x4000);
    const w = c & 0x400 ? 4 : 2, sm = c >> 7 & 3, dm = c >> 5 & 3, ds = sm === 0 ? w : sm === 1 ? -w : 0, dd = dm === 0 || dm === 3 ? w : dm === 1 ? -w : 0;
    if (w === 4) { s &= ~3; d &= ~3; while (n--) { w32(d, r32(s)); s += ds; d += dd; } } else { s &= ~1; d &= ~1; while (n--) { w16(d, r16(s)); s += ds; d += dd; } }
    if (!(c & 0x200) || timing === 0) io16[(b + 10) >> 1] &= 0x7fff;
    if (c & 0x4000) io16[0x101] |= 0x100 << ch;
  }
  // flash 128K (Macronix)
  sr8.fill(255); let fs = 0, fid = false, fer = false, fwr = false, fbk = false;
  function flashRead(a) { if (fid) return a === 0 ? 0xc2 : a === 1 ? 0x09 : 0; return sr8[a + flashBank * 0x10000]; }
  function flashWrite(a, v) {
    if (fwr) { sr8[a + flashBank * 0x10000] = v; fwr = false; return; }
    if (fbk && a === 0) { flashBank = v & 1; fbk = false; return; }
    if (fs === 0 && a === 0x5555 && v === 0xaa) { fs = 1; return; }
    if (fs === 1 && a === 0x2aaa && v === 0x55) { fs = 2; return; }
    if (fs === 2) { fs = 0; if (fer && v === 0x30) { const p = (a & 0xf000) + flashBank * 0x10000; sr8.fill(255, p, p + 0x1000); fer = false; return; }
      if (a === 0x5555) { if (v === 0x90) fid = true; else if (v === 0xf0) fid = false; else if (v === 0x80) fer = true; else if (v === 0x10 && fer) { sr8.fill(255); fer = false; } else if (v === 0xa0) fwr = true; else if (v === 0xb0) fbk = true; } return; }
    if (v === 0xf0) fid = false; fs = 0;
  }
  const cpsr = () => (N << 31 | Z << 30 | C << 29 | V << 28 | I << 7 | T << 5 | mode) >>> 0;
  const bankOf = (m) => m === 0x12 ? irqb : m === 0x13 ? svcb : usr;
  function setMode(m) { if (m === mode) return; let b = bankOf(mode); b[0] = r[13]; b[1] = r[14]; mode = m; b = bankOf(m); r[13] = b[0]; r[14] = b[1]; }
  function setCpsr(v, all) { N = v >>> 31; Z = v >>> 30 & 1; C = v >>> 29 & 1; V = v >>> 28 & 1; if (all) { I = v >> 7 & 1; T = v >> 5 & 1; setMode(v & 0x1f); } }
  let retStack = [];
  function irq() {
    const f = io16[0x100] & io16[0x101]; if (f && (halted) && (!waitMask || (f & waitMask))) { halted = false; }
    if (!f || I || !(io16[0x104] & 1)) return;
    // the BIOS: push r0-r3,r12,lr in IRQ mode, call [0x3007FFC], and come back
    const sp = cpsr(); const back = r[15]; setMode(0x12); irqb[2] = sp; I = 1; T = 0;
    r[14] = back; retStack.push(back);
    let s = r[13] - 24; w32(s, r[0]); w32(s + 4, r[1]); w32(s + 8, r[2]); w32(s + 12, r[3]); w32(s + 16, r[12]); w32(s + 20, back); r[13] = s;
    r[14] = 0x138; const h = r32(0x3007ffc); r[0] = 0x4000000; T = h & 1; r[15] = h & ~1;
  }
  function irqEnd() { const s = r[13]; r[0] = r32(s); r[1] = r32(s + 4); r[2] = r32(s + 8); r[3] = r32(s + 12); r[12] = r32(s + 16); const back = r32(s + 20); r[13] = s + 24; const sp = irqb[2]; setCpsr(sp, true); r[15] = back; }
  function swi(n) {
    switch (n) {
      case 0: exit = r[0]; stop = true; return;
      case 1: { const f = r[0]; if (f & 1) ew8.fill(0); if (f & 2) iw8.fill(0, 0, 0x7e00); if (f & 4) pal8.fill(0); if (f & 8) vr8.fill(0); if (f & 16) oam8.fill(0); return; }
      case 2: halted = true; waitMask = 0; return;
      case 3: exit = r[0]; stop = true; return;
      case 4: case 5: halted = true; waitMask = n === 5 ? 1 : r[1]; io16[0x104] = 1; return;
      case 6: case 7: { let a = r[0], b = r[1]; if (n === 7) [a, b] = [b, a]; if (!b) { r[0] = a < 0 ? -1 : 1; r[1] = a; r[3] = 1; return; } const q = (a / b) | 0; r[0] = q; r[1] = a - Math.imul(q, b); r[3] = Math.abs(q); return; }
      case 8: r[0] = Math.floor(Math.sqrt(r[0] >>> 0)); return;
      case 0xa: { r[0] = Math.round(Math.atan2(r[1] << 16 >> 16, r[0] << 16 >> 16) / Math.PI * 32768) & 0xffff; return; }
      case 0xb: { let s = r[0], d = r[1]; const c = r[2], k = c & 0x1fffff, fix = c & 1 << 24; if (c & 1 << 26) { s &= ~3; d &= ~3; for (let i = 0; i < k; i++) { w32(d, r32(s)); d += 4; if (!fix) s += 4; } } else { s &= ~1; d &= ~1; for (let i = 0; i < k; i++) { w16(d, r16(s)); d += 2; if (!fix) s += 2; } } return; }
      case 0xc: { let s = r[0] & ~3, d = r[1] & ~3; const c = r[2], fix = c & 1 << 24; const k = ((c & 0x1fffff) + 7) & ~7; for (let i = 0; i < k; i++) { w32(d, r32(s)); d += 4; if (!fix) s += 4; } return; }
      case 0xe: { let s = r[0], d = r[1], k = r[2]; const st = r[3]; for (; k--;) { const a = r16(s) << 16 >> 16, b = r16(s + 2) << 16 >> 16, t = (r16(s + 4) >> 8) / 128 * Math.PI, ca = Math.cos(t), sa = Math.sin(t); w16(d, ca * a | 0); w16(d + st, -sa * a | 0); w16(d + 2 * st, sa * b | 0); w16(d + 3 * st, ca * b | 0); s += 8; d += 4 * st; } return; }
      case 0xf: { let s = r[0], d = r[1], k = r[2]; const st = r[3]; for (; k--;) { const a = r16(s) << 16 >> 16, b = r16(s + 2) << 16 >> 16, t = (r16(s + 4) >> 8) / 128 * Math.PI, ca = Math.cos(t), sa = Math.sin(t); w16(d, ca * a | 0); w16(d + st, -sa * a | 0); w16(d + 2 * st, sa * b | 0); w16(d + 3 * st, ca * b | 0); s += 8; d += 4 * st; } return; }
      case 0x11: case 0x12: { let s = r[0], d = r[1]; const len = r32(s) >>> 8; s += 4; const out = new Uint8Array(len + 32); let o = 0; while (o < len) { let f = r8(s++); for (let i = 0; i < 8 && o < len; i++, f <<= 1) { if (f & 128) { const a = r8(s++), b = r8(s++); let n2 = (a >> 4) + 3; const p = ((a & 15) << 8 | b) + 1; while (n2-- && o < len) { out[o] = out[o - p]; o++; } } else out[o++] = r8(s++); } } for (let i = 0; i < len; i += 2) w16(d + i, out[i] | out[i + 1] << 8); return; }
      case 0x14: case 0x15: { let s = r[0], d = r[1]; const len = r32(s) >>> 8; s += 4; const out = new Uint8Array(len + 130); let o = 0; while (o < len) { const f = r8(s++); if (f & 128) { const v = r8(s++); for (let i = (f & 127) + 3; i--;) out[o++] = v; } else for (let i = (f & 127) + 1; i--;) out[o++] = r8(s++); } for (let i = 0; i < len; i += 2) w16(d + i, out[i] | out[i + 1] << 8); return; }
      case 0x1f: case 0x19: case 0x25: case 0x28: case 0x29: case 0x2a: return;
      default: onLog("SWI " + n.toString(16) + " at " + (r[15] >>> 0).toString(16), 1);
    }
  }
  const cond = (c) => { switch (c) { case 0: return Z; case 1: return !Z; case 2: return C; case 3: return !C; case 4: return N; case 5: return !N; case 6: return V; case 7: return !V; case 8: return C && !Z; case 9: return !C || Z; case 10: return N === V; case 11: return N !== V; case 12: return !Z && N === V; case 13: return Z || N !== V; default: return 1; } };
  const addf = (a, b, c) => { const s = (a >>> 0) + (b >>> 0) + c, x = s | 0; C = s > 0xffffffff ? 1 : 0; V = ((a ^ x) & (b ^ x)) >>> 31; N = x >>> 31; Z = x === 0 ? 1 : 0; return x; };
  const nz = (x) => { N = x >>> 31; Z = x === 0 ? 1 : 0; };
  let bad = 0;
  function thumb() {
    const pc = r[15], a24 = pc >>> 24;
    const op = a24 === 8 || a24 === 9 ? rom16[(pc & 0x1ffffff) >> 1] : r16(pc);
    r[15] = pc + 2;
    switch (op >> 11) {
      case 0: { const s = r[op >> 3 & 7], n = op >> 6 & 31; let x = s; if (n) { C = s >>> (32 - n) & 1; x = s << n; } r[op & 7] = x; nz(x); return; }
      case 1: { const s = r[op >> 3 & 7], n = op >> 6 & 31; let x; if (n) { C = s >>> (n - 1) & 1; x = s >>> n | 0; } else { C = s >>> 31; x = 0; } r[op & 7] = x; nz(x); return; }
      case 2: { const s = r[op >> 3 & 7], n = op >> 6 & 31; let x; if (n) { C = s >>> (n - 1) & 1; x = s >> n; } else { C = s >>> 31; x = s >> 31; } r[op & 7] = x; nz(x); return; }
      case 3: { const a = r[op >> 3 & 7], b = op & 0x400 ? op >> 6 & 7 : r[op >> 6 & 7]; r[op & 7] = op & 0x200 ? addf(a, ~b, 1) : addf(a, b, 0); return; }
      case 4: { const x = op & 255; r[op >> 8 & 7] = x; N = 0; Z = x === 0 ? 1 : 0; return; }
      case 5: addf(r[op >> 8 & 7], ~(op & 255), 1); return;
      case 6: { const d = op >> 8 & 7; r[d] = addf(r[d], op & 255, 0); return; }
      case 7: { const d = op >> 8 & 7; r[d] = addf(r[d], ~(op & 255), 1); return; }
      case 8: {
        const d = op & 7, s = op >> 3 & 7;
        if (op & 0x400) {
          const hd = d | op >> 4 & 8, hs = op >> 3 & 15, v = hs === 15 ? pc + 4 : r[hs];
          switch (op >> 8 & 3) {
            case 0: { const x = (hd === 15 ? pc + 4 : r[hd]) + v | 0; r[hd] = hd === 15 ? x & ~1 : x; return; }
            case 1: addf(hd === 15 ? pc + 4 : r[hd], ~v, 1); return;
            case 2: r[hd] = hd === 15 ? v & ~1 : v; return;
            default: if (op & 0x80) r[14] = pc + 3; T = v & 1; r[15] = v & (T ? ~1 : ~3); return;
          }
        }
        let x;
        switch (op >> 6 & 15) {
          case 0: nz(r[d] &= r[s]); return; case 1: nz(r[d] ^= r[s]); return;
          case 2: { const n = r[s] & 255; x = r[d]; if (n) { if (n < 32) { C = x >>> (32 - n) & 1; x <<= n; } else { C = n === 32 ? x & 1 : 0; x = 0; } } r[d] = x; nz(x); return; }
          case 3: { const n = r[s] & 255; x = r[d]; if (n) { if (n < 32) { C = x >>> (n - 1) & 1; x = x >>> n | 0; } else { C = n === 32 ? x >>> 31 : 0; x = 0; } } r[d] = x; nz(x); return; }
          case 4: { const n = r[s] & 255; x = r[d]; if (n) { if (n < 32) { C = x >>> (n - 1) & 1; x >>= n; } else { C = x >>> 31; x >>= 31; } } r[d] = x; nz(x); return; }
          case 5: r[d] = addf(r[d], r[s], C); return; case 6: r[d] = addf(r[d], ~r[s], C); return;
          case 7: { const n = r[s] & 255; x = r[d]; if (n) { const k = n & 31; if (k) { C = x >>> (k - 1) & 1; x = x >>> k | x << (32 - k); } else C = x >>> 31; } r[d] = x; nz(x); return; }
          case 8: nz(r[d] & r[s]); return; case 9: r[d] = addf(0, ~r[s], 1); return; case 10: addf(r[d], ~r[s], 1); return; case 11: addf(r[d], r[s], 0); return;
          case 12: nz(r[d] |= r[s]); return; case 13: x = Math.imul(r[d], r[s]); r[d] = x; nz(x); return; case 14: nz(r[d] &= ~r[s]); return; default: nz(r[d] = ~r[s]); return;
        }
      }
      case 9: r[op >> 8 & 7] = r32((pc + 4 & ~3) + (op & 255) * 4); return;
      case 10: case 11: { const a = r[op >> 3 & 7] + r[op >> 6 & 7] | 0, d = op & 7; switch (op >> 9 & 7) { case 0: w32(a, r[d]); return; case 1: w16(a, r[d] & 0xffff); return; case 2: w8(a, r[d] & 255); return; case 3: r[d] = r8(a) << 24 >> 24; return; case 4: r[d] = r32r(a); return; case 5: r[d] = r16(a); return; case 6: r[d] = r8(a); return; default: r[d] = r16(a) << 16 >> 16; return; } }
      case 12: w32(r[op >> 3 & 7] + (op >> 6 & 31) * 4 | 0, r[op & 7]); return;
      case 13: r[op & 7] = r32r(r[op >> 3 & 7] + (op >> 6 & 31) * 4 | 0); return;
      case 14: w8(r[op >> 3 & 7] + (op >> 6 & 31) | 0, r[op & 7] & 255); return;
      case 15: r[op & 7] = r8(r[op >> 3 & 7] + (op >> 6 & 31) | 0); return;
      case 16: w16(r[op >> 3 & 7] + (op >> 6 & 31) * 2 | 0, r[op & 7] & 0xffff); return;
      case 17: r[op & 7] = r16(r[op >> 3 & 7] + (op >> 6 & 31) * 2 | 0); return;
      case 18: w32(r[13] + (op & 255) * 4 | 0, r[op >> 8 & 7]); return;
      case 19: r[op >> 8 & 7] = r32r(r[13] + (op & 255) * 4 | 0); return;
      case 20: r[op >> 8 & 7] = (pc + 4 & ~3) + (op & 255) * 4; return;
      case 21: r[op >> 8 & 7] = r[13] + (op & 255) * 4; return;
      case 22: case 23: {
        if ((op & 0xff00) === 0xb000) { r[13] += op & 128 ? -(op & 127) * 4 : (op & 127) * 4; return; }
        if ((op & 0x0600) === 0x0400) { let l = op & 255; if (op & 0x800) { let s = r[13]; for (let i = 0; l; i++, l >>= 1) if (l & 1) { r[i] = r32(s); s += 4; } if (op & 256) { r[15] = r32(s) & ~1; s += 4; } r[13] = s; } else { let n = op & 256 ? 1 : 0; for (let m = l; m; m &= m - 1) n++; let s = r[13] - n * 4; r[13] = s; for (let i = 0; l; i++, l >>= 1) if (l & 1) { w32(s, r[i]); s += 4; } if (op & 256) w32(s, r[14]); } return; }
        break; }
      case 24: { const b = op >> 8 & 7; let s = r[b], l = op & 255; for (let i = 0; l; i++, l >>= 1) if (l & 1) { w32(s, r[i]); s += 4; } r[b] = s; return; }
      case 25: { const b = op >> 8 & 7; let s = r[b], l = op & 255; const inn = l >> b & 1; for (let i = 0; l; i++, l >>= 1) if (l & 1) { r[i] = r32(s); s += 4; } if (!inn) r[b] = s; return; }
      case 26: case 27: { const c = op >> 8 & 15; if (c === 15) { swi(op & 255); return; } if (c === 14) break; if (cond(c)) r[15] = pc + 4 + (op << 24 >> 23); return; }
      case 28: r[15] = pc + 4 + (op << 21 >> 20); return;
      case 30: r[14] = pc + 4 + (op << 21 >> 9); return;
      case 31: { const t = r[14] + (op & 0x7ff) * 2; r[14] = pc + 3; r[15] = t & ~1; return; }
    }
    crash("thumb " + op.toString(16), pc);
  }
  function crash(w, pc) { onLog("CRASH " + w + " at " + (pc >>> 0).toString(16) + " lr " + (r[14] >>> 0).toString(16), 0); stop = true; exit = -1; }
  let sc = 0;
  const shift = (v, t, n, imm) => {
    if (imm && n === 0) { if (t === 0) { sc = C; return v; } if (t === 3) { sc = v & 1; return v >>> 1 | C << 31; } n = 32; }
    if (n === 0) { sc = C; return v; }
    switch (t) {
      case 0: if (n < 32) { sc = v >>> (32 - n) & 1; return v << n; } sc = n === 32 ? v & 1 : 0; return 0;
      case 1: if (n < 32) { sc = v >>> (n - 1) & 1; return v >>> n | 0; } sc = n === 32 ? v >>> 31 : 0; return 0;
      case 2: if (n < 32) { sc = v >>> (n - 1) & 1; return v >> n; } sc = v >>> 31; return v >> 31;
      default: n &= 31; if (!n) { sc = v >>> 31; return v; } sc = v >>> (n - 1) & 1; return v >>> n | v << (32 - n);
    } };
  function arm() {
    const pc = r[15]; if (pc === 0x138) { irqEnd(); return; }
    const op = r32(pc); r[15] = pc + 4;
    if (op >>> 28 !== 14 && !cond(op >>> 28)) return;
    const rd = op >> 12 & 15, rn = op >> 16 & 15, R = (i, e = 8) => i === 15 ? pc + e : r[i];
    switch (op >> 25 & 7) {
      case 0: case 1: {
        if ((op & 0x0ffffff0) === 0x012fff10) { const v = R(op & 15); T = v & 1; r[15] = v & (T ? ~1 : ~3); return; }
        if (!(op & 1 << 25) && (op & 0x90) === 0x90) {
          const k = op >> 5 & 3;
          if (k === 0) {
            if (op & 1 << 24) { const a = r[rn], v = r[op & 15]; if (op & 1 << 22) { const o = r8(a); w8(a, v & 255); r[rd] = o; } else { const o = r32r(a); w32(a, v); r[rd] = o; } return; }
            const rm = r[op & 15], rs = r[op >> 8 & 15];
            if (!(op & 1 << 23)) { let x = Math.imul(rm, rs); if (op & 1 << 21) x = x + r[rd] | 0; r[rn] = x; if (op & 1 << 20) nz(x); return; }
            let x = op & 1 << 22 ? BigInt(rm) * BigInt(rs) : BigInt(rm >>> 0) * BigInt(rs >>> 0); if (op & 1 << 21) x += BigInt(r[rn] >>> 0) << 32n | BigInt(r[rd] >>> 0); x = BigInt.asUintN(64, x);
            r[rd] = Number(x & 0xffffffffn); r[rn] = Number(x >> 32n); if (op & 1 << 20) { N = r[rn] >>> 31; Z = x === 0n ? 1 : 0; } return;
          }
          const off = op & 1 << 22 ? (op >> 4 & 0xf0) | op & 15 : r[op & 15], up = op & 1 << 23 ? off : -off; let a = R(rn); const pre = op & 1 << 24; if (pre) a = a + up | 0;
          if (op & 1 << 20) { const v = k === 1 ? r16(a) : k === 2 ? r8(a) << 24 >> 24 : r16(a) << 16 >> 16; if (!pre) r[rn] = a + up; else if (op & 1 << 21) r[rn] = a; r[rd] = v; } else { w16(a, R(rd, 12) & 0xffff); if (!pre) r[rn] = a + up; else if (op & 1 << 21) r[rn] = a; }
          return;
        }
        const o = op >> 21 & 15, S = op & 1 << 20;
        if (o >= 8 && o < 12 && !S) {
          const spsr = op & 1 << 22;
          if (op & 1 << 21) { const v = op & 1 << 25 ? shift(op & 255, 3, (op >> 7 & 30), false) : r[op & 15]; if (spsr) { const b = bankOf(mode); b[2] = (op & 1 << 16 ? v & 255 : b[2] & 255) | (op & 1 << 19 ? v & 0xff000000 : b[2] & 0xff000000); } else { if (op & 1 << 16) { I = v >> 7 & 1; setMode(v & 0x1f); } if (op & 1 << 19) setCpsr(v, false); } }
          else r[rd] = spsr ? bankOf(mode)[2] : cpsr();
          return;
        }
        let b, e = 8; if (op & 1 << 25) { const n = op >> 7 & 30; b = n ? shift(op & 255, 3, n, false) : (sc = C, op & 255); } else if (op & 16) { e = 12; b = shift(R(op & 15, 12), op >> 5 & 3, r[op >> 8 & 15] & 255, false); } else b = shift(R(op & 15), op >> 5 & 3, op >> 7 & 31, true);
        const a = R(rn, e); let x, w = true; const n0 = N, z0 = Z, c0 = C, v0 = V;
        switch (o) {
          case 0: x = a & b; break; case 1: x = a ^ b; break; case 2: x = addf(a, ~b, 1); break; case 3: x = addf(b, ~a, 1); break; case 4: x = addf(a, b, 0); break; case 5: x = addf(a, b, c0); break; case 6: x = addf(a, ~b, c0); break; case 7: x = addf(b, ~a, c0); break;
          case 8: x = a & b; w = false; break; case 9: x = a ^ b; w = false; break; case 10: x = addf(a, ~b, 1); w = false; break; case 11: x = addf(a, b, 0); w = false; break; case 12: x = a | b; break; case 13: x = b; break; case 14: x = a & ~b; break; default: x = ~b;
        }
        if (!S) { N = n0; Z = z0; C = c0; V = v0; } else if (o < 2 || o === 8 || o === 9 || o > 11) { nz(x); C = sc; }
        if (w) { r[rd] = x; if (rd === 15) { if (S) setCpsr(bankOf(mode)[2], true); r[15] = x & (T ? ~1 : ~3); } }
        return; }
      case 2: case 3: {
        const off = op & 1 << 25 ? shift(R(op & 15), op >> 5 & 3, op >> 7 & 31, true) : op & 0xfff, up = op & 1 << 23 ? off : -off; let a = R(rn); const pre = op & 1 << 24; if (pre) a = a + up | 0;
        if (op & 1 << 20) { const v = op & 1 << 22 ? r8(a) : r32r(a); if (!pre) r[rn] = a + up; else if (op & 1 << 21) r[rn] = a; r[rd] = v; if (rd === 15) r[15] = v & ~3; } else { const v = R(rd, 12); if (op & 1 << 22) w8(a, v & 255); else w32(a, v); if (!pre) r[rn] = a + up; else if (op & 1 << 21) r[rn] = a; }
        return; }
      case 4: {
        let l = op & 0xffff, n = 0; for (let m = l; m; m &= m - 1) n++; const base = r[rn], up = op & 1 << 23, pre = op & 1 << 24; let s = up ? base + (pre ? 4 : 0) : base - n * 4 + (pre ? 0 : 4); const end = up ? base + n * 4 : base - n * 4;
        if (op & 1 << 20) { if (op & 1 << 21) r[rn] = end; for (let i = 0; i < 16; i++) if (l >> i & 1) { r[i] = r32(s); s += 4; } if (l & 0x8000) { if (op & 1 << 22) setCpsr(bankOf(mode)[2], true); r[15] &= T ? ~1 : ~3; } }
        else { for (let i = 0; i < 16; i++) if (l >> i & 1) { w32(s, R(i, 12)); s += 4; } if (op & 1 << 21) r[rn] = end; }
        return; }
      case 5: if (op & 1 << 24) r[14] = pc + 4; r[15] = pc + 8 + (op << 8 >> 6); return;
      case 7: if (op & 1 << 24) { swi(op >> 16 & 255); return; }
    }
    crash("arm " + (op >>> 0).toString(16), pc);
  }
  const LINE = 420;
  function scan() {
    line = (line + 1) % 228; const ds = io16[2];
    if (line === 160) { for (let c = 0; c < 4; c++) { const k = io16[(0xba + c * 12) >> 1]; if ((k & 0x8000) && (k >> 12 & 3) === 1) dma(c, false); } if (ds & 8) io16[0x101] |= 1; }
    if ((ds & 32) && line === ds >> 8) io16[0x101] |= 4;
    if (ds & 16) io16[0x101] |= 2;
  }
  r[13] = 0x3007f00; irqb[0] = 0x3007fa0; svcb[0] = 0x3007fe0; r[15] = 0x8000000; io16[0x130 >> 1] = 0x3ff;
  let inst = 0;
  function run(max) {
    const until = inst + max;
    while (!stop && inst < until) {
      if (halted) { let g = 0; while (halted && g++ < 1000) { scan(); irq(); } if (halted) { onLog("HANG", 0); halted = false; } }
      let n = LINE; inst += LINE; steps += LINE;
      while (n-- > 0 && !stop && !halted) { if (T) thumb(); else arm(); const p = r[15] >>> 24; if (p > 9 || p < 2 && r[15] !== 0x138) { crash("jump", r[15]); break; } }
      scan(); irq();
    }
    return { exit, inst, stop };
  }
  return { run, r, r8, r16, r32, w8, w16, w32, rom8, ew8, iw8, get exit() { return exit; }, get inst() { return inst; } };
}
