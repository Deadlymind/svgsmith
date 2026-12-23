/** What a file weighs: as it is saved, and as a server sends it. */
import { gzipSync } from "fflate";

export type Sizes = { raw: number; gzip: number };

/** The browser packs with zlib, as servers do. fflate only steps in where a browser cannot, and comes out a little larger. */
export async function measure(text: string): Promise<Sizes> {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream === "undefined") return { raw: bytes.length, gzip: gzipSync(bytes).length };
  const packed = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  return { raw: bytes.length, gzip: (await new Response(packed).arrayBuffer()).byteLength };
}
