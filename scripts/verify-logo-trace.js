/**
 * Verifies the traced logo path actually reproduces the source artwork.
 *
 * Renders the generated SVG path and compares it pixel-by-pixel with the mark
 * extracted from the original PNG, reporting IoU (intersection over union).
 * Tracing is easy to get subtly wrong — a wrong winding rule or an
 * over-aggressive simplification still "looks like an A" in isolation but is
 * visibly off next to the real thing. This makes that measurable.
 *
 *   node scripts/verify-logo-trace.js "<source.png>"
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: node scripts/verify-logo-trace.js <logo.png>"); process.exit(1); }

const SIZE = 512;

async function main() {
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "src", "assets", "logo-mark.path.json"), "utf8"));

  // --- render the traced path ---
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${meta.viewBox}" width="${SIZE}" height="${Math.round(SIZE * meta.height / meta.width)}">
    <rect width="100%" height="100%" fill="#fff"/>
    <path d="${meta.d}" fill="#000" fill-rule="evenodd"/>
  </svg>`;
  const traced = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true });

  // --- extract the same region from the source ---
  const { data, info } = await sharp(SRC).flatten({ background: "#ffffff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const rowHas = (y) => { for (let x = 0; x < W; x++) if (data[y * W + x] < 128) return true; return false; };
  let y0 = 0; while (y0 < H && !rowHas(y0)) y0++;
  let y1 = y0; while (y1 + 1 < H && rowHas(y1 + 1)) y1++;
  let xmin = W, xmax = 0;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++)
    if (data[y * W + x] < 128) { if (x < xmin) xmin = x; if (x > xmax) xmax = x; }

  const orig = await sharp(SRC).flatten({ background: "#ffffff" })
    .extract({ left: xmin, top: y0, width: xmax - xmin + 1, height: y1 - y0 + 1 })
    .resize(traced.info.width, traced.info.height, { kernel: "lanczos3" })
    .greyscale().raw().toBuffer();

  let inter = 0, union = 0, onlyT = 0, onlyO = 0;
  for (let i = 0; i < orig.length; i++) {
    const a = traced.data[i] < 128, b = orig[i] < 128;
    if (a && b) inter++;
    if (a || b) union++;
    if (a && !b) onlyT++;
    if (!a && b) onlyO++;
  }
  const iou = (100 * inter / union);
  console.log(`rendered ${traced.info.width}x${traced.info.height}`);
  console.log(`  IoU            : ${iou.toFixed(2)}%`);
  console.log(`  traced-only px : ${onlyT}  (ink the trace invented)`);
  console.log(`  source-only px : ${onlyO}  (ink the trace lost)`);
  console.log(iou >= 97 ? "\n  PASS — trace matches the artwork" : "\n  FAIL — trace is off, lower EPS / raise TRACE_W");
  process.exit(iou >= 97 ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
