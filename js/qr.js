/* ============================================================
   VIKING RAID — qr.js
   Offline QR code generator (byte mode, error correction level L,
   versions 1-9, fixed mask 0). No network or library needed.
   Used for invite links and the cloud sync code.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const QR = (global.QR = {});
  const MAX_VERSION = 9;
  // Data codewords and ECC codewords per block for level L (ISO/IEC 18004).
  const DATA_CW = [0, 19, 34, 55, 80, 108, 136, 156, 194, 232];
  const ECC_PER_BLOCK = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30];
  const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2];
  const ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46],
  };

  function utf8(text) {
    if (typeof TextEncoder !== "undefined") return Array.prototype.slice.call(new TextEncoder().encode(text));
    const raw = unescape(encodeURIComponent(String(text)));
    const out = [];
    for (let i = 0; i < raw.length; i++) out.push(raw.charCodeAt(i));
    return out;
  }

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }

  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    const result = new Array(divisor.length).fill(0);
    for (let k = 0; k < data.length; k++) {
      const factor = data[k] ^ result.shift();
      result.push(0);
      for (let i = 0; i < divisor.length; i++) result[i] ^= gfMul(divisor[i], factor);
    }
    return result;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= MAX_VERSION; v++) {
      if (4 + 8 + byteLen * 8 <= DATA_CW[v] * 8) return v;
    }
    return 0;
  }

  function buildCodewords(bytes, version) {
    const capacityBits = DATA_CW[version] * 8;
    const bits = [];
    const pushBits = function (val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(4, 4); // byte mode
    pushBits(bytes.length, 8);
    bytes.forEach(function (b) { pushBits(b, 8); });
    const term = Math.min(4, capacityBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const words = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      words.push(b);
    }
    const pad = [0xec, 0x11];
    let pi = 0;
    while (words.length < DATA_CW[version]) words.push(pad[pi++ % 2]);
    return words;
  }

  function interleave(words, version) {
    const blocks = BLOCKS[version];
    const eccLen = ECC_PER_BLOCK[version];
    const blockData = DATA_CW[version] / blocks;
    const dataBlocks = [];
    const eccBlocks = [];
    const div = rsDivisor(eccLen);
    for (let b = 0; b < blocks; b++) {
      const part = words.slice(b * blockData, (b + 1) * blockData);
      dataBlocks.push(part);
      eccBlocks.push(rsRemainder(part, div));
    }
    const out = [];
    for (let i = 0; i < blockData; i++) {
      for (let b = 0; b < blocks; b++) out.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < eccLen; i++) {
      for (let b = 0; b < blocks; b++) out.push(eccBlocks[b][i]);
    }
    return out;
  }

  function formatBits() {
    // ECC level L = 01, mask 0 = 000 -> 5 data bits 01000.
    const data = 0x08;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionBits(version) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (version << 12) | rem;
  }

  function buildMatrix(text) {
    const bytes = utf8(String(text == null ? "" : text));
    const version = pickVersion(bytes.length);
    if (!version) return null;
    const size = 17 + version * 4;
    const mod = [];
    const func = [];
    for (let r = 0; r < size; r++) {
      mod.push(new Array(size).fill(false));
      func.push(new Array(size).fill(false));
    }
    const set = function (r, c, dark, isFunc) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = !!dark;
      if (isFunc) func[r][c] = true;
    };
    const bit = function (val, i) { return ((val >>> i) & 1) !== 0; };

    // Timing patterns
    for (let i = 0; i < size; i++) {
      set(6, i, i % 2 === 0, true);
      set(i, 6, i % 2 === 0, true);
    }
    // Finder patterns with separators
    const finder = function (cr, cc) {
      for (let dr = -4; dr <= 4; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const r = cr + dr, c = cc + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const m = Math.max(Math.abs(dr), Math.abs(dc));
          set(r, c, m === 3 || m <= 1, true);
        }
      }
    };
    finder(3, 3);
    finder(3, size - 4);
    finder(size - 4, 3);
    // Alignment patterns
    const centers = ALIGN[version];
    centers.forEach(function (cr) {
      centers.forEach(function (cc) {
        if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) return;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const m = Math.max(Math.abs(dr), Math.abs(dc));
            set(cr + dr, cc + dc, m !== 1, true);
          }
        }
      });
    });
    // Reserve and draw format bits (mask 0)
    const fmt = formatBits();
    for (let i = 0; i <= 5; i++) set(i, 8, bit(fmt, i), true);
    set(7, 8, bit(fmt, 6), true);
    set(8, 8, bit(fmt, 7), true);
    set(8, 7, bit(fmt, 8), true);
    for (let i = 9; i < 15; i++) set(8, 14 - i, bit(fmt, i), true);
    for (let i = 0; i < 8; i++) set(8, size - 1 - i, bit(fmt, i), true);
    for (let i = 8; i < 15; i++) set(size - 15 + i, 8, bit(fmt, i), true);
    set(size - 8, 8, true, true); // dark module
    // Version information (version 7 and up)
    if (version >= 7) {
      const vb = versionBits(version);
      for (let i = 0; i < 18; i++) {
        const b = bit(vb, i);
        const a = size - 11 + (i % 3);
        const c = Math.floor(i / 3);
        set(c, a, b, true);
        set(a, c, b, true);
      }
    }
    // Data and ECC codewords, zigzag placement, mask 0
    const all = interleave(buildCodewords(bytes, version), version);
    const totalBits = all.length * 8;
    let idx = 0;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const row = upward ? size - 1 - i : i;
        for (let j = 0; j < 2; j++) {
          const c = col - j;
          if (func[row][c]) continue;
          let b = 0;
          if (idx < totalBits) b = (all[idx >>> 3] >>> (7 - (idx & 7))) & 1;
          idx++;
          if ((row + c) % 2 === 0) b ^= 1;
          mod[row][c] = b === 1;
        }
      }
      upward = !upward;
    }
    return { size: size, version: version, modules: mod };
  }

  QR.versionFor = function (text) {
    return pickVersion(utf8(String(text == null ? "" : text)).length);
  };

  QR.matrix = function (text) {
    const m = buildMatrix(text);
    return m ? m.modules : null;
  };

  // SVG string with a 4-module quiet zone. Returns "" if the text is too long.
  QR.toSvg = function (text, opts) {
    const m = buildMatrix(text);
    if (!m) return "";
    const o = opts || {};
    const quiet = 4;
    const dim = m.size + quiet * 2;
    const dark = o.dark || "#0b1030";
    const light = o.light || "#ffffff";
    let path = "";
    for (let r = 0; r < m.size; r++) {
      for (let c = 0; c < m.size; c++) {
        if (m.modules[r][c]) path += "M" + (c + quiet) + "," + (r + quiet) + "h1v1h-1z";
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + " " + dim + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect width="' + dim + '" height="' + dim + '" fill="' + light + '"/>' +
      '<path d="' + path + '" fill="' + dark + '"/></svg>';
  };
})(typeof window !== "undefined" ? window : this);
