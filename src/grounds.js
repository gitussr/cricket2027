// The venues. Inspired by the cities, not copies of real stadiums.
// `open` angles are in turns, clockwise from the end the batter faces away from; see `stands()` in stadium.js.

const TAU = Math.PI * 2;
// A crisp but anti-aliased stripe: +1 or -1, changing every `w` metres.
const stripe = (v, w) => Math.max(-1, Math.min(1, Math.sin((v / w) * Math.PI) * 5));
const S2 = Math.SQRT1_2;

// Mowing patterns: light (+1) or dark (-1) at x, z in metres from the middle.
export const PATTERNS = {
  checks: (x, z) => (stripe(x, 5.6) + stripe(z, 5.6)) / 2,
  stripes: (x) => stripe(x, 7.4),
  diamonds: (x, z) => (stripe((x + z) * S2, 7) + stripe((x - z) * S2, 7)) / 2,
  rings: (x, z) => stripe(Math.hypot(x, z) + 2.5, 5),
  sunburst: (x, z) => stripe(Math.atan2(x, z) * 14, Math.PI) * Math.min(1, Math.hypot(x, z) / 10),
  diagonal: (x, z) => stripe((x + z) * S2, 6),
  chevron: (x, z) => stripe(z + Math.abs(x) * 0.8, 7),
  waves: (x, z) => stripe(x + Math.sin((z / 34) * TAU) * 4.5, 6.5),
  ringsAndRays: (x, z) => stripe(Math.hypot(x, z), 8) * stripe(Math.atan2(x, z) * 8, Math.PI) * Math.min(1, Math.hypot(x, z) / 8),
};

// grass: base colour; contrast: strength of the pattern; pitch: tint over the clay
// tiers: number of decks; open: [from, to] in turns, where there is a grass bank instead of stands
// roof: 'ring' all round, 'stand' only over the main stand, 'none'
// sky: photograph by day, and in the evening; dusk colours the painted sky used until it loads
// dusk: horizon, middle, top of the evening sky, and the haze colour
export const GROUNDS = [
  { id: 'mumbai', name: 'Mumbai', pattern: 'checks', grass: '#3c7a33', contrast: 0.15, pitch: '#ffffff', tiers: 2, roof: 'ring', stand: '#4a4858', roofColor: '#8d879c', around: 'city', sky: ['day2', 'dusk3'], dusk: ['#f26b33', '#803354', '#141a45', '#3a2338'] },
  { id: 'melbourne', name: 'Melbourne', pattern: 'stripes', grass: '#4a8038', contrast: 0.17, pitch: '#f3ead8', tiers: 3, roof: 'ring', stand: '#3e4a5c', roofColor: '#c3cad4', around: 'city', sky: ['day1', 'dusk1'], dusk: ['#f7a15a', '#6b5a86', '#16274f', '#333a52'] },
  { id: 'london', name: 'London', pattern: 'diamonds', grass: '#4d8a3a', contrast: 0.13, pitch: '#e9e6c8', tiers: 1, roof: 'stand', stand: '#7d5a4c', roofColor: '#eceae4', around: 'trees', sky: ['day2', 'dusk2'], dusk: ['#f0b8a0', '#8b86a8', '#3a4d78', '#5b5a70'] },
  { id: 'lahore', name: 'Lahore', pattern: 'ringsAndRays', grass: '#437a30', contrast: 0.14, pitch: '#fff3da', tiers: 2, roof: 'none', stand: '#8a4f3b', roofColor: '#b0664a', around: 'trees', sky: ['day1', 'dusk3'], dusk: ['#ff9142', '#a34a45', '#2a1f4a', '#4d2b33'] },
  { id: 'capetown', name: 'Cape Town', pattern: 'diagonal', grass: '#45853c', contrast: 0.16, pitch: '#f2dfc0', tiers: 1, open: [0.1, 0.42], roof: 'stand', stand: '#4d5862', roofColor: '#d9dde0', around: 'mountain', sky: ['day1', 'dusk2'], dusk: ['#ffb15c', '#c0607a', '#24386e', '#5c4660'] },
  { id: 'wellington', name: 'Wellington', pattern: 'rings', grass: '#3f8f42', contrast: 0.15, pitch: '#e4e6c0', tiers: 1, open: [0.08, 0.6], roof: 'stand', stand: '#55606a', roofColor: '#a94438', around: 'hills', sky: ['day2', 'dusk2'], dusk: ['#ffd08a', '#7f9ab0', '#26476f', '#54687a'] },
  { id: 'bridgetown', name: 'Bridgetown', pattern: 'waves', grass: '#4c9440', contrast: 0.15, pitch: '#fbeccb', tiers: 1, open: [0.08, 0.3], roof: 'stand', stand: '#2f7f8c', roofColor: '#f0d25a', around: 'palms', sky: ['day1', 'dusk1'], dusk: ['#ff8a5c', '#c25a8e', '#2b3d86', '#6a4468'] },
  { id: 'colombo', name: 'Colombo', pattern: 'sunburst', grass: '#3a8439', contrast: 0.14, pitch: '#f0d9b4', tiers: 2, roof: 'stand', stand: '#4b5170', roofColor: '#d8a53c', around: 'palms', sky: ['day2', 'dusk1'], dusk: ['#ffa04a', '#a8486a', '#1f2456', '#4a2c48'] },
  { id: 'dhaka', name: 'Dhaka', pattern: 'chevron', grass: '#357a3a', contrast: 0.15, pitch: '#e8d6b8', tiers: 2, roof: 'ring', stand: '#3f5a50', roofColor: '#5f8a78', around: 'city', sky: ['day2', 'dusk3'], dusk: ['#f58a4e', '#7a5070', '#1c2a4c', '#40364a'] },
];
export const groundById = (id) => GROUNDS.find((g) => g.id === id) || GROUNDS[0];
