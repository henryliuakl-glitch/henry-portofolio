// Metres. Forward = +Z, driver's left = +X.
export const streets = [];
const segment = (x1, x2, z1, z2, axis) => streets.push([x1, x2, z1, z2, axis]);
const rows = [-26, 56, 96, 144],
  columns = [-48, 0, 48];
for (const x of columns) {
  let from = -26;
  for (const z of rows) {
    const edge = x === 0 && z === 96 ? 9.4 : 3.5;
    if (z > from) segment(x - 3.5, x + 3.5, from, z - edge, "z");
    if (edge === 3.5) segment(x - edge, x + edge, z - edge, z + edge, null);
    from = z + edge;
  }
}
segment(-3.5, 3.5, 147.5, 155, "z");
for (const z of rows) {
  const a = z === 96 ? 9.4 : 3.5;
  segment(-44.5, -a, z - 3.5, z + 3.5, "x");
  segment(a, 44.5, z - 3.5, z + 3.5, "x");
}
export const spur = [
  [44.5, 22, 19, 22],
  [19, 22, 2.8, 39],
];
export function roadAt(x, z) {
  const r = Math.hypot(x, z - 96);
  return (
    (r >= 5.4 && r <= 13.15) ||
    (Math.abs(x) < 7.4 && Math.abs(z - 96) > 6.8 && Math.abs(z - 96) < 32) ||
    (Math.abs(z - 96) < 7.4 && Math.abs(x) > 6.8 && Math.abs(x) < 32) ||
    (Math.abs(x) <= 3.4 && z >= 154 && z < 169) ||
    streets.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d) ||
    spur.some(([a, b, c, d]) => {
      const u = Math.max(
        0,
        Math.min(
          1,
          ((x - a) * (c - a) + (z - b) * (d - b)) /
            ((c - a) ** 2 + (d - b) ** 2),
        ),
      );
      return Math.hypot(x - a - u * (c - a), z - b - u * (d - b)) <= 1.6;
    })
  );
}
// Opposite directions share green, then amber, then an all-red clearance.
export function phase(time, horizontal = false) {
  const t = (time + (horizontal ? 12 : 0)) % 24;
  return t < 8 ? 2 : t < 11 ? 1 : 0;
}
export function approach(x, z) {
  if (x > 0 && x < 3.5 && z < 50) return [47.3 - z, false];
  if (x < 0 && x > -3.5 && z > 62) return [z - 64.7, false];
  if (z > 52.5 && z < 56 && x < -6) return [-8.5 - x, true];
  if (z > 56 && z < 59.5 && x > 6) return [x - 8.5, true];
  return [Infinity, false];
}
