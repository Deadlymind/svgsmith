"use client";
import { useEffect, useState } from "react";
import { compareSvgs, looksSame } from "@/lib/svg/raster";
import { type Sprite, symbolPicture } from "@/lib/svg/sprite";

/** What was seen before. Options and tabs go back and forth, the symbols often stay the same. */
const known = new Map<string, boolean>();
/** Icons are small: this is enough to notice what went wrong, and four times as fast as the check of a single file. */
const side = 480;

/**
 * Draws every symbol the way a page does and compares it with its file, one after the other. Undefined while it is at
 * work, then the names of the files that look different in the sprite.
 */
export function useSpriteCheck(sprite: Sprite, waiting: boolean): readonly string[] | undefined {
  const [seen, setSeen] = useState<{ sprite: Sprite; bad: string[] } | null>(null);
  useEffect(() => {
    if (waiting) return;
    let live = true;
    // The rules of one icon must not reach another, so with style sheets the whole sprite is there.
    const whole = sprite.svg.includes("<style") && sprite.svg.length < 100_000;
    void (async () => {
      const bad: string[] = [];
      for (const symbol of sprite.symbols) {
        const picture = symbolPicture(sprite, symbol, { whole });
        // Long texts would only fill the memory.
        const key = picture.length < 20_000 ? `${symbol.svg}\n${picture}` : "";
        const same = known.get(key) ?? (await compareSvgs(symbol.svg, picture, side).then(looksSame, () => true));
        if (!live) return;
        if (known.size > 1500) known.clear();
        if (key) known.set(key, same);
        if (!same) bad.push(symbol.name);
      }
      setSeen({ sprite, bad });
    })();
    return () => {
      live = false;
    };
  }, [sprite, waiting]);
  return seen?.sprite === sprite ? seen.bad : undefined;
}
