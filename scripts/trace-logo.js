/**
 * Traces the Arihant Agency logo mark (the "A" + swoosh) out of the supplied
 * PNG into a clean, scalable SVG path.
 *
 * Why trace instead of just shipping the PNG: the mark is used at 16px
 * (favicon) up to 512px (PWA icon) and needs to be recolourable so it can sit
 * on the app's indigo brand surfaces as well as on white. A raster does
 * neither well. The wordmark BELOW the mark is deliberately not traced — it
 * stays a raster asset, since letterforms trace poorly and it is only ever
 * shown large.
 *
 *   node scripts/trace-logo.js "<source.png>"
 *
 * One-off generator: re-run only if the logo artwork itself changes.
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = process.argv[2];
if (!SRC) {
  console.error("usage: node scripts/trace-logo.js <logo.png>");
  process.exit(1);
}

const TRACE_W = 1200;   // trace resolution; higher = smoother swoosh
const VB = 1024;        // emitted viewBox width

async function main() {
  // ---- 1. isolate the mark (topmost ink band) ----------------------------
  const { data, info } = await sharp(SRC)
    .flatten({ background: "#ffffff" }).greyscale().raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  const rowHas = (y) => { for (let x = 0; x < W; x++) if (data[y * W + x] < 128) return true; return false; };
  let y0 = 0; while (y0 < H && !rowHas(y0)) y0++;
  let y1 = y0; while (y1 + 1 < H && rowHas(y1 + 1)) y1++;
  let xmin = W, xmax = 0;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++)
    if (data[y * W + x] < 128) { if (x < xmin) xmin = x; if (x > xmax) xmax = x; }
  const mw = xmax - xmin + 1, mh = y1 - y0 + 1;
  console.log(`mark band: x ${xmin}..${xmax}  y ${y0}..${y1}  (${mw}x${mh})`);

  const tw = TRACE_W, th = Math.round((mh / mw) * TRACE_W);
  const { data: m } = await sharp(SRC)
    .flatten({ background: "#ffffff" })
    .extract({ left: xmin, top: y0, width: mw, height: mh })
    .resize(tw, th, { kernel: "lanczos3" }).greyscale().raw()
    .toBuffer({ resolveWithObject: true });

  // padded binary grid; 1 = ink
  const PW = tw + 2, PH = th + 2;
  const ink = new Uint8Array(PW * PH);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++)
    if (m[y * tw + x] < 128) ink[(y + 1) * PW + (x + 1)] = 1;

  // ---- 2. connected components ------------------------------------------
  function label(grid, want) {
    const lab = new Int32Array(PW * PH).fill(0);
    let n = 0;
    const stack = [];
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] !== want || lab[i] !== 0) continue;
      n++;
      stack.push(i);
      lab[i] = n;
      while (stack.length) {
        const p = stack.pop();
        const px = p % PW, py = (p - px) / PW;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= PW || ny >= PH) continue;
          const q = ny * PW + nx;
          if (grid[q] === want && lab[q] === 0) { lab[q] = n; stack.push(q); }
        }
      }
    }
    return { lab, n };
  }

  const inkCC = label(ink, 1);
  const bgCC = label(ink, 0);
  // background components that never touch the padded border are HOLES
  const touches = new Set();
  for (let x = 0; x < PW; x++) { touches.add(bgCC.lab[x]); touches.add(bgCC.lab[(PH - 1) * PW + x]); }
  for (let y = 0; y < PH; y++) { touches.add(bgCC.lab[y * PW]); touches.add(bgCC.lab[y * PW + PW - 1]); }
  const holes = [];
  for (let i = 1; i <= bgCC.n; i++) if (!touches.has(i)) holes.push(i);
  console.log(`ink components: ${inkCC.n}   holes: ${holes.length}`);

  // ---- 3. Moore-neighbour boundary trace --------------------------------
  // Walks the outside of a labelled region, emitting pixel-corner coordinates.
  const N8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function trace(lab, id) {
    let sx = -1, sy = -1;
    for (let y = 0; y < PH && sx < 0; y++) for (let x = 0; x < PW; x++)
      if (lab[y * PW + x] === id) { sx = x; sy = y; break; }
    if (sx < 0) return null;
    const isIn = (x, y) => x >= 0 && y >= 0 && x < PW && y < PH && lab[y * PW + x] === id;

    // The seed backtrack direction matters: pick the wrong one and the walk
    // steps straight back into the region and terminates after 3 points (this
    // really happened — two of the three components traced as 3-point stubs).
    // Rather than reason about which neighbour is background for each start
    // pixel, try all eight and keep the longest closed walk.
    const walk = (seedDir) => {
      const pts = [];
      let cx = sx, cy = sy, dir = seedDir, guard = 0;
      do {
        pts.push([cx, cy]);
        let found = false;
        for (let k = 0; k < 8; k++) {
          const d = (dir + 5 + k) % 8;      // start just past the backtrack
          const nx = cx + N8[d][0], ny = cy + N8[d][1];
          if (isIn(nx, ny)) { cx = nx; cy = ny; dir = d; found = true; break; }
        }
        if (!found) break;
        if (++guard > PW * PH * 8) break;
      } while (!(cx === sx && cy === sy));
      return pts;
    };

    let best = [];
    for (let seed = 0; seed < 8; seed++) {
      const w = walk(seed);
      if (w.length > best.length) best = w;
    }
    return best;
  }

  // ---- 4. simplify -------------------------------------------------------
  function perp(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const dd = Math.hypot(dx, dy);
    if (dd === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / dd;
  }
  function dp(pts, eps) {
    if (pts.length < 3) return pts;
    let max = 0, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perp(pts[i], pts[0], pts[pts.length - 1]);
      if (d > max) { max = d; idx = i; }
    }
    if (max <= eps) return [pts[0], pts[pts.length - 1]];
    return [...dp(pts.slice(0, idx + 1), eps).slice(0, -1), ...dp(pts.slice(idx), eps)];
  }

  const EPS = TRACE_W * 0.0006;   // tuned: 99.1% IoU at ~4KB; tighter buys 0.03% for 8x the path
  const rings = [];
  for (let i = 1; i <= inkCC.n; i++) {
    const t = trace(inkCC.lab, i);
    if (t && t.length > 20) rings.push(dp(t, EPS));
  }
  for (const h of holes) {
    const t = trace(bgCC.lab, h);
    if (t && t.length > 20) rings.push(dp(t, EPS));
  }

  const k = VB / tw;
  const scaled = rings.map((r) => r.map(([x, y]) => [(x - 1) * k, (y - 1) * k]));
  const area = (c) => { let a = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) a += c[j][0] * c[i][1] - c[i][0] * c[j][1]; return Math.abs(a / 2); };
  scaled.sort((a, b) => area(b) - area(a));
  scaled.forEach((c, i) => console.log(`  ring ${i}: ${c.length} pts, area ${area(c).toFixed(0)}`));

  const num = (n) => (Math.round(n * 10) / 10).toString();
  const d = scaled.map((c) => "M" + c.map(([x, y]) => `${num(x)} ${num(y)}`).join("L") + "Z").join("");

  const vbH = Math.round((th / tw) * VB);
  const outDir = path.join(__dirname, "..", "src", "assets");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "logo-mark.path.json"),
    JSON.stringify({ viewBox: `0 0 ${VB} ${vbH}`, width: VB, height: vbH, d }, null, 2));
  console.log(`\nviewBox 0 0 ${VB} ${vbH}  |  path ${d.length} chars  |  rings ${scaled.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
