const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Ensure directories exist
const publicDir = path.join(__dirname, '..', 'public');
const appDir = path.join(__dirname, '..', 'src', 'app');
const artifactDir = 'C:\\Users\\Shreeji\\.gemini\\antigravity-ide\\brain\\48ddfb53-37c5-4c84-97a1-9f2e1aac5d86';

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

/**
 * Modern, high-end vector logo for Arihant Enterprise ERP.
 * Combines:
 * - Premium Indigo gradient background (#6366f1 to #312e81) with rounded squircle
 * - Subtle inner specular rim lighting
 * - Bold geometric "AE" monogram designed for extreme clarity even at 16x16
 * - Glowing Teal accent (#14b8a6 / #2dd4bf) representing accounting ledger balance & growth
 */
function createLogoSvg({ transparent = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <!-- Background Brand Gradient (Indigo 600 -> 700 -> 950) -->
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#4f46e5"/>
      <stop offset="50%" stop-color="#4338ca"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>

    <!-- Teal Accent Gradient -->
    <linearGradient id="tealGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2dd4bf"/>
      <stop offset="100%" stop-color="#0d9488"/>
    </linearGradient>

    <!-- Top Ambient Glass Highlight -->
    <linearGradient id="topGlow" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>

    <!-- Letter Drop Shadow -->
    <filter id="letterShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.35"/>
    </filter>
  </defs>

  ${transparent ? '' : `
  <!-- Squircle Base with smooth corners (standard iOS / macOS squircle) -->
  <rect x="16" y="16" width="480" height="480" rx="116" fill="url(#bgGrad)"/>

  <!-- Top Glass Highlight Rim -->
  <rect x="16" y="16" width="480" height="240" rx="116" fill="url(#topGlow)"/>

  <!-- Subtle Specular Bevel Border -->
  <rect x="18" y="18" width="476" height="476" rx="114" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="3"/>
  `}

  <!-- Arihant Enterprise "AE" Monogram -->
  <g filter="url(#letterShadow)">
    <!-- Letter 'A' -->
    <path d="M 172 120 C 182 120 191 127 195 137 L 273 358 C 277 370 269 382 256 382 C 246 382 237 375 233 365 L 210 274 L 134 274 L 111 365 C 107 375 98 382 88 382 C 75 382 67 370 71 358 L 149 137 C 153 127 162 120 172 120 Z M 147 236 L 197 236 L 172 162 Z" fill="#ffffff"/>

    <!-- Letter 'E' Spine & Arms -->
    <!-- Spine -->
    <path d="M 284 134 C 284 126 290 120 298 120 L 314 120 C 322 120 328 126 328 134 L 328 368 C 328 376 322 382 314 382 L 298 382 C 290 382 284 376 284 368 Z" fill="#ffffff"/>
    
    <!-- Top Arm -->
    <path d="M 314 120 L 420 120 C 429 120 436 127 436 136 C 436 145 429 152 420 152 L 314 152 Z" fill="#ffffff"/>

    <!-- Middle Arm (Accent Teal Bar - ERP inventory & financial precision) -->
    <path d="M 314 236 L 400 236 C 410 236 418 244 418 254 C 418 264 410 272 400 272 L 314 272 Z" fill="url(#tealGrad)"/>

    <!-- Bottom Arm -->
    <path d="M 314 350 L 420 350 C 429 350 436 357 436 366 C 436 375 429 382 420 382 L 314 382 Z" fill="#ffffff"/>
  </g>
</svg>`;
}

async function run() {
  console.log('Generating Arihant Enterprise Favicons & Icons...');

  const svgContent = createLogoSvg({ transparent: false });
  const svgTransparent = createLogoSvg({ transparent: true });

  // Save SVGs
  fs.writeFileSync(path.join(appDir, 'icon.svg'), svgContent);
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent);
  fs.writeFileSync(path.join(publicDir, 'icon-transparent.svg'), svgTransparent);

  // Generate PNG sizes with sharp
  const sizes = [
    { name: 'icon-16.png', size: 16 },
    { name: 'icon-32.png', size: 32 },
    { name: 'icon-48.png', size: 48 },
    { name: 'icon-96.png', size: 96 },
    { name: 'apple-icon.png', size: 180 },
    { name: 'icon-192.png', size: 192 },
    { name: 'icon-512.png', size: 512 }
  ];

  const pngBuffers = {};

  for (const s of sizes) {
    const buf = await sharp(Buffer.from(svgContent))
      .resize(s.size, s.size, { fit: 'contain' })
      .png()
      .toBuffer();
    
    pngBuffers[s.size] = buf;
    
    // Save to public
    fs.writeFileSync(path.join(publicDir, s.name), buf);

    // Save standard Next.js app conventions
    if (s.name === 'apple-icon.png') {
      fs.writeFileSync(path.join(appDir, 'apple-icon.png'), buf);
    }
    if (s.name === 'icon-192.png') {
      fs.writeFileSync(path.join(appDir, 'icon.png'), buf);
    }

    console.log(`Generated ${s.name} (${s.size}x${s.size})`);
  }

  // Create multi-image ICO file (16x16, 32x32, 48x48)
  const icoSizes = [16, 32, 48];
  const icoBuffer = createIcoFromPngs(icoSizes.map(sz => ({ size: sz, buffer: pngBuffers[sz] })));
  
  fs.writeFileSync(path.join(appDir, 'favicon.ico'), icoBuffer);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
  console.log('Generated multi-resolution favicon.ico (16, 32, 48px)');

  // Copy sample to artifact directory for preview if exists
  if (fs.existsSync(artifactDir)) {
    fs.writeFileSync(path.join(artifactDir, 'icon_preview.png'), pngBuffers[512]);
    fs.writeFileSync(path.join(artifactDir, 'apple_icon_preview.png'), pngBuffers[180]);
    fs.writeFileSync(path.join(artifactDir, 'favicon_32_preview.png'), pngBuffers[32]);
    console.log('Saved preview images to artifact directory');
  }

  console.log('All icons generated successfully!');
}

/**
 * Creates standard Windows ICO file header & directory entries for embedded PNGs
 */
function createIcoFromPngs(images) {
  const count = images.length;
  const headerSize = 6;
  const directorySize = 16 * count;
  let offset = headerSize + directorySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);      // reserved
  header.writeUInt16LE(1, 2);      // 1 = ICO format
  header.writeUInt16LE(count, 4);  // number of images

  const directories = [];
  const imageBuffers = [];

  for (const img of images) {
    const dir = Buffer.alloc(16);
    const size = img.size >= 256 ? 0 : img.size;
    dir.writeUInt8(size, 0);            // width
    dir.writeUInt8(size, 1);            // height
    dir.writeUInt8(0, 2);               // color palette
    dir.writeUInt8(0, 3);               // reserved
    dir.writeUInt16LE(1, 4);            // color planes
    dir.writeUInt16LE(32, 6);           // bits per pixel
    dir.writeUInt32LE(img.buffer.length, 8); // image byte size
    dir.writeUInt32LE(offset, 12);      // offset
    directories.push(dir);
    imageBuffers.push(img.buffer);
    offset += img.buffer.length;
  }

  return Buffer.concat([header, ...directories, ...imageBuffers]);
}

run().catch(err => {
  console.error('Generation failed:', err);
  process.exit(1);
});
