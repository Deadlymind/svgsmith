"use client";
import { Menu, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { type ReactNode, useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { Kit, LoadoutButton } from "@/kit";
import { pages, siteConfig } from "@/lib/site";
import { useCalmClicks } from "./use-calm-clicks";
import "./shell.css";

function Header({ route }: { route: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const menu = useRef<HTMLElement>(null);
  const links = pages.map(({ href, title }) => (
    <Link key={href} href={href} onClick={() => menu.current?.hidePopover()} aria-current={route === href ? "page" : undefined}>
      {title}
    </Link>
  ));
  return (
    <header className="top">
      <Link className="top-name" href="/" translate="no" aria-current={route === "/" ? "page" : undefined}>
        <img src="/kit/icons/svgsmith.svg" alt="" width={32} height={32} />
        <span>{siteConfig.name}</span>
      </Link>
      <nav className="top-pages" aria-label="Main">
        {links}
      </nav>
      <div className="top-actions">
        <DesignSwitch here="new" />
        <LanguageMenu />
        <button type="button" className="icon-button" aria-label="Change theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <Sun className="theme-sun" size={20} aria-hidden="true" />
          <Moon className="theme-moon" size={20} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button top-more" aria-label="Open menu" popoverTarget="menu">
          <Menu size={22} aria-hidden="true" />
        </button>
        <LoadoutButton />
      </div>
      <nav ref={menu} id="menu" popover="auto" className="top-menu" aria-label="Menu">
        <Link href="/" onClick={() => menu.current?.hidePopover()} aria-current={route === "/" ? "page" : undefined}>
          Home
        </Link>
        {links}
        <DesignSwitch here="new" row />
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <p>Your files stay on your device.</p>
      <nav aria-label="Footer">
        <Link href="/privacy/">Privacy</Link>
        <Link href="/faq/">FAQ</Link>
        <a href={siteConfig.source}>Source on GitHub</a>
        <a href={siteConfig.loadout} translate="no">
          Loadout
        </a>
      </nav>
    </footer>
  );
}

/** What stands around every page, and the parts all Loadout apps share. */
export function Shell({ children }: { children: ReactNode }) {
  const route = usePathname().replace(/\/?$/, "/");
  useCalmClicks();
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header route={route} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <Kit app="svgsmith" pages={pages} />
    </ThemeProvider>
  );
}
