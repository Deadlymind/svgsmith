import Link from "next/link";
import { cn } from "@/lib/utils";

/** An anvil with a Bézier handle bar lying across it: paths, hammered into shape. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="7" className="fill-brand" />
      <path
        d="M5.5 12.5h13.8c2.9 0 5.2.7 7.2 2.2-2 1.6-4.3 2.3-7.2 2.3h-1.5c-.4 2.4.3 4.2 2.2 5.5v.5H10v-.5c1.9-1.3 2.6-3.1 2.2-5.5H9.8c-2.3 0-3.8-1.7-4.3-4.5z"
        className="fill-brand-foreground"
      />
      <rect x="8.5" y="23.5" width="13" height="2.8" rx=".8" className="fill-brand-foreground" />
      <path d="M8 7h16" className="stroke-brand-foreground" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M13.8 4.8h4.4v4.4h-4.4z" className="fill-brand-foreground" />
      <circle cx="8" cy="7" r="1.7" className="fill-ember" />
      <circle cx="24" cy="7" r="1.7" className="fill-ember" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[18px] font-bold tracking-tight", className)}>
      <LogoMark />
      <span>
        SVG<span className="text-brand">Smith</span>
      </span>
    </Link>
  );
}
