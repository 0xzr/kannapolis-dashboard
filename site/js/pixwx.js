// Pixel-art weather icons for KTV's Local Weather (Brad, Dec 21, 2026): drawn here on a 24-pixel grid, square-edged like
// an old character generator's, so they match the blocky letters. And the Moon, drawn lit as it is tonight.

const N = 24;
const SYNODIC = 29.530588853; // days from new moon to new moon (the mean synodic month)

/** An SVG from a grid: paint(x, y) gives a color or nothing; runs of a color on a row become one rectangle. */
function grid(paint, label) {
  let rects = "";
  for (let y = 0; y < N; y++) {
    let x = 0;
    while (x < N) {
      const c = paint(x + 0.5, y + 0.5);
      let e = x + 1;
      while (e < N && paint(e + 0.5, y + 0.5) === c) e++;
      if (c) rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${c}"/>`;
      x = e;
    }
  }
  return `<svg class="pix" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" role="img" aria-label="${label}">${rects}</svg>`;
}

const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const SUN = (x, y, cx, cy, r) => {
  const d = Math.hypot(x - cx, y - cy);
  if (d <= r - 1.2) return "#ffd800";
  if (d <= r) return "#ff9a00";
  const a = Math.atan2(y - cy, x - cx), k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); // eight rays
  return d > r + 1.2 && d < r + 3.6 && Math.abs(a - k) < 0.17 ? "#ffd800" : null;
};
/** A cloud: three puffs and a flat bottom, white with a gray underside and a dark edge. */
function cloud(x, y, ox, oy, s = 1, tone = "#f4f4f8", under = "#b4b9c8") {
  const p = (X, Y) => inCircle(X, Y, ox + 5 * s, oy + 6 * s, 3.6 * s) || inCircle(X, Y, ox + 10 * s, oy + 4 * s, 4.6 * s)
    || inCircle(X, Y, ox + 15 * s, oy + 6.4 * s, 3.4 * s) || (X > ox + 4 * s && X < ox + 16 * s && Y > oy + 6 * s && Y < oy + 10 * s);
  if (!p(x, y)) return null;
  if (!p(x - 1, y) || !p(x + 1, y) || !p(x, y - 1) || !p(x, y + 1)) return "#4a5068";
  return y > oy + 7.6 * s ? under : tone;
}
/** The Moon lit as it is at age (days since new): in the Northern Hemisphere it fills from the right, then empties from the right. */
function moonPaint(age, cx, cy, r) {
  const th = (2 * Math.PI * age) / SYNODIC;
  return (x, y) => {
    const dx = (x - cx) / r, dy = (y - cy) / r;
    if (dx * dx + dy * dy > 1) return null;
    const w = Math.sqrt(1 - dy * dy);
    const lit = th <= Math.PI ? dx > w * Math.cos(th) : dx < w * Math.cos(th - Math.PI);
    const edge = dx * dx + dy * dy > 0.8;
    return lit ? (edge ? "#c9c3a6" : "#f3edcf") : (edge ? "#2a2f4a" : "#3a4060");
  };
}

/** Whether the Sun is up at a place and time: its height above the horizon from the U.S. Naval Observatory's
 *  "Approximate Solar Coordinates" and its Greenwich sidereal time formula (aa.usno.navy.mil/faq/sun_approx,
 *  /faq/GAST), up when above -0.833° (refraction and the Sun's disc, the usual sunrise/sunset definition). */
export function sunUp(lat, lon, t = Date.now()) {
  const d = t / 86400e3 + 2440587.5 - 2451545.0; // days since J2000
  const g = ((357.529 + 0.98560028 * d) * Math.PI) / 180, q = 280.459 + 0.98564736 * d;
  const L = ((q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI) / 180, e = ((23.439 - 0.00000036 * d) * Math.PI) / 180;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = (Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) * 180) / Math.PI;
  const gmst = (18.697375 + 24.065709824279 * d) % 24;
  const ha = (((gmst * 15 + lon - ra) % 360) + 540) % 360 - 180;
  const la = (lat * Math.PI) / 180, h = (ha * Math.PI) / 180;
  const alt = (Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h)) * 180) / Math.PI;
  return alt > -0.833;
}

/** The Moon's age now, in days since the last new moon, from the Naval Observatory's list of phases (sky.json). */
export function moonAge(phases, t = Date.now()) {
  const nm = (phases || []).find((p) => p.phase === "New Moon");
  if (!nm) return null;
  let at = Date.parse(`${nm.date}T${nm.time}:00-05:00`); // the list is in Eastern time (etl/build_sky.py)
  while (at > t) at -= SYNODIC * 86400e3;
  while (t - at > SYNODIC * 86400e3) at += SYNODIC * 86400e3;
  return (t - at) / 86400e3;
}
export const moonIcon = (age, label = "The Moon") => grid(moonPaint(age, 12, 12, 10.5), label);

const kind = (text = "") => {
  const t = text.toLowerCase();
  if (/thunder|t-storm/.test(t)) return "storm";
  if (/snow|flurr|blizzard|sleet|freezing|ice/.test(t)) return "snow";
  if (/rain|shower|drizzle/.test(t)) return "rain";
  if (/fog|haze|smoke|mist/.test(t)) return "fog";
  if (/overcast|^cloudy|mostly cloudy/.test(t)) return "cloudy";
  if (/partly|mostly sunny|mostly clear/.test(t)) return "partly";
  if (/wind|breezy|blustery/.test(t)) return "wind";
  return "clear";
};

/** The icon for an NWS forecast ("Mostly Sunny", "Chance Rain Showers"). At night, the Moon as it is (moonAge), when known. */
export function wxPix(text, isDay = true, age = null) {
  const k = kind(text), label = text || "Weather";
  const sky = (cx, cy, r) => (isDay || age == null ? (x, y) => SUN(x, y, cx, cy, r) : moonPaint(age, cx, cy, r + 1.5));
  const DROPS = [[8, 16], [13, 17], [18, 16], [6, 20], [11, 21], [16, 20]]; // slanted streaks, two pixels each
  const drops = (x, y, color) => DROPS.some(([a, b]) => { const X = Math.floor(x), Y = Math.floor(y); return (X === a && (Y === b || Y === b + 1)) || (X === a - 1 && Y === b + 2); }) ? color : null;
  switch (k) {
    case "clear": return grid(sky(12, 12, 7), label);
    case "partly": { const s = sky(8.5, 8.5, 5.5); return grid((x, y) => cloud(x, y, 3, 9) || s(x, y), label); }
    case "cloudy": return grid((x, y) => cloud(x, y, 3, 8) || cloud(x, y, 6, 3, 0.85, "#c9cdd8", "#9097ab"), label);
    case "rain": return grid((x, y) => cloud(x, y, 2, 3) || drops(x, y, "#4fb3ff"), label);
    case "snow": return grid((x, y) => cloud(x, y, 2, 3) || (y > 17 && (Math.floor(x) * 3 + Math.floor(y) * 5) % 7 === 0 && x > 4 && x < 21 ? "#ffffff" : null), label);
    case "storm": {
      const bolt = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); return (Y >= 14 && Y <= 17 && X >= 12 - (Y - 14) && X <= 13 - (Y - 14)) || (Y === 18 && X >= 8 && X <= 13) || (Y >= 19 && Y <= 22 && X >= 11 - (Y - 19) && X <= 12 - (Y - 19)) ? "#ffe100" : null; };
      return grid((x, y) => bolt(x, y) || cloud(x, y, 2, 2, 1, "#9aa0b4", "#6c7288"), label);
    }
    case "fog": return grid((x, y) => [7, 11, 15, 19].includes(Math.floor(y)) && x > 3 + (Math.floor(y) % 4) && x < 21 - (Math.floor(y) % 3) ? "#c8ccd8" : null, label);
    case "wind": return grid((x, y) => { const Y = Math.floor(y); return (Y === 8 && x > 3 && x < 17) || (Y === 12 && x > 6 && x < 21) || (Y === 16 && x > 2 && x < 14) || (Y === 7 && x > 16 && x < 19) || (Y === 17 && x > 13 && x < 16) ? "#e8ecf4" : null; }, label);
  }
}
