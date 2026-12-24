// The winners, burnt into the top face, spread around the ring at `at` (radians, 0 = far side, behind
// the bore when seen from +z), tops towards the rim, each in another size and hand, as if three
// people had written their own name.
// Placed by hand, on purpose uneven: gaps, radii, slant (`tilt`, radians against the arc) and size
// (mm, font size) all differ.
export const NAMES = [
  { text: 'Bender', font: 'Noteworthy', weight: 700, at: 0.3, r: 46.0, size: 7.4, tilt: -0.1 },
  { text: 'Leela', font: 'Snell Roundhand', weight: 700, at: 2.85, r: 40.4, size: 10.2, tilt: 0.07 },
  { text: 'Fry', font: 'Bradley Hand', weight: 700, at: -1.9, r: 44.6, size: 6.3, tilt: -0.17 },
]
