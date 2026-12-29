// The section of a kerb stone, from the road (0) to the back of the stone (WIDE), in metres; heights count from the pavement.
// The top is flush with the pavement, the face goes down to the road. Where people cross or cars drive in the stone is let down
// (up = 0) until it stands LIP above the road, and the pavement behind it slopes down to it over RAMP metres.
export const DEPTH = 0.12, WIDE = 0.27, LIP = 0.011, TOP = 0, RAMP = 1.25;
export const SECTION = [[0, 0], [0.012, 0.88], [0.035, 1], [WIDE, 1]]; // offset, share of the height of the stone
export const topAt = (up) => -DEPTH + LIP + up * (DEPTH - LIP + TOP);
export const kerbHeight = (d, up) => { if (d <= 0) return -DEPTH; for (let i = 1; i < SECTION.length; i++) { const [a, p] = SECTION[i - 1], [b, q] = SECTION[i]; if (d <= b) return -DEPTH + (topAt(up) + DEPTH) * (p + (q - p) * (d - a) / (b - a)); } return paveHeight(d, up); };
export const paveHeight = (d, up) => (d >= WIDE + RAMP ? 0 : (topAt(up) - TOP * up) * (1 - Math.max(0, d - WIDE) / RAMP)); // the ground behind the stone
