/** Twelve icons of a smithy's tools, as a real set arrives: drawn by several people, four of them not quite like the rest. */
const icon = (body: string, box = 24, stroke = "2", colour = "currentColor") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" fill="none" stroke="${colour}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">\n  ${body}\n</svg>\n`;

export type SetIcon = { name: string; svg: string };

export const SMITHY: SetIcon[] = [
  { name: "anvil.svg", svg: icon('<path d="M8 6h13v3c-4 0-6 1.5-6 4 0 1.7.8 3 2.5 4v2h-9v-2c1.7-1 2.5-2.3 2.500-4H9c-4 0-6.500-2-7-5h6z" />') },
  { name: "hammer.svg", svg: icon('<path d="m8 6 4-4 9 9-4 4z" />\n  <path d="m11 9-8.500 8.500 3 3L14 12" />') },
  // Thinner than the others.
  { name: "tongs.svg", svg: icon('<path d="M7 2C5 7 9 9.500 12 12c3.500 3 4 6 4 10" />\n  <path d="M17 2c2 5-2 7.500-5 10-3.500 3-4 6-4 10" />\n  <circle cx="12" cy="12" r="1" />', 24, "1.25") },
  // A colour of its own.
  { name: "flame.svg", svg: icon('<path d="M12 2c.5 4.500 6.500 7 6.500 13a6.500 6.500 0 0 1-13 0c0-2.500 1-4 2.500-5.500.2 2 1 3 2 3C12 12.500 10 6.500 12 2z" />', 24, "2", "#d9480f") },
  { name: "bucket.svg", svg: icon('<path d="M4 9h16l-2 13H6z" />\n  <path d="M5 9a7 6 0 0 1 14 0" />\n  <path d="M5 14.500h14" />') },
  // Drawn on a larger grid.
  { name: "horseshoe.svg", svg: icon('<path d="M4 28V14.667a12 12 0 0 1 24 0V28h-6.667V14.667a5.333 5.333 0 0 0-10.666 0V28z" />\n  <path d="M7.333 22.667v.013M7.333 14.667v.013M24.667 22.667v.013M24.667 14.667v.013M16 6v.013" />', 32) },
  // Far too small.
  { name: "nail.svg", svg: icon('<path d="M9 7h6" />\n  <path d="M11 7v7l1 3 1-3V7" />') },
  { name: "key.svg", svg: icon('<circle cx="16" cy="8" r="5" />\n  <path d="M12.500 11.500 3 21v-4" />\n  <path d="M6.500 17.500 9 20" />') },
  { name: "chain.svg", svg: icon('<path d="M10.500 13.500a4.500 4.500 0 0 1 0-6.400l2.600-2.600a4.500 4.500 0 0 1 6.400 6.400L18 12.400" />\n  <path d="M13.500 10.500a4.500 4.500 0 0 1 0 6.400l-2.600 2.600a4.500 4.500 0 0 1-6.400-6.400L6 11.600" />') },
  { name: "gate.svg", svg: icon('<path d="M4 22V8c0-3 4-5 8-6 4 1 8 3 8 6v14" />\n  <path d="M8 22V9" />\n  <path d="M12 22V8" />\n  <path d="M16 22V9" />\n  <path d="M4 13h16" />\n  <path d="M4 18h16" />') },
  { name: "weight.svg", svg: icon('<path d="M9 8a3.500 3.500 0 1 1 6 0" />\n  <path d="M6 8h12l3 14H3z" />\n  <path d="M9 17h6" />') },
  { name: "chisel.svg", svg: icon('<path d="M8 2h8v6l-1.500 2v8L12 22l-2.500-4v-8L8 8z" />\n  <path d="M8 8h8" />') },
];
