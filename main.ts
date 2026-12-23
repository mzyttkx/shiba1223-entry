// The Shiba Barista, Concentrating
//
// One square, wordless picture drawn with shapes only (Node standard
// library, hand-rolled PNG encoder). The charm is in the focus: a
// cream-and-rust Shiba in a green apron leans over the cafe counter,
// tongue just peeking out, both paws steadying a steel pitcher while
// a thin white stream of milk lands exactly in the middle of a
// ceramic cup. The latte art is already forming -- a rosetta heart in
// the crema -- and the steam curls up past ears that are not moving
// for anything. Warm cafe backdrop, hanging lamps, no text anywhere:
// the concentration tells the whole story.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);
type Color = [number, number, number];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function mix(a: Color, b: Color, t: number): Color {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
function setPx(x: number, y: number, color: Color, alpha = 1): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
  const i = (yi * W + xi) * 4;
  const a = clamp(alpha, 0, 1);
  px[i] = Math.round(px[i] * (1 - a) + color[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + color[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + color[2] * a);
  px[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, color: Color, alpha = 1): void {
  for (let yy = Math.floor(y); yy < y + h; yy++)
    for (let xx = Math.floor(x); xx < x + w; xx++) setPx(xx, yy, color, alpha);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, color: Color, alpha = 1): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, color, alpha);
    }
}
function circle(cx: number, cy: number, r: number, color: Color, alpha = 1): void {
  ellipse(cx, cy, r, r, color, alpha);
}
/** Ellipse with a bold ink outline, for the main actors. */
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, color: Color, ink: Color, outline = 7): void {
  ellipse(cx, cy, rx + outline, ry + outline, ink);
  ellipse(cx, cy, rx, ry, color);
}
function line(x0: number, y0: number, x1: number, y1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++)
    circle(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps), width / 2, color, alpha);
}
function polygon(points: Array<[number, number]>, color: Color, alpha = 1): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      if (inside) setPx(x, y, color, alpha);
    }
}
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry)));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    circle(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, width / 2, color, alpha);
  }
}
/** One paw print: a pad plus four toe beans, rotated by `rot`. */
function pawPrint(cx: number, cy: number, scale: number, rot: number, color: Color, alpha: number): void {
  const place = (dx: number, dy: number, r: number) => {
    const x = cx + (dx * Math.cos(rot) - dy * Math.sin(rot)) * scale;
    const y = cy + (dx * Math.sin(rot) + dy * Math.cos(rot)) * scale;
    ellipse(x, y, r * scale, r * 0.78 * scale, color, alpha);
  };
  place(0, 6, 17);
  place(-24, -14, 8);
  place(-8, -22, 8);
  place(9, -22, 8);
  place(24, -13, 8);
}

const C = {
  ink: [52, 36, 30] as Color,
  wallTop: [250, 232, 204] as Color,
  wallLow: [238, 205, 164] as Color,
  shelf: [146, 96, 62] as Color,
  lamp: [240, 178, 84] as Color,
  counterTop: [178, 120, 76] as Color,
  counterFront: [128, 82, 52] as Color,
  counterDark: [100, 62, 40] as Color,
  shiba: [222, 138, 74] as Color,
  shibaDark: [188, 102, 52] as Color,
  cream: [253, 238, 214] as Color,
  pink: [244, 156, 150] as Color,
  nose: [48, 34, 34] as Color,
  apron: [72, 138, 110] as Color,
  apronDark: [52, 108, 84] as Color,
  steel: [196, 206, 214] as Color,
  steelDark: [140, 154, 166] as Color,
  cup: [250, 246, 238] as Color,
  cupShade: [226, 216, 200] as Color,
  crema: [176, 116, 66] as Color,
  cremaDark: [140, 84, 44] as Color,
  milk: [255, 252, 244] as Color,
  white: [255, 255, 255] as Color,
  leaf: [96, 168, 104] as Color,
  red: [206, 84, 72] as Color,
};

// --- Cafe backdrop --------------------------------------------------------------
for (let y = 0; y < 720; y++) rect(0, y, W, 1, mix(C.wallTop, C.wallLow, y / 720));
// Hanging lamps with warm glow.
for (const x of [180, 512, 844]) {
  line(x, 0, x, 96, 6, C.ink);
  circle(x, 150, 86, C.lamp, 0.28);
  polygon([[x - 62, 168], [x + 62, 168], [x + 30, 96], [x - 30, 96]], C.ink);
  polygon([[x - 54, 162], [x + 54, 162], [x + 26, 104], [x - 26, 104]], C.apronDark);
  circle(x, 170, 20, C.lamp);
}
// Back shelf with cups and jars (shapes only, no labels).
rect(48, 300, 300, 16, C.shelf);
rect(676, 300, 300, 16, C.shelf);
for (const [x, col] of [[84, C.red], [150, C.apron], [216, C.lamp], [712, C.apron], [778, C.red], [844, C.steel]] as Array<[number, Color]>) {
  rect(x, 244, 48, 56, col);
  arc(x + 56, 272, 16, 18, -Math.PI / 2, Math.PI / 2, 9, col);
  rect(x + 7, 252, 10, 40, C.white, 0.35);
}
for (const x of [282, 914]) {
  rect(x, 232, 42, 68, C.steel);
  rect(x - 4, 218, 50, 16, C.shelf);
}
// Chalkboard-ish dark panel, deliberately blank.
rect(398, 210, 228, 150, C.ink);
rect(410, 222, 204, 126, [64, 78, 72] as Color);
for (const [x, y] of [[452, 262], [512, 262], [572, 262]] as Array<[number, number]>)
  circle(x, y, 15, C.cream, 0.8);
arc(512, 318, 52, 20, Math.PI * 0.1, Math.PI * 0.9, 7, C.cream, 0.8);

// --- Counter ----------------------------------------------------------------------
polygon([[0, 720], [W, 720], [W, 1024], [0, 1024]], C.counterFront);
rect(0, 700, W, 34, C.counterTop);
for (let i = 0; i < 5; i++) line(0, 712 + i * 6, W, 708 + i * 6, 3, C.counterDark, 0.45);
for (let x = 90; x < W; x += 170) rect(x, 760, 5, 264, C.counterDark, 0.55);
ellipse(430, 724, 250, 26, C.ink, 0.16);
ellipse(760, 726, 170, 22, C.ink, 0.16);

// --- The Shiba, behind the counter, leaning in -----------------------------------
// Curled tail over the back, the breed's signature.
arc(212, 560, 92, 92, Math.PI * 0.9, Math.PI * 2.35, 56, C.ink);
arc(212, 560, 92, 92, Math.PI * 0.9, Math.PI * 2.35, 42, C.shiba);
arc(212, 560, 66, 66, Math.PI * 1.1, Math.PI * 2.2, 30, C.cream);
// Body with apron.
outlinedEllipse(408, 640, 196, 190, C.shiba, C.ink, 8);
ellipse(408, 700, 150, 150, C.cream);
polygon([[300, 560], [516, 560], [556, 830], [260, 830]], C.ink);
polygon([[310, 572], [506, 572], [542, 820], [274, 820]], C.apron);
polygon([[310, 572], [506, 572], [516, 640], [300, 640]], C.apronDark);
rect(348, 700, 120, 84, C.apronDark);
rect(348, 700, 120, 10, C.cream, 0.7);
line(330, 572, 356, 486, 20, C.apronDark);
line(486, 572, 460, 486, 20, C.apronDark);
// Neck scarf knot.
circle(408, 540, 30, C.ink);
circle(408, 540, 23, C.red);
polygon([[392, 560], [424, 560], [408, 616]], C.red);

// Ears: upright triangles, rust outside, pink inside.
polygon([[262, 360], [300, 196], [398, 300]], C.ink);
polygon([[276, 344], [306, 226], [380, 302]], C.shiba);
polygon([[296, 322], [312, 256], [356, 304]], C.pink);
polygon([[554, 360], [516, 196], [418, 300]], C.ink);
polygon([[540, 344], [510, 226], [436, 302]], C.shiba);
polygon([[520, 322], [504, 256], [460, 304]], C.pink);
// Head: broad cheeks, cream muzzle blaze.
outlinedEllipse(408, 412, 176, 156, C.shiba, C.ink, 8);
ellipse(408, 478, 128, 92, C.cream);
ellipse(408, 360, 66, 58, C.cream, 0.85);
ellipse(282, 452, 52, 66, C.cream, 0.9);
ellipse(534, 452, 52, 66, C.cream, 0.9);
// Cream brow dots, the Shiba's permanent expression of mild concern.
ellipse(330, 356, 30, 17, C.cream);
ellipse(486, 356, 30, 17, C.cream);
// Focused eyes: half-lidded, pupils down toward the cup.
for (const cx of [330, 486]) {
  outlinedEllipse(cx, 408, 36, 30, C.white, C.ink, 5);
  circle(cx + 10, 420, 15, C.ink);
  circle(cx + 5, 413, 5, C.white);
  arc(cx, 392, 40, 22, Math.PI * 1.05, Math.PI * 1.95, 11, C.shibaDark);
  line(cx - 34, 378, cx + 30, 368, 9, C.ink);
}
// Nose and the tongue of concentration.
outlinedEllipse(408, 470, 34, 24, C.nose, C.ink, 4);
ellipse(396, 460, 11, 7, C.white, 0.55);
line(408, 494, 408, 516, 6, C.ink);
arc(376, 512, 32, 20, Math.PI * 0.05, Math.PI * 0.95, 7, C.ink);
arc(440, 512, 32, 20, Math.PI * 0.05, Math.PI * 0.95, 7, C.ink);
ellipse(446, 534, 19, 26, C.pink);
ellipse(446, 546, 11, 14, [232, 118, 124] as Color);
circle(292, 496, 26, C.pink, 0.5);
circle(524, 496, 26, C.pink, 0.5);

// --- Arms and pitcher, mid-pour ---------------------------------------------------
// Far arm braced on the counter.
line(280, 640, 392, 716, 64, C.ink);
line(280, 640, 392, 716, 50, C.shiba);
outlinedEllipse(408, 722, 46, 30, C.cream, C.ink, 6);
for (const x of [386, 410, 434]) line(x, 706, x, 732, 5, C.shibaDark);
// Near arm raised, holding the pitcher steady.
line(540, 610, 656, 540, 66, C.ink);
line(540, 610, 656, 540, 52, C.shiba);
// Steel pitcher, tilted, spout over the cup.
polygon([[636, 452], [782, 496], [748, 640], [624, 596]], C.ink);
polygon([[646, 464], [768, 504], [738, 626], [636, 588]], C.steel);
polygon([[646, 464], [768, 504], [760, 540], [644, 502]], C.white, 0.65);
polygon([[700, 580], [744, 596], [738, 626], [694, 612]], C.steelDark);
arc(646, 512, 44, 58, Math.PI * 0.45, Math.PI * 1.55, 22, C.ink);
arc(646, 512, 44, 58, Math.PI * 0.45, Math.PI * 1.55, 13, C.steelDark);
ellipse(700, 482, 66, 20, C.milk);
// Paw wrapped over the pitcher handle.
outlinedEllipse(648, 548, 48, 40, C.cream, C.ink, 6);
for (const [x, y] of [[622, 528], [648, 520], [672, 530]] as Array<[number, number]>)
  circle(x, y, 12, C.pink);
ellipse(648, 560, 19, 14, C.pink);

// --- The cup and the pour -----------------------------------------------------------
// Saucer.
ellipse(806, 724, 150, 30, C.ink);
ellipse(806, 718, 142, 27, C.cup);
ellipse(806, 716, 96, 18, C.cupShade);
// Ceramic cup body.
polygon([[696, 612], [916, 612], [888, 716], [724, 716]], C.ink);
polygon([[706, 620], [906, 620], [880, 708], [732, 708]], C.cup);
polygon([[706, 620], [760, 620], [748, 708], [732, 708]], C.white, 0.8);
polygon([[848, 620], [906, 620], [880, 708], [840, 708]], C.cupShade, 0.85);
arc(922, 664, 42, 40, -Math.PI * 0.55, Math.PI * 0.55, 26, C.ink);
arc(922, 664, 42, 40, -Math.PI * 0.55, Math.PI * 0.55, 16, C.cup);
// Coffee surface with rosetta latte art.
ellipse(806, 618, 104, 30, C.ink);
ellipse(806, 616, 96, 26, C.crema);
ellipse(806, 614, 78, 20, C.cremaDark, 0.55);
for (let i = 0; i < 5; i++) {
  const y = 602 + i * 7;
  const wdt = 44 - i * 7;
  arc(806, y, wdt, 9, Math.PI * 0.08, Math.PI * 0.92, 6, C.milk, 0.95);
}
line(806, 600, 806, 634, 6, C.milk);
circle(806, 598, 9, C.milk);
// The milk stream: thin, white, dead centre. This is the whole job.
line(764, 522, 800, 606, 11, C.milk);
line(764, 522, 800, 606, 5, C.white);
circle(802, 608, 10, C.milk, 0.9);
// Steam curls rising past the ears.
for (const x of [756, 852]) {
  arc(x, 556, 18, 30, Math.PI * 0.15, Math.PI * 1.15, 8, C.white, 0.7);
  arc(x + 6, 500, 14, 24, Math.PI * 1.1, Math.PI * 2.05, 7, C.white, 0.5);
}
// A second finished cup waiting, and coffee beans scattered with intent.
ellipse(120, 722, 84, 20, C.cupShade);
polygon([[62, 648], [178, 648], [162, 714], [78, 714]], C.red);
ellipse(120, 648, 58, 16, C.crema);
arc(120, 646, 30, 8, Math.PI * 0.1, Math.PI * 0.9, 6, C.milk);
for (const [x, y] of [[596, 742], [640, 758], [932, 752], [972, 736], [560, 766]] as Array<[number, number]>) {
  ellipse(x, y, 17, 12, C.cremaDark);
  arc(x, y, 12, 7, Math.PI * 1.1, Math.PI * 1.9, 4, C.ink, 0.7);
}
// Small plant on the counter for cafe softness.
polygon([[946, 700], [1006, 700], [994, 640], [958, 640]], C.red);
for (const [x, y, r] of [[952, 618, 24], [982, 596, 28], [1008, 624, 22]] as Array<[number, number, number]>)
  circle(x, y, r, C.leaf);

// Finishing touches: paw-print logo stitched on the apron pocket,
// whisker dots, steam over the finished cup, and a croissant waiting
// on a plate for whoever ordered the latte.
pawPrint(408, 738, 0.72, -0.12, C.cream, 0.92);
for (const [x, y] of [[362, 492], [384, 504], [432, 504], [454, 492]] as Array<[number, number]>)
  circle(x, y, 4, C.shibaDark, 0.8);
arc(104, 618, 14, 24, Math.PI * 0.15, Math.PI * 1.15, 7, C.white, 0.65);
arc(140, 606, 12, 20, Math.PI * 1.1, Math.PI * 2.05, 6, C.white, 0.5);
ellipse(238, 736, 78, 20, C.ink, 0.18);
ellipse(238, 730, 72, 18, C.cup);
ellipse(238, 728, 48, 12, C.cupShade);
arc(238, 724, 46, 24, Math.PI * 1.02, Math.PI * 1.98, 30, C.cremaDark);
arc(238, 724, 46, 24, Math.PI * 1.08, Math.PI * 1.92, 19, [216, 156, 88] as Color);
for (const x of [208, 238, 268]) line(x, 700, x - 6, 724, 6, C.cremaDark, 0.75);

// Warm vignette.
for (let i = 0; i < 22; i++) {
  const t = i / 22;
  rect(0, i * 4, W, 4, C.ink, 0.1 * (1 - t));
  rect(0, H - (i + 1) * 4, W, 4, C.ink, 0.14 * (1 - t));
}

// --- PNG encoding (zlib + CRC32, standard library only) -----------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 4);
    raw[row] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), row + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outputDir =
  process.env.OUTPUT_DIR || process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, "entry.png");
const png = encodePng();
if (png.length > 1048576) throw new Error(`entry.png is ${png.length} bytes, over 1 MiB`);
fs.writeFileSync(outputPath, png);
console.log(`Wrote ${outputPath} (${W}x${H}, ${png.length} bytes)`);
