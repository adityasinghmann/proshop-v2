// Kartel brand tokens shared by the asset generator.
export const brand = {
  name: 'Kartel',
  tagline: 'Tactile gear for people who type for a living.',
  colors: {
    bg: '#0B0B10',
    surface: '#14141C',
    surface2: '#1C1C27',
    border: '#2A2A38',
    text: '#ECECF3',
    muted: '#9A9AB0',
    accent: '#7C5CFF',
    accentSoft: '#A48BFF',
    mint: '#2EE6A8',
    amber: '#FFB547',
    rose: '#FF5C7A',
  },
};

// Monoline wordmark "kartel" drawn as strokes on a 6px grid (no font needed).
export function wordmarkPaths(x0 = 0) {
  const letters = [];
  let x = x0;
  const add = (w, d) => {
    letters.push(d(x));
    x += w + 11;
  };
  add(21, (x) => `M${x} 4V48 M${x + 20} 18L${x} 35 M${x + 7} 29L${x + 21} 48`); // k
  add(26, (x) => `M${x + 26} 20V48 M${x + 26} 33A13 13 0 1 0 ${x + 26} 34`); // a
  add(17, (x) => `M${x} 18V48 M${x} 31C${x} 22 ${x + 7} 18 ${x + 17} 19`); // r
  add(16, (x) => `M${x + 6} 6V39Q${x + 6} 48 ${x + 16} 47 M${x} 20H${x + 15}`); // t
  add(26, (x) => `M${x + 1} 33H${x + 26}A13 13 0 1 0 ${x + 22} 42`); // e
  add(0, (x) => `M${x} 4V48`); // l
  return { d: letters.join(' '), width: x - 11 - x0 };
}

// Keycap mark: a keycap seen from above with a K cut into it.
export const markSvg = (
  size = 64,
  { bg = brand.colors.accent, fg = '#fff' } = {}
) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="${bg}"/>
  <rect x="9" y="7" width="46" height="44" rx="10" fill="#fff" fill-opacity="0.14"/>
  <path d="M24 17V41 M40 17L25 31 M30 26L41 41" stroke="${fg}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;
