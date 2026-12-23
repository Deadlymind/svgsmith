import type { Metadata } from "next";
import { DesignNote } from "@/design/DesignSwitch";
import { share } from "@/lib/site";
import { KeptWork } from "./kept-work";
import "../faq/faq.css";
import "./privacy.css";

const description = "SVGSmith optimises, previews and converts your SVG files entirely in your browser. No uploads, no accounts, no database and no tracking.";

export const metadata: Metadata = {
  title: "Privacy policy",
  description,
  alternates: { canonical: "/privacy/" },
  openGraph: { ...share, title: "Privacy policy · SVGSmith", description, url: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "What happens to your files",
    body: [
      "When you drop, choose or paste an SVG, your browser reads it from your device using the standard File and Clipboard APIs. SVGSmith never receives your files: everything is read, optimised and converted by code running inside your own browser tab.",
      "What you work on is also kept in the storage of this browser, so that nothing is lost when the page closes. It stays on this device until you remove the files in the optimiser, or clear them here.",
      "Your original files are never modified.",
    ],
  },
  {
    title: "Settings and cookies",
    body: ["SVGSmith does not use tracking or advertising cookies. Your browser remembers your language, theme and optimisation settings in local storage between visits. These preferences contain no file data. You can clear them in your browser settings."],
  },
  {
    title: "Untrusted SVG files",
    body: [
      "An SVG file can carry scripts, event handlers and links to outside resources. SVGSmith shows every file through an image element, a mode in which browsers do not run scripts and do not load anything the file refers to. The markup is inspected with an inert parser and is never inserted into the page as live content.",
      "This means that opening a file here cannot make your browser contact a third party on that file's behalf. The \"Strip scripts and external references\" option, on by default, also removes that content from the files you download.",
    ],
  },
  {
    title: "Clipboard access",
    body: ["Pasting with Ctrl+V or ⌘V only hands SVGSmith what you paste. Copy buttons write to the clipboard when you press them. The clipboard is never read in the background."],
  },
  {
    title: "Data we collect",
    body: [
      "SVGSmith does not collect, store or transmit your files, their names, their contents, or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your files.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded by the application. Optimisation uses the open-source SVGO library and ZIP files are written with fflate; both are bundled with the site and run locally.",
      "“Send to” hands a file to another Loadout app that you choose. That app runs in your browser as well, and the file travels from tab to tab without a server.",
    ],
  },
  {
    title: "Working offline",
    body: ["After your first visit you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere."],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function Privacy() {
  return (
    <div className="privacy">
      <div className="faq-side">
        <h1>Privacy policy</h1>
        <p className="privacy-lead">SVGSmith has no backend: it cannot see, store or share your SVGs.</p>
        <section className="privacy-kept" aria-labelledby="kept-title">
          <h2 id="kept-title">In this browser right now</h2>
          <KeptWork />
        </section>
      </div>
      <div className="faq-list">
        <section>
          {sections.map(({ title, body }) => (
            <article key={title}>
              <h2>{title}</h2>
              {body.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {title === "Settings and cookies" ? <DesignNote /> : null}
            </article>
          ))}
          <p className="note">Last updated: December 23, 2026</p>
        </section>
      </div>
    </div>
  );
}
