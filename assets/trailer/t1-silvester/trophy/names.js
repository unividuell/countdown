// The winners, burnt into the top face, spread around the ring at `at` (radians, 0 = far side, behind
// the bore when seen from +z), tops towards the rim, each in another size and hand, as if three
// people had written their own name.
// Placed by hand, on purpose uneven: with the first at 12 o'clock (seen from above), the others at 2
// and 5 (`at` grows clockwise); radii (mm, the baseline's circle) and size (mm, font
// size) all differ. Each writes along its circle: the face is unwrapped polar, a row is a radius.
export const NAMES = [
  { text: 'Bender', font: 'Noteworthy', weight: 700, at: 0, r: 46.0, size: 7.4 },
  { text: 'Leela', font: 'Snell Roundhand', weight: 700, at: Math.PI / 3, r: 40.4, size: 10.2 },
  { text: 'Fry', font: 'Bradley Hand', weight: 700, at: (5 * Math.PI) / 6, r: 44.2, size: 8.6 },
]
