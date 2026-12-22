/** Files on their way in: from the disk, from the clipboard, or from the home page to the tool. */
import { gunzipSync } from "fflate";
import { decodeSvgBytes, looksLikeSvg, normalizeInput } from "./parse";
import type { Settings } from "./plugins";

/** Anything bigger is nearly always a photograph wrapped in SVG, and would bring the page to a halt. */
export const MAX_BYTES = 12_000_000;
export const ACCEPT = ".svg,.svgz,image/svg+xml";

export type Incoming = {
  name: string;
  text: string;
  /** One of the drawings that come with the app. */
  sample?: boolean;
};
export type Read = { files: Incoming[]; tooLarge: string[]; notSvg: string[]; failed: string[] };

/** The length after unpacking stands in the last four bytes of a .svgz file. */
const unpackedSize = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 4, 4).getUint32(0, true);

export function readBytes(name: string, bytes: Uint8Array): Incoming | "tooLarge" | "notSvg" {
  let plain = bytes;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b && bytes.length > 18) {
    if (unpackedSize(bytes) > MAX_BYTES) return "tooLarge";
    plain = gunzipSync(bytes);
  }
  if (plain.length > MAX_BYTES) return "tooLarge";
  const text = normalizeInput(decodeSvgBytes(plain));
  return looksLikeSvg(text) ? { name: name.replace(/\.svgz$/i, ".svg"), text } : "notSvg";
}

export async function readFiles(list: readonly File[]): Promise<Read> {
  const read: Read = { files: [], tooLarge: [], notSvg: [], failed: [] };
  for (const file of list) {
    const name = file.name || "untitled.svg";
    if (file.size > MAX_BYTES) {
      read.tooLarge.push(name);
      continue;
    }
    try {
      const result = readBytes(name, new Uint8Array(await file.arrayBuffer()));
      if (typeof result === "string") read[result].push(name);
      else read.files.push(result);
    } catch {
      read.failed.push(name);
    }
  }
  return read;
}

/** Files cannot travel in an address. Between two pages of the app they wait here. */
export type Waiting = { files: Incoming[]; settings?: Partial<Settings>; read?: Read };
let waiting: Waiting | null = null;

export const sendToTool = (next: Waiting): void => {
  waiting = next;
};
export function takeWaiting(): Waiting | null {
  const now = waiting;
  waiting = null;
  return now;
}
