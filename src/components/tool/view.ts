/** Where a drawing stands on the artboard. */
export type View = {
  /** Pixels of the screen for one pixel of the drawing. Null fits it into the room there is. */
  zoom: number | null;
  /** How far it was pushed from the middle, in pixels of the screen. */
  x: number;
  y: number;
};
export type Size = { width: number; height: number };

export const FIT: View = { zoom: null, x: 0, y: 0 };

/** The free rim around a fitted drawing. tool.css says the same with container units. */
export const rimOf = ({ width, height }: Size): number => Math.min(48, Math.max(16, Math.min(width, height) * 0.06));

export function fitZoom(room: Size, size: Size): number {
  const rim = rimOf(room) * 2;
  return Math.max(1e-4, Math.min((room.width - rim) / size.width, (room.height - rim) / size.height));
}

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
/** Wider than this nothing is drawn any more in some browsers. */
const widest = 60_000;

/** Zooms around a place that is given from the middle of the room. */
export function zoomAt(view: View, room: Size, size: Size, factor: number, x: number, y: number): View {
  const fit = fitZoom(room, size);
  const from = view.zoom ?? fit;
  const most = Math.min(Math.max(fit * 200, 8), widest / Math.max(size.width, size.height));
  const zoom = clamp(from * factor, Math.min(fit * 0.2, 1), most);
  const share = zoom / from;
  return within({ zoom, x: x - (x - view.x) * share, y: y - (y - view.y) * share }, room, size);
}

/** Pushes the drawing, but never so far that nothing of it is left to take hold of. */
export function within(view: View, room: Size, size: Size): View {
  const zoom = view.zoom ?? fitZoom(room, size);
  const reach = (space: number, length: number) => Math.max(0, (space + length * zoom) / 2 - 48);
  const [far, deep] = [reach(room.width, size.width), reach(room.height, size.height)];
  return { zoom: view.zoom, x: clamp(view.x, -far, far), y: clamp(view.y, -deep, deep) };
}

/** Distance between the lines of the grid: the power of ten that keeps them at least this many pixels apart. */
export function gridStep(pixelsPerUnit: number, apart = 7): number {
  return pixelsPerUnit > 0 ? 10 ** Math.ceil(Math.log10(apart / pixelsPerUnit)) : 1;
}

/** Decimals that make a difference when something is moved by hand at this zoom. */
export const digitsAt = (unitsPerPixel: number): number => clamp(Math.ceil(-Math.log10(Math.max(unitsPerPixel, 1e-9)) - 1e-9), 0, 4);
