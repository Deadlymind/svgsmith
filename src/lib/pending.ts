/**
 * Hands SVGs from the landing page to the tool across a client-side navigation.
 * Files cannot be put in a URL, so they wait here in memory for the next page to pick up.
 */
export type PendingSvg = { name: string; text: string };

let pending: PendingSvg[] = [];

export function setPending(items: PendingSvg[]) {
  pending = items;
}

export function takePending(): PendingSvg[] {
  const items = pending;
  pending = [];
  return items;
}
