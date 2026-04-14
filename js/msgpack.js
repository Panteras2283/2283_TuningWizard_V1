/**
 * Minimal MessagePack encoder/decoder for NT4 protocol
 * Handles all types required by NetworkTables 4:
 * nil, boolean, int (all widths), float32, float64, string, bytes, arrays, maps
 */
const MsgPack = (() => {
  const textDecoder = new TextDecoder();
  const textEncoder = new TextEncoder();

  // ── Decoder ──────────────────────────────────────────────────────────────

  function decode(buffer) {
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ctx = { bytes, view, pos: 0 };
    return _decode(ctx);
  }

  /** Decode all concatenated msgpack values from a single binary frame. */
  function* decodeMulti(buffer) {
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ctx = { bytes, view, pos: 0 };
    while (ctx.pos < bytes.length) {
      yield _decode(ctx);
    }
  }

  function _decode(ctx) {
    const b = ctx.view.getUint8(ctx.pos++);

    if (b <= 0x7f) return b;                        // positive fixint
    if (b >= 0x80 && b <= 0x8f) return _map(ctx, b & 0x0f);   // fixmap
    if (b >= 0x90 && b <= 0x9f) return _arr(ctx, b & 0x0f);   // fixarray
    if (b >= 0xa0 && b <= 0xbf) return _str(ctx, b & 0x1f);   // fixstr
    if (b >= 0xe0) return b - 256;                  // negative fixint

    switch (b) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;

      // Unsigned integers
      case 0xcc: return _u8(ctx);
      case 0xcd: return _u16(ctx);
      case 0xce: return _u32(ctx);
      case 0xcf: return _u64(ctx);   // → BigInt

      // Signed integers
      case 0xd0: return _i8(ctx);
      case 0xd1: return _i16(ctx);
      case 0xd2: return _i32(ctx);
      case 0xd3: return _i64(ctx);   // → BigInt

      // Floats
      case 0xca: { const v = ctx.view.getFloat32(ctx.pos); ctx.pos += 4; return v; }
      case 0xcb: { const v = ctx.view.getFloat64(ctx.pos); ctx.pos += 8; return v; }

      // Strings
      case 0xd9: return _str(ctx, _u8(ctx));
      case 0xda: return _str(ctx, _u16(ctx));
      case 0xdb: return _str(ctx, _u32(ctx));

      // Byte arrays
      case 0xc4: return _bytes(ctx, _u8(ctx));
      case 0xc5: return _bytes(ctx, _u16(ctx));
      case 0xc6: return _bytes(ctx, _u32(ctx));

      // Arrays
      case 0xdc: return _arr(ctx, _u16(ctx));
      case 0xdd: return _arr(ctx, _u32(ctx));

      // Maps
      case 0xde: return _map(ctx, _u16(ctx));
      case 0xdf: return _map(ctx, _u32(ctx));

      default: throw new Error(`Unknown msgpack byte: 0x${b.toString(16)} at pos ${ctx.pos - 1}`);
    }
  }

  function _u8(c)  { return c.view.getUint8(c.pos++); }
  function _i8(c)  { return c.view.getInt8(c.pos++); }
  function _u16(c) { const v = c.view.getUint16(c.pos); c.pos += 2; return v; }
  function _i16(c) { const v = c.view.getInt16(c.pos); c.pos += 2; return v; }
  function _u32(c) { const v = c.view.getUint32(c.pos); c.pos += 4; return v; }
  function _i32(c) { const v = c.view.getInt32(c.pos); c.pos += 4; return v; }
  function _u64(c) {
    const hi = c.view.getUint32(c.pos), lo = c.view.getUint32(c.pos + 4);
    c.pos += 8;
    return (BigInt(hi) << 32n) | BigInt(lo);
  }
  function _i64(c) {
    const hi = c.view.getInt32(c.pos), lo = c.view.getUint32(c.pos + 4);
    c.pos += 8;
    return (BigInt(hi) << 32n) | BigInt(lo);
  }
  function _str(c, len) {
    const v = textDecoder.decode(c.bytes.subarray(c.pos, c.pos + len));
    c.pos += len; return v;
  }
  function _bytes(c, len) {
    const v = c.bytes.slice(c.pos, c.pos + len);
    c.pos += len; return v;
  }
  function _arr(c, len) {
    const a = new Array(len);
    for (let i = 0; i < len; i++) a[i] = _decode(c);
    return a;
  }
  function _map(c, len) {
    const o = {};
    for (let i = 0; i < len; i++) { const k = _decode(c); o[k] = _decode(c); }
    return o;
  }

  // ── Encoder ──────────────────────────────────────────────────────────────

  function encode(value) {
    const chunks = [];
    _encode(value, chunks);
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out;
  }

  function _encode(value, chunks) {
    if (value === null || value === undefined) {
      chunks.push(new Uint8Array([0xc0])); return;
    }
    if (typeof value === 'boolean') {
      chunks.push(new Uint8Array([value ? 0xc3 : 0xc2])); return;
    }
    if (typeof value === 'bigint') { _encBigInt(value, chunks); return; }
    if (typeof value === 'number') { _encNumber(value, chunks); return; }
    if (typeof value === 'string') { _encString(value, chunks); return; }
    if (value instanceof Uint8Array || value instanceof ArrayBuffer) {
      const b = value instanceof ArrayBuffer ? new Uint8Array(value) : value;
      _encBytesHeader(b.length, chunks);
      chunks.push(b); return;
    }
    if (Array.isArray(value)) {
      _encArrayHeader(value.length, chunks);
      for (const item of value) _encode(item, chunks); return;
    }
    throw new Error(`Cannot msgpack encode: ${typeof value}`);
  }

  function _encNumber(n, chunks) {
    if (!Number.isFinite(n)) {
      const b = new Uint8Array(9); b[0] = 0xcb;
      new DataView(b.buffer).setFloat64(1, n); chunks.push(b); return;
    }
    if (Number.isInteger(n)) {
      if (n >= 0 && n <= 0x7f)       { chunks.push(new Uint8Array([n])); return; }
      if (n >= -32 && n < 0)         { chunks.push(new Uint8Array([n + 256])); return; }
      if (n >= 0 && n <= 0xff)       { chunks.push(new Uint8Array([0xcc, n])); return; }
      if (n >= 0 && n <= 0xffff)     { const b=new Uint8Array(3);b[0]=0xcd;new DataView(b.buffer).setUint16(1,n);chunks.push(b);return; }
      if (n >= 0 && n <= 0xffffffff) { const b=new Uint8Array(5);b[0]=0xce;new DataView(b.buffer).setUint32(1,n);chunks.push(b);return; }
      if (n >= -0x80 && n < -32)     { chunks.push(new Uint8Array([0xd0, n + 256])); return; }
      if (n >= -0x8000 && n < -0x80) { const b=new Uint8Array(3);b[0]=0xd1;new DataView(b.buffer).setInt16(1,n);chunks.push(b);return; }
      if (n >= -0x80000000 && n < 0) { const b=new Uint8Array(5);b[0]=0xd2;new DataView(b.buffer).setInt32(1,n);chunks.push(b);return; }
    }
    // float64 fallback
    const b = new Uint8Array(9); b[0] = 0xcb;
    new DataView(b.buffer).setFloat64(1, n); chunks.push(b);
  }

  function _encBigInt(n, chunks) {
    if (n >= 0n) {
      const b = new Uint8Array(9); b[0] = 0xcf;
      const dv = new DataView(b.buffer);
      dv.setUint32(1, Number(n >> 32n));
      dv.setUint32(5, Number(n & 0xffffffffn));
      chunks.push(b);
    } else {
      // Two's complement int64
      const neg = -n;
      const b = new Uint8Array(9); b[0] = 0xd3;
      const dv = new DataView(b.buffer);
      dv.setUint32(1, Number(((neg - 1n) >> 32n ^ 0xffffffffn) & 0xffffffffn));
      dv.setUint32(5, Number((neg - 1n & 0xffffffffn) ^ 0xffffffffn));
      chunks.push(b);
    }
  }

  function _encString(s, chunks) {
    const enc = textEncoder.encode(s);
    if (enc.length <= 31)      { chunks.push(new Uint8Array([0xa0 | enc.length])); }
    else if (enc.length<=0xff)  { chunks.push(new Uint8Array([0xd9, enc.length])); }
    else if (enc.length<=0xffff){ const h=new Uint8Array(3);h[0]=0xda;new DataView(h.buffer).setUint16(1,enc.length);chunks.push(h); }
    else                        { const h=new Uint8Array(5);h[0]=0xdb;new DataView(h.buffer).setUint32(1,enc.length);chunks.push(h); }
    chunks.push(enc);
  }

  function _encBytesHeader(len, chunks) {
    if (len<=0xff)   { chunks.push(new Uint8Array([0xc4, len])); }
    else if (len<=0xffff){ const h=new Uint8Array(3);h[0]=0xc5;new DataView(h.buffer).setUint16(1,len);chunks.push(h); }
    else             { const h=new Uint8Array(5);h[0]=0xc6;new DataView(h.buffer).setUint32(1,len);chunks.push(h); }
  }

  function _encArrayHeader(len, chunks) {
    if (len<=15)     { chunks.push(new Uint8Array([0x90 | len])); }
    else if (len<=0xffff){ const h=new Uint8Array(3);h[0]=0xdc;new DataView(h.buffer).setUint16(1,len);chunks.push(h); }
    else             { const h=new Uint8Array(5);h[0]=0xdd;new DataView(h.buffer).setUint32(1,len);chunks.push(h); }
  }

  return { encode, decode, decodeMulti };
})();
