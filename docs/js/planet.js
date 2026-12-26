// A planet for every address. The same address always gives the same planet, and one changed character gives another one,
// so an eye that skips 56 characters still notices the wrong planet.
const HUES = [["#FFDA1F", "#F39A1E"], ["#5B3DF5", "#A9B9FF"], ["#FF8D82", "#C9372B"], ["#7BE0A6", "#1E8A5C"], ["#A9B9FF", "#4631D6"], ["#FFC2E2", "#C2438A"], ["#8FE3F2", "#1F7C99"], ["#FFE9B0", "#B9772A"]];

function hash(s) { // FNV-1a, then a few rounds of mixing so that close addresses end up far apart
  let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
let n = 0;
export function planet(address, size = 48) {
  const r = hash(address), [a, b] = HUES[Math.floor(r() * 8)], alt = HUES[Math.floor(r() * 8)][0], id = "pl" + ++n;
  const tilt = Math.round(r() * 80 - 40), kind = Math.floor(r() * 4), ring = r() < 0.5, moon = r() < 0.6, at = r() * 6.28;
  const spots = Array.from({ length: 5 }, () => [18 + r() * 28, 18 + r() * 28, 2.5 + r() * 5]);
  const skin = kind === 0 ? [0, 1, 2].map(i => `<rect x="8" y="${17 + i * 11 + r() * 3}" width="48" height="${3 + r() * 5}" fill="${b}"/>`).join("")
    : kind === 1 ? spots.map(([x, y, s]) => `<circle cx="${x}" cy="${y}" r="${s}" fill="${b}"/>`).join("")
    : kind === 2 ? `<path d="M8 ${24 + r() * 14}q12-${6 + r() * 10} 24 0t24 0V60H8z" fill="${b}"/>`
    : `<circle cx="${20 + r() * 8}" cy="${22 + r() * 8}" r="${11 + r() * 5}" fill="${b}"/><circle cx="${40 + r() * 5}" cy="${42 + r() * 5}" r="${3 + r() * 4}" fill="${b}"/>`;
  const half = (sweep) => `<path d="M3 32a29 8 0 0 ${sweep} 58 0" fill="none" stroke="${alt}" stroke-width="4"/>`;
  return `<svg class="planet" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="32" cy="32" r="19"/></clipPath></defs><g transform="rotate(${tilt} 32 32)">${ring ? half(1) : ""}<circle cx="32" cy="32" r="19" fill="${a}"/><g clip-path="url(#${id})">${skin}<circle cx="41" cy="40" r="25" fill="none" stroke="#15123F" stroke-opacity=".16" stroke-width="13" transform="rotate(${-tilt} 32 32)"/></g>${ring ? half(0) : ""}</g>${moon ? `<circle cx="${32 + 27 * Math.cos(at)}" cy="${32 + 27 * Math.sin(at)}" r="3.500" fill="${alt}" stroke="#15123F" stroke-width="1.200"/>` : ""}</svg>`;
}
/** Two addresses with every differing character marked. */
export const diff = (a, b) => [...a].map((c, i) => (c === b[i] ? c : `<mark>${c}</mark>`)).join("");
