/**
 * Generates every brand raster/vector asset from the traced logo mark.
 *
 *   node scripts/build-brand-assets.js "<source-logo.png>"
 *
 * Inputs : src/assets/logo-mark.path.json  (from scripts/trace-logo.js)
 *          the original PNG, for the full lock-up (mark + wordmark)
 * Outputs: public/ and src/app/ icons, favicon.ico, manifest icons, og image
 *
 * One-off generator — re-run only when the logo artwork changes.
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = process.argv[2];
const ROOT = path.join(__dirname, "..");
const PUB = path.join(ROOT, "public");
const APP = path.join(ROOT, "src", "app");
const mark = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "assets", "logo-mark.path.json"), "utf8"));

// Brand palette — same tokens as globals.css (Indigo 600 -> 700 -> 950).
const BRAND = { from: "#4f46e5", mid: "#4338ca", to: "#1e1b4b" };

/**
 * The mark centred inside the app's indigo squircle. `pad` is the share of the
 * badge left as breathing room around the mark — the mark is wide and short,
 * so it is fitted by WIDTH and centred vertically.
 */
function badgeSvg(size, { rounded = true, bg = true, pad = 0.19 } = {}) {
  const inner = size * (1 - pad * 2);
  const scale = inner / mark.width;
  const w = mark.width * scale, h = mark.height * scale;
  const tx = (size - w) / 2, ty = (size - h) / 2;
  const r = rounded ? size * 0.225 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${BRAND.from}"/>
      <stop offset="50%" stop-color="${BRAND.mid}"/>
      <stop offset="100%" stop-color="${BRAND.to}"/>
    </linearGradient>
  </defs>
  ${bg ? `<rect width="${size}" height="${size}" rx="${r}" fill="url(#bg)"/>` : ""}
  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(6)})">
    <path d="${mark.d}" fill="${bg ? "#ffffff" : BRAND.mid}" fill-rule="evenodd"/>
  </g>
</svg>`;
}

/** Bare mark, no badge — for light surfaces and print. */
function markSvg(width, color) {
  const h = Math.round((mark.height / mark.width) * width);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="${mark.viewBox}">
  <path d="${mark.d}" fill="${color}" fill-rule="evenodd"/>
</svg>`;
}

/** Minimal ICO container wrapping PNG frames (supported since Vista). */
function buildIco(pngs) {
  const count = pngs.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);      // reserved
  header.writeUInt16LE(1, 2);      // type: icon
  header.writeUInt16LE(count, 4);
  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  pngs.forEach(({ size, buf }, i) => {
    const o = i * 16;
    dir[o] = size >= 256 ? 0 : size;       // width  (0 means 256)
    dir[o + 1] = size >= 256 ? 0 : size;   // height
    dir[o + 2] = 0;                        // palette
    dir[o + 3] = 0;                        // reserved
    dir.writeUInt16LE(1, o + 4);           // colour planes
    dir.writeUInt16LE(32, o + 6);          // bits per pixel
    dir.writeUInt32LE(buf.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.buf)]);
}

async function main() {
  const png = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();

  // ---- square app icons (badged) ----------------------------------------
  const sizes = [16, 32, 48, 96, 192, 512];
  const made = {};
  for (const s of sizes) {
    // Below ~48px the squircle radius and padding need to be tighter or the
    // mark turns to mush in a browser tab.
    const buf = await png(badgeSvg(512, { pad: s <= 48 ? 0.13 : 0.19 }), s);
    made[s] = buf;
    fs.writeFileSync(path.join(PUB, `icon-${s}.png`), buf);
  }
  fs.writeFileSync(path.join(PUB, "icon.svg"), badgeSvg(512));
  fs.writeFileSync(path.join(PUB, "icon-transparent.svg"), markSvg(512, BRAND.mid));
  fs.writeFileSync(path.join(PUB, "logo-mark.svg"), markSvg(512, "#111111"));

  // apple touch icon — no transparency, slightly tighter padding
  const apple = await png(badgeSvg(512, { pad: 0.16 }), 180);
  fs.writeFileSync(path.join(PUB, "apple-icon.png"), apple);

  // favicon.ico (16/32/48)
  const ico = buildIco([16, 32, 48].map((s) => ({ size: s, buf: made[s] })));
  fs.writeFileSync(path.join(PUB, "favicon.ico"), ico);

  // ---- Next.js app-dir conventions --------------------------------------
  fs.writeFileSync(path.join(APP, "favicon.ico"), ico);
  fs.writeFileSync(path.join(APP, "icon.png"), made[512]);
  fs.writeFileSync(path.join(APP, "icon.svg"), badgeSvg(512));
  fs.writeFileSync(path.join(APP, "apple-icon.png"), apple);

  // ---- full lock-up (mark + wordmark), trimmed, for the login screen ----
  if (SRC && fs.existsSync(SRC)) {
    await sharp(SRC).flatten({ background: "#ffffff" }).trim({ threshold: 10 })
      .resize({ width: 900, withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toFile(path.join(PUB, "logo-full.png"));
    // white-on-transparent version for dark surfaces
    const { data, info } = await sharp(SRC).flatten({ background: "#ffffff" }).trim({ threshold: 10 })
      .resize({ width: 900, withoutEnlargement: true }).greyscale().raw().toBuffer({ resolveWithObject: true });
    const rgba = Buffer.alloc(info.width * info.height * 4);
    for (let i = 0; i < data.length; i++) {
      const ink = 255 - data[i];               // ink -> alpha
      rgba[i * 4] = 255; rgba[i * 4 + 1] = 255; rgba[i * 4 + 2] = 255; rgba[i * 4 + 3] = ink;
    }
    await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png().toFile(path.join(PUB, "logo-full-white.png"));
  }

  // ---- social preview ----------------------------------------------------
  const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${BRAND.from}"/><stop offset="100%" stop-color="${BRAND.to}"/>
    </linearGradient></defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <g transform="translate(380 150) scale(0.43)"><path d="${mark.d}" fill="#fff" fill-rule="evenodd"/></g>
    <text x="600" y="520" font-family="Helvetica,Arial,sans-serif" font-size="58" font-weight="bold"
          fill="#fff" text-anchor="middle">ARIHANT</text>
    <text x="600" y="572" font-family="Helvetica,Arial,sans-serif" font-size="26" letter-spacing="7"
          fill="#c7d2fe" text-anchor="middle">INVENTORY · BILLING · GST</text>
  </svg>`;
  await sharp(Buffer.from(og)).png().toFile(path.join(PUB, "og-image.png"));

  // ---- manifest ----------------------------------------------------------
  const manifestPath = path.join(PUB, "manifest.json");
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch (_) { /* fresh */ }
  manifest.icons = [
    ...sizes.map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ];
  manifest.theme_color = BRAND.mid;
  manifest.background_color = manifest.background_color || "#ffffff";
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const list = fs.readdirSync(PUB).filter((f) => /icon|favicon|logo|og-/.test(f));
  console.log("public/:", list.join(", "));
  console.log("src/app/: favicon.ico, icon.png, icon.svg, apple-icon.png");
}

main().catch((e) => { console.error(e); process.exit(1); });
