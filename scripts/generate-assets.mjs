// Generates Kartel's original brand + product artwork (MIT, same as the repo).
// Usage: node scripts/generate-assets.mjs   (needs the `sharp` devDependency)
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { brand, markSvg, wordmarkPaths } from './brand.mjs';

const C = brand.colors;
const PUBLIC = path.resolve('frontend/public');
const IMG = path.join(PUBLIC, 'images', 'products');
const W = 800;
const H = 600;

// ---------- helpers ----------------------------------------------------------
const frame = (inner, { glow = C.accent } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="45%" r="60%">
      <stop offset="0" stop-color="${glow}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="${C.bg}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M32 0H0V32" fill="none" stroke="#ffffff" stroke-opacity="0.04"/>
    </pattern>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000" flood-opacity="0.55"/>
    </filter>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${C.bg}"/>
  <rect width="${W}" height="${H}" fill="url(#grid)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  ${inner}
</svg>`;

const keycap = (
  x,
  y,
  w,
  h,
  fill,
  { legend, legendColor = '#ffffff', r = 6 } = {}
) => `
  <g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>
    <rect x="${x + w * 0.12}" y="${y + h * 0.08}" width="${w * 0.76}" height="${h * 0.7}" rx="${r * 0.8}" fill="#fff" fill-opacity="0.08"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="#000" stroke-opacity="0.35"/>
    ${legend ? `<circle cx="${x + w * 0.3}" cy="${y + h * 0.32}" r="${Math.min(w, h) * 0.07}" fill="${legendColor}" fill-opacity="0.85"/>` : ''}
  </g>`;

/**
 * Draws a keyboard from row definitions. Each row is an array of
 * [widthInUnits, role] where role is 'a' (alpha), 'm' (mod), 'x' (accent),
 * 'g' (gap).
 */
function keyboard({
  rows,
  x,
  y,
  unit = 38,
  gap = 4,
  caseColor,
  alpha,
  mod,
  accent,
  pad = 18,
  radius = 18,
  plate = '#0d0d12',
}) {
  const widthU = Math.max(...rows.map((r) => r.reduce((a, [w]) => a + w, 0)));
  const kw = widthU * unit;
  const kh = rows.length * unit;
  const cw = kw + pad * 2;
  const ch = kh + pad * 2;
  let out = `<g filter="url(#shadow)">
    <rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="${radius}" fill="${caseColor}"/>
    <rect x="${x}" y="${y}" width="${cw}" height="${ch * 0.5}" rx="${radius}" fill="url(#sheen)"/>
    <rect x="${x + pad - 4}" y="${y + pad - 4}" width="${kw + 8}" height="${kh + 8}" rx="8" fill="${plate}"/>`;
  rows.forEach((row, ri) => {
    let cx = x + pad;
    for (const [w, role] of row) {
      if (role !== 'g') {
        const fill = role === 'x' ? accent : role === 'm' ? mod : alpha;
        out += keycap(
          cx + gap / 2,
          y + pad + ri * unit + gap / 2,
          w * unit - gap,
          unit - gap,
          fill,
          {
            legend: role !== 'g',
            legendColor: role === 'x' ? '#fff' : C.muted,
          }
        );
      }
      cx += w * unit;
    }
  });
  return { svg: `${out}</g>`, width: cw, height: ch };
}

const centered = (kb, yOffset = 0) => {
  const dx = (W - kb.width) / 2;
  const dy = (H - kb.height) / 2 + yOffset;
  return `<g transform="translate(${dx} ${dy})">${kb.svg}</g>`;
};

const ones = (n, role = 'a') => Array.from({ length: n }, () => [1, role]);

const layout65 = [
  [[1, 'x'], ...ones(12), [2, 'm'], [1, 'm']],
  [[1.5, 'm'], ...ones(12), [1.5, 'm'], [1, 'm']],
  [[1.75, 'm'], ...ones(11), [2.25, 'x'], [1, 'm']],
  [[2.25, 'm'], ...ones(10), [1.75, 'm'], [1, 'm'], [1, 'm']],
  [
    [1.25, 'm'],
    [1.25, 'm'],
    [1.25, 'm'],
    [6.25, 'a'],
    [1, 'm'],
    [1, 'm'],
    [1, 'm'],
    [1, 'm'],
    [1, 'm'],
  ],
];
const layout75 = [
  [
    [1, 'x'],
    [0.25, 'g'],
    ...ones(4, 'm'),
    [0.25, 'g'],
    ...ones(4),
    [0.25, 'g'],
    ...ones(4, 'm'),
    [0.25, 'g'],
    [1, 'm'],
  ],
  [[1, 'a'], ...layout65[0].slice(1)],
  ...layout65.slice(1),
];
const layoutTkl = [
  [
    [1, 'x'],
    [1, 'g'],
    ...ones(4, 'm'),
    [0.5, 'g'],
    ...ones(4),
    [0.5, 'g'],
    ...ones(4, 'm'),
    [0.5, 'g'],
    ...ones(3, 'm'),
  ],
  [...ones(13), [2, 'm'], [0.5, 'g'], ...ones(3, 'm')],
  [[1.5, 'm'], ...ones(12), [1.5, 'm'], [0.5, 'g'], ...ones(3, 'm')],
  [[1.75, 'm'], ...ones(11), [2.25, 'x']],
  [[2.25, 'm'], ...ones(10), [2.75, 'm'], [1.5, 'g'], [1, 'm']],
  [
    [1.25, 'm'],
    [1.25, 'm'],
    [1.25, 'm'],
    [6.25, 'a'],
    [1.25, 'm'],
    [1.25, 'm'],
    [1.25, 'm'],
    [1.25, 'm'],
    [0.5, 'g'],
    ...ones(3, 'm'),
  ],
];

// ---------- products ---------------------------------------------------------
const products = {
  'k65-aluminum': () =>
    frame(
      centered(
        keyboard({
          rows: layout65,
          x: 0,
          y: 0,
          caseColor: '#2B2B36',
          alpha: '#E9E7F2',
          mod: '#4A4A5C',
          accent: C.accent,
        })
      )
    ),

  'nimbus-tkl': () =>
    frame(
      centered(
        keyboard({
          rows: layoutTkl,
          x: 0,
          y: 0,
          unit: 34,
          caseColor: '#E8E6EF',
          alpha: '#F7F6FB',
          mod: '#C9C6D6',
          accent: C.mint,
          plate: '#bdbacb',
        })
      ),
      { glow: C.mint }
    ),

  'atlas-75-wireless': () =>
    frame(
      centered(
        keyboard({
          rows: layout75,
          x: 0,
          y: 0,
          unit: 36,
          caseColor: '#1B1B24',
          alpha: '#2F2F3E',
          mod: '#24242F',
          accent: C.amber,
        })
      ) + `<circle cx="664" cy="132" r="5" fill="${C.mint}"/>`,
      { glow: C.amber }
    ),

  'macro-pad': () => {
    const kb = keyboard({
      rows: [
        ones(3, 'a'),
        [
          [1, 'a'],
          [1, 'x'],
          [1, 'a'],
        ],
        ones(3, 'a'),
      ],
      x: 0,
      y: 0,
      unit: 74,
      gap: 8,
      caseColor: '#2B2B36',
      alpha: '#3A3A4C',
      mod: '#3A3A4C',
      accent: C.accent,
      pad: 24,
    });
    const knob = `<g filter="url(#shadow)"><circle cx="0" cy="0" r="58" fill="#2B2B36"/><circle r="44" fill="#4A4A5C"/><circle r="44" fill="url(#sheen)"/><rect x="-3" y="-40" width="6" height="18" rx="3" fill="${C.accentSoft}"/></g>`;
    return frame(
      `<g transform="translate(${W / 2 - kb.width / 2 - 70} ${H / 2 - kb.height / 2})">${kb.svg}</g><g transform="translate(${W / 2 + kb.width / 2 + 10} ${H / 2 - 60})">${knob}</g>`
    );
  },

  'ink-linear-switches': () =>
    frame(switches(C.rose, 'linear'), { glow: C.rose }),
  'clack-tactile-switches': () =>
    frame(switches(C.amber, 'tactile'), { glow: C.amber }),

  'midnight-pbt-keycaps': () => {
    let out = `<g filter="url(#shadow)"><rect x="120" y="110" width="560" height="380" rx="22" fill="#121219" stroke="${C.border}"/>`;
    const palette = [
      '#1F2240',
      '#1F2240',
      '#1F2240',
      '#2A2E5C',
      C.accent,
      '#1F2240',
    ];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 8; c++) {
        const fill =
          r === 2 && c === 5
            ? C.mint
            : palette[(r * 3 + c * 5) % palette.length];
        out += keycap(150 + c * 64, 140 + r * 66, 54, 54, fill, {
          legend: true,
          legendColor: '#C8CCFF',
        });
      }
    }
    return frame(`${out}</g>`);
  },

  'signal-artisan-esc': () =>
    frame(`<g filter="url(#shadow)" transform="translate(400 300)">
      <path d="M-150 -120 Q-150 -150 -120 -150 H120 Q150 -150 150 -120 L170 130 Q172 160 140 160 H-140 Q-172 160 -170 130 Z" fill="#1F1B33"/>
      <rect x="-118" y="-125" width="236" height="215" rx="34" fill="${C.accent}"/>
      <rect x="-118" y="-125" width="236" height="110" rx="34" fill="url(#sheen)"/>
      <path d="M-70 10 L-35 10 L-15 -40 L15 60 L35 10 L70 10" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`),

  'aviator-coiled-cable': () => {
    let coil = '';
    for (let i = 0; i < 14; i++) {
      const x = 230 + i * 24;
      coil += `<ellipse cx="${x}" cy="300" rx="16" ry="46" fill="none" stroke="${C.accent}" stroke-width="10"/>`;
    }
    return frame(`<g filter="url(#shadow)">
      <path d="M90 300 C140 300 160 300 214 300" stroke="${C.accent}" stroke-width="10" fill="none"/>
      <path d="M560 300 C620 300 640 300 700 300" stroke="${C.accent}" stroke-width="10" fill="none"/>
      ${coil}
      <rect x="40" y="284" width="64" height="32" rx="10" fill="#C9C6D6"/>
      <rect x="380" y="270" width="64" height="60" rx="14" fill="#2B2B36" stroke="#C9C6D6" stroke-width="4"/>
      <rect x="690" y="280" width="78" height="40" rx="14" fill="#C9C6D6"/><rect x="752" y="290" width="22" height="20" rx="4" fill="#7A788A"/>
    </g>`);
  },

  'terminal-deskmat': () =>
    frame(
      `<g filter="url(#shadow)">
      <rect x="60" y="150" width="680" height="300" rx="26" fill="#101018" stroke="${C.border}" stroke-width="3"/>
      <rect x="60" y="150" width="680" height="300" rx="26" fill="url(#grid)"/>
      <text x="110" y="250" font-family="monospace" font-size="34" fill="${C.mint}">~/kartel $</text>
      <rect x="320" y="222" width="20" height="36" fill="${C.mint}"/>
      <text x="110" y="310" font-family="monospace" font-size="22" fill="${C.muted}">git commit -m "ship it"</text>
      <path d="M60 420 H740" stroke="${C.accent}" stroke-width="6"/>
    </g>`,
      { glow: C.mint }
    ),

  'walnut-wrist-rest': () => {
    let grain = '';
    for (let i = 0; i < 9; i++)
      grain += `<path d="M150 ${268 + i * 9} C300 ${255 + i * 11} 480 ${285 + i * 7} 650 ${266 + i * 9}" stroke="#3B2414" stroke-opacity="0.45" stroke-width="2" fill="none"/>`;
    return frame(
      `<g filter="url(#shadow)"><rect x="130" y="250" width="540" height="100" rx="40" fill="#7A4A2A"/>${grain}<rect x="130" y="250" width="540" height="48" rx="40" fill="url(#sheen)"/></g>`,
      { glow: C.amber }
    );
  },

  'lumen-monitor-light': () =>
    frame(
      `<defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.amber}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.amber}" stop-opacity="0"/></linearGradient></defs>
      
      <g filter="url(#shadow)"><rect x="150" y="170" width="500" height="300" rx="14" fill="#16161F" stroke="${C.border}" stroke-width="4" transform="translate(0 30)"/>
      <rect x="220" y="168" width="360" height="30" rx="15" fill="#2B2B36"/><rect x="240" y="190" width="320" height="6" rx="3" fill="${C.amber}"/>
      <path d="M240 200 L170 500 H630 L560 200 Z" fill="url(#beam)"/><rect x="380" y="500" width="40" height="40" fill="#2B2B36"/><rect x="320" y="536" width="160" height="14" rx="7" fill="#2B2B36"/></g>`,
      { glow: C.amber }
    ),
};

function switches(stem, kind) {
  const one = (
    x,
    s
  ) => `<g transform="translate(${x} 300) scale(${s})" filter="url(#shadow)">
    <rect x="-60" y="10" width="120" height="70" rx="10" fill="#2B2B36"/>
    <rect x="-48" y="80" width="10" height="26" fill="#C9A227"/><rect x="30" y="80" width="10" height="26" fill="#C9A227"/>
    <path d="M-58 10 L-46 -50 H46 L58 10 Z" fill="#ffffff" fill-opacity="0.18" stroke="#fff" stroke-opacity="0.35"/>
    <rect x="-18" y="-96" width="36" height="52" rx="4" fill="${stem}"/>
    <rect x="-6" y="-120" width="12" height="36" rx="3" fill="${stem}"/><rect x="-20" y="-108" width="40" height="12" rx="3" fill="${stem}"/>
    ${kind === 'tactile' ? `<path d="M-30 -40 l10 -10 l10 10" stroke="${stem}" stroke-width="5" fill="none"/>` : ''}
  </g>`;
  return one(250, 0.9) + one(550, 0.9) + one(400, 1.15);
}

// ---------- brand assets -----------------------------------------------------
function logoSvg({ color = C.text } = {}) {
  const { d, width } = wordmarkPaths(80);
  const total = 80 + width + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 56" width="${total}" height="56" role="img" aria-label="Kartel">
  <g transform="translate(0 0) scale(0.875)">${markSvg(64).replace(/<\/?svg[^>]*>/g, '')}</g>
  <path d="${d}" stroke="${color}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;
}

function ogSvg() {
  const { d } = wordmarkPaths(0);
  const scale = 2.4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs><radialGradient id="g" cx="78%" cy="30%" r="70%"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.45"/><stop offset="1" stop-color="${C.bg}" stop-opacity="0"/></radialGradient>
  <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#fff" stroke-opacity="0.05"/></pattern></defs>
  <rect width="1200" height="630" fill="${C.bg}"/><rect width="1200" height="630" fill="url(#grid)"/><rect width="1200" height="630" fill="url(#g)"/>
  <g transform="translate(96 150) scale(2.2)">${markSvg(64).replace(/<\/?svg[^>]*>/g, '')}</g>
  <path transform="translate(270 150) scale(${scale})" d="${d}" stroke="${C.text}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <text x="100" y="400" font-family="DejaVu Sans, Arial, sans-serif" font-size="46" fill="${C.text}">${brand.tagline}</text>
  <text x="100" y="470" font-family="DejaVu Sans Mono, monospace" font-size="28" fill="${C.muted}">keyboards · switches · keycaps · desk gear</text>
    <rect x="100" y="520" width="160" height="8" rx="4" fill="${C.accent}"/>
</svg>`;
}

async function main() {
  await fs.mkdir(IMG, { recursive: true });
  for (const [name, draw] of Object.entries(products)) {
    await fs.writeFile(path.join(IMG, `${name}.svg`), draw().trim() + '\n');
  }
  await fs.writeFile(
    path.join(PUBLIC, 'images', 'sample.svg'),
    frame(
      `<g filter="url(#shadow)">${keycap(300, 200, 200, 200, C.surface2, { r: 30 })}</g><text x="400" y="460" text-anchor="middle" font-family="monospace" font-size="28" fill="${C.muted}">no image yet</text>`
    )
  );

  const logo = logoSvg();
  await fs.writeFile(path.resolve('frontend/src/assets/logo.svg'), logo);
  await fs.writeFile(path.resolve('docs/logo.svg'), logo);
  await fs.writeFile(path.join(PUBLIC, 'favicon.svg'), markSvg(64));
  const mark = Buffer.from(markSvg(512));
  await sharp(mark)
    .resize(180, 180)
    .png()
    .toFile(path.join(PUBLIC, 'apple-touch-icon.png'));
  await sharp(mark)
    .resize(192, 192)
    .png()
    .toFile(path.join(PUBLIC, 'icon-192.png'));
  await sharp(mark)
    .resize(512, 512)
    .png()
    .toFile(path.join(PUBLIC, 'icon-512.png'));
  await sharp(mark)
    .resize(32, 32)
    .png()
    .toFile(path.join(PUBLIC, 'favicon-32.png'));
  await sharp(Buffer.from(ogSvg()))
    .png()
    .toFile(path.join(PUBLIC, 'og-image.png'));
  console.log(
    `Generated ${Object.keys(products).length} product images + brand assets`
  );
}

main();
