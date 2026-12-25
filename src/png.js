// Minimal PNG writer. `deflate` is zlib.deflateSync in Node or a CompressionStream wrapper in the browser.

const TABLE = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1;
  return n;
});
function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const out = new Uint8Array(body.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  view.setUint32(body.length + 8, crc(out.subarray(4, body.length + 8)));
  return out;
}

/** Encode a Surface. Returns a Uint8Array, or a promise of one when `deflate` is async. */
export function encodePNG(surface, deflate) {
  const { w, h } = surface, bytes = surface.bytes(), raw = new Uint8Array(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) raw.set(bytes.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, w); view.setUint32(4, h);
  head.set([8, 6], 8);
  const finish = data => {
    const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', data), chunk('IEND', new Uint8Array(0))];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };
  const packed = deflate(raw);
  return typeof packed.then === 'function' ? packed.then(finish) : finish(packed);
}
