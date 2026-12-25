// Two bitmap fonts, so text in PNG, GIF and SVG never depends on installed fonts.
// `body` is 5 × 7, stored as column bytes. `tiny` is 3 × 5, stored as five rows of three bits.

const BODY = `0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0008070300 001c224100 0041221c00
2a1c7f1c2a 08083e0808 0080703000 0808080808 0000606000 2010080402 3e5149453e 00427f4000 7249494946 2141494d33
1814127f10 2745454539 3c4a494931 4121110907 3649494936 464949291e 0000140000 0040340000 0008142241 1414141414
0041221408 0201590906 3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173
7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e 7f09090906 3e4151215e
7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6159494d43 007f414141
0204081020 004141417f 0402010204 4040404040 0003070800 2054547840 7f28444438 3844444428 384444287f 3854545418
00087e0902 18a4a49c78 7f08040478 00447d4000 2040403d00 7f10284400 00417f4000 7c04780478 7c08040478 3844444438
fc18242418 18242418fc 7c08040408 4854545424 04043f4424 3c40407c20 1c2040201c 3c4030403c 4428102844 4c9090907c
4464544c44 0008364100 0000770000 0041360800 0201020402`.split(/\s+/);

const TINY = {
  ' ': '00000', '!': '22202', '"': '55000', '#': '57575', "'": '22000', '(': '12221', ')': '42224', '*': '05250',
  '+': '02720', ',': '00024', '-': '00700', '.': '00002', '/': '11244', ':': '02020', '_': '00007', '?': '61202',
  '@': '75747', '&': '25253', '%': '51245', '=': '07070', '<': '12421', '>': '42124', '|': '22222', '~': '03600',
  0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
  K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
  U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', '[': '64446', ']': '31113'
};

const glyphs = {
  body: { height: 7, gap: 1, space: 3, map: new Map(BODY.map((hex, i) => [String.fromCharCode(32 + i), hex.match(/../g).map(v => parseInt(v, 16))])) },
  tiny: { height: 5, gap: 1, space: 2, map: new Map(Object.entries(TINY).map(([ch, rows]) => [ch, [2, 1, 0].map(bit => [...rows].reduce((n, r, y) => n | (r >> bit & 1) << y, 0))])) }
};
function columns(font, ch) {
  const cols = font.map.get(ch) || font.map.get(ch.normalize('NFD')[0]) || font.map.get('?');
  let from = 0, to = cols.length;
  while (from < to && !cols[from]) from++;
  while (to > from && !cols[to - 1]) to--;
  return from === to ? null : cols.slice(from, to);
}
const prepare = (text, name) => name === 'tiny' ? String(text).toUpperCase() : String(text);

export function textWidth(text, name = 'body', size = 1) {
  const font = glyphs[name];
  let width = 0;
  for (const ch of prepare(text, name)) width += (columns(font, ch)?.length ?? font.space) + font.gap;
  return Math.max(0, width - font.gap) * size;
}
/** Draw text with its top-left corner at x, y. Returns the width that was used. */
export function drawText(surface, text, x, y, color, { font: name = 'body', size = 1, shadow = 0 } = {}) {
  const font = glyphs[name];
  if (shadow) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(surface, text, x + dx * size, y + dy * size, shadow, { font: name, size });
  let at = x;
  for (const ch of prepare(text, name)) {
    const cols = columns(font, ch);
    if (cols) cols.forEach((bits, i) => { for (let r = 0; r < 8; r++) if (bits >> r & 1) surface.box(at + i * size, y + r * size, size, size, color); });
    at += ((cols?.length ?? font.space) + font.gap) * size;
  }
  return at - x - font.gap * size;
}
/** Shorten text until it fits. */
export function fitText(text, width, name = 'body', size = 1) {
  if (textWidth(text, name, size) <= width) return text;
  let chars = [...text];
  while (chars.length && textWidth(chars.join('') + '..', name, size) > width) chars.pop();
  return chars.length ? chars.join('') + '..' : '';
}
