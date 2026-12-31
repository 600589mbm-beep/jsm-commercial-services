// Finds a clear spot for each city name on the service-area map, so a name never
// sits on another city's point or runs into another name. Runs at build time.

export interface MapCity { slug: string; name: string; at: [number, number] }
export interface MapLabel { slug: string; name: string; note?: string; x: number; y: number; anchor: 'start' | 'middle' | 'end' }

interface Options {
  /** Cities whose larger point and name always show, most important first. */
  callouts: string[];
  /** Other cities to name where there is room, most useful first. */
  names: string[];
  /** Type sizes in map units, matching the CSS. */
  size: number;
  calloutSize: number;
  /** Second line under a callout. */
  notes?: Record<string, string>;
  width: number;
}
interface Box { left: number; right: number; top: number; bottom: number }

// Close enough to Archivo's real letter widths to reserve the right space.
const letter = (c: string) => (/[ijlftrI. ]/.test(c) ? 0.3 : /[mwMW]/.test(c) ? 0.9 : /[A-Z]/.test(c) ? 0.7 : 0.6);
const textWidth = (text: string, size: number) => [...text].reduce((sum, c) => sum + letter(c), 0) * size;
const touches = (a: Box, b: Box, gap: number) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
const distance = (box: Box, [x, y]: [number, number]) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

// Where a name can go: side of the point (1 right, -1 left, 0 centered) and shift down, in lines.
const SPOTS: [number, number][] = [
  [1, 0], [-1, 0], [1, 0.75], [-1, 0.75], [1, -0.75], [-1, -0.75], [0, 1.35], [0, -1.35],
  [1, 0.4], [-1, 0.4], [1, -0.4], [-1, -0.4], [1, 1.4], [-1, 1.4], [1, -1.4], [-1, -1.4],
  [0.5, 1.35], [-0.5, 1.35], [0.5, -1.35], [-0.5, -1.35], [0, 1.8], [0, -1.8],
  [1, 1.05], [-1, 1.05], [1, -1.05], [-1, -1.05], [0.5, 1.8], [-0.5, 1.8], [0.5, -1.8], [-0.5, -1.8],
];

export function placeLabels(cities: MapCity[], { callouts, names, size, calloutSize, notes = {}, width }: Options): MapLabel[] {
  const radius = (slug: string) => (callouts.includes(slug) ? 10 : 5);
  const points = cities.map(({ slug, at: [x, y] }) => {
    const r = radius(slug);
    return { slug, box: { left: x - r, right: x + r, top: y - r, bottom: y + r } };
  });
  const placed: { label: MapLabel; box: Box }[] = [];

  for (const slug of [...callouts, ...names.filter((name) => !callouts.includes(name))]) {
    const city = cities.find((item) => item.slug === slug);
    if (!city) continue;
    const callout = callouts.includes(slug);
    const type = callout ? calloutSize : size;
    const note = notes[slug];
    const wide = Math.max(textWidth(city.name, type), note ? textWidth(note, size) : 0);
    const deep = note ? size * 1.2 : 0;

    const options = SPOTS.map(([side, lines], index) => {
      const gap = radius(slug) + (Math.abs(lines) > 1 ? 0 : 4);
      const x = city.at[0] + side * gap;
      const y = city.at[1] + type * 0.35 + lines * type - (lines < 0 ? deep : 0);
      const left = side > 0 ? x : side < 0 ? x - wide : x - wide / 2;
      const box = { left, right: left + wide, top: y - type * 0.75, bottom: y + type * 0.22 + deep };
      // A name that sits nearer to another city's point would be read as that city's name.
      const own = distance(box, city.at);
      const misread = cities.some((other) => other.slug !== slug && distance(box, other.at) < own + 1);
      const cost =
        points.filter((point) => point.slug !== slug && touches(box, point.box, 1.5)).length * 10 +
        placed.filter((other) => touches(box, other.box, 3)).length * 100 +
        (box.left < 3 || box.right > width - 3 ? 1000 : 0) +
        (misread ? 10 : 0) +
        index / 100;
      return { cost, box, label: { slug, name: city.name, note, x, y, anchor: side > 0 ? 'start' : side < 0 ? 'end' : 'middle' } as MapLabel };
    });
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    // A callout always gets its name; anything else is left off if it cannot sit cleanly.
    if (callout || best.cost < 10) placed.push(best);
  }
  return placed.map(({ label }) => label);
}
