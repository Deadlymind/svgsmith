import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "SVGSmith optimises, previews and converts your SVG files entirely in your browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "SVGSmith never receives your files. Everything you add is read, optimised and converted by code running inside your own browser tab. We have no servers that process files, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to your files",
    body: [
      "When you drop, choose or paste an SVG, your browser reads it from your device using the standard File and Clipboard APIs. The markup is kept in the tab's memory only while the page is open.",
      "Optimised files, images, code snippets and ZIP archives are generated locally and saved through your browser's normal download mechanism, or copied to your clipboard when you ask. Closing or reloading the tab discards everything.",
      "Your original files are never modified.",
    ],
  },
  {
    title: "Untrusted SVG files",
    body: [
      "An SVG file can carry scripts, event handlers and links to outside resources. SVGSmith shows every file through an image element, a mode in which browsers do not run scripts and do not load anything the file refers to. The markup is inspected with an inert parser and is never inserted into the page as live content.",
      "This means that opening a file here cannot make your browser contact a third party on that file's behalf. The \"Strip scripts and external references\" option, on by default, also removes that content from the files you download.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "SVGSmith does not collect, store or transmit your files, their names, their contents, or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your files.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "SVGSmith does not use tracking or advertising cookies. Two things are saved in your browser's local storage so they persist between visits: your light or dark theme preference, and your optimisation settings (which plugins are on, precision, and output formatting). Neither contains any part of your files, and you can clear them at any time from your browser settings or with “Reset all settings”.",
    ],
  },
  {
    title: "Clipboard access",
    body: [
      "Pasting with Ctrl+V or ⌘V only hands SVGSmith what you paste. Copy buttons write to the clipboard when you press them. The clipboard is never read in the background.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded by the application. Optimisation uses the open-source SVGO library and ZIP files are written with fflate; both are bundled with the site and run locally.",
    ],
  },
  {
    title: "Working offline",
    body: [
      "Once the optimiser has loaded and you have optimised one file, you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere.",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 18, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Your files stay on your device.</strong> SVGSmith has no backend: it cannot see, store or share your SVGs.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
