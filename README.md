# SVGSmith

**Live site: [svgsmith.deadlymind.com](https://svgsmith.deadlymind.com)**

A free SVG optimizer, viewer and converter that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: files are read, optimised, compared and converted on the user's device.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/svgsmith/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Add SVGs**: paste markup or a copied file anywhere on the page, drag and drop, or browse. Add as many files as you like; each one is up to 12 MB.
- **Optimise** with the browser build of [SVGO](https://github.com/svg/svgo)
  - 46 individual plugins with a plain-language explanation each, grouped into *Keep or remove* (viewBox, size, IDs, title, description, comments, metadata), *Safe* and *Aggressive*
  - Three presets: Safe, Balanced (SVGO's default set) and Aggressive
  - Number precision slider (0 to 8 decimals), multipass, prettify or minify
  - Original and optimised size, raw and gzipped, with the percentage saved
  - Settings are remembered on the device
- **Compare**: a before/after slider, side by side, or a difference view that paints changed pixels. Light, dark and checkerboard backgrounds. Zoom with the wheel or the buttons, drag to pan, or use the keyboard (arrow keys, `+`, `-`, `0` to fit, `1` for 100%).
- **Pixel check**: both versions are drawn and compared, and a warning appears when the optimised image no longer looks the same. The file list marks every file that changed.
- **Code view**: syntax-coloured source that you can edit, with a live preview, line numbers, and the line and column of the error when the markup is invalid. The preview keeps showing the last valid version. A second tab shows the optimised output.
- **Convert**
  - PNG, JPEG or WebP at 1× to 8× or a custom size, with a transparent or coloured background
  - Favicon PNG set (16 to 512 px, including the Apple touch icon and the manifest icons) as a ZIP with the HTML tags to paste
  - React component as JSX or TSX, with options for `currentColor`, `{...props}` and `1em` sizing
  - CSS `background-image` and `<img>` data URIs, URL-encoded or base64
- **Edit helpers**: list every colour in the file and replace it, switch fills and strokes to `currentColor`, crop the `viewBox` to the drawing, add padding, flip and rotate, and scale or set stroke widths across the file. Every edit can be undone (60 steps per file).
- **Safety**: an uploaded SVG is treated as untrusted. See [Safety](#safety).
- **Batch**: one group of settings is applied to every file. Download them all as a ZIP that includes `savings-summary.csv`.
- **Samples**: three SVGs drawn for this project, saved with typical editor clutter, plus one file that contains a script, event handlers and remote references to show the clean-up.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · SVGO · fflate · Lucide icons · next-themes · Sonner

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/optimize/?sample=1 to load the samples.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/`                                   |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm run check`     | Runs lint, type check and build together                             |

`node scripts/make-assets.mjs` regenerates the sample SVGs in `public/samples/` and the Open Graph image. You only need it if you change the artwork.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://svgsmith.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/optimize/` maps to `/optimize/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/svgsmith`, add `basePath: "/svgsmith"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute paths in `src/app/manifest.ts`, the sample paths in `src/lib/svg/samples.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

### Security headers

`public/_headers` sets a Content Security Policy, `X-Content-Type-Options` and `Referrer-Policy`. Netlify and Cloudflare Pages read that file. On other hosts, send the same headers from your server or CDN configuration. The app works without them; they add a second layer, so that even a mistake in the app could not send data to another origin. The policy allows inline scripts and styles because the static export of Next.js relies on them.

### Building on Windows

Next.js 16.5 writes the per-page prefetch files of a static export with Windows path separators, which breaks client-side navigation (the next page stays empty). `scripts/fix-export.mjs` runs automatically after `npm run build` and renames those files. It does nothing on macOS and Linux, where the export is already correct.

## Project structure

```
src/
  app/
    (site)/               Landing page, workspace (/optimize), FAQ and privacy
    layout.tsx            Root layout, metadata, fonts, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    tool/                 Workspace: file list, compare viewer, code editor,
                          optimise, edit and export panels
    landing/              Landing page dropzone
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    svg/
      parse.ts            Parsing with DOMParser, error positions, dimensions
      sanitize.ts         Removes scripts, event handlers and external references
      plugins.ts          SVGO plugin catalogue, presets and saved settings
      optimize.ts         The pipeline: parse, clean up, SVGO, measure (raw and gzip)
      raster.ts           Drawing to canvas, pixel comparison, content bounds
      edit.ts             Colours, currentColor, viewBox, flip, rotate, stroke width
      convert.ts          Data URIs, CSS, <img> and React component output
      highlight.ts        Syntax colouring for SVG and JSX
      download.ts         Downloads, ZIP files and clipboard
      samples.ts          Bundled samples
    faq.ts, site.ts, format.ts
public/
  samples/                Sample SVGs
  og.png                  Open Graph image
  _headers                Security headers for hosts that read this file
scripts/
  fix-export.mjs          Post-build fix for static exports made on Windows
  make-assets.mjs         Generates the samples and the Open Graph image
```

Each file keeps its source text plus undo and redo stacks. Whenever the source or the settings change, the pipeline in `optimize.ts` runs again for the affected files and the pixel check follows.

## Safety

SVG is a document format that can carry scripts, so SVGSmith never lets an opened file run:

- Previews, thumbnails and exports draw the SVG through an `<img>` element with a `data:` URL. In that mode browsers do not run scripts or event handlers and do not load anything the file refers to. Markup from a file is never inserted into the page.
- Files are inspected and edited with `DOMParser`, which builds a document that is not rendered and does not run anything.
- The code view prints the markup as escaped text.
- *Strip scripts and external references* is on by default. It removes `<script>`, `<iframe>`, `<object>`, `<embed>`, `<audio>`, `<video>`, `<form>` and similar elements, `on…` event handler attributes, `javascript:` links, remote `href`, `src` and `srcset` values, external `<use>` targets, CSS `@import` and remote `url()` values, animations that rewrite links, processing instructions and the DOCTYPE. Links inside the file (`#id`), embedded raster images (`data:image/png` and similar) and ordinary `http`, `https`, `mailto` and `tel` links on `<a>` elements are kept. The workspace shows what was removed.
- If you switch the clean-up off, the preview stays just as safe, but the file you download keeps its scripts and references. The workspace says so.
- Optimised SVGs are downloaded as generic files, so a browser saves them instead of opening them as a page of the site.

The clean-up is a filter for the known ways an SVG can run code or load remote content. It is not a security guarantee: if you publish SVGs uploaded by other people, also serve them with a restrictive Content Security Policy or from a separate domain.

## Privacy

Nothing a user opens is sent anywhere. The app is static HTML, CSS and JavaScript. Files are read with the browser File API, and downloads are generated on the device. Two things are saved, both in `localStorage`: the optimiser settings and the light or dark theme preference.

## Limitations

- SVGO runs on the main thread, so a file of several megabytes can freeze the page for a moment. Files over 12 MB are refused.
- The pixel check draws both versions at 320 px on the longest side. It reports *different* when at least 0.5% of pixels change or the proportions change, and *minor differences* from 0.05%. Very small details in large artwork can fall below what it can see, so look at the comparison yourself before you replace an important file.
- Previews use the browser's `<img>` rendering, so fonts that are not installed on the device fall back to a default font, and remote images inside an SVG are not shown. This is the same result you get when the SVG is used as an image on a website.
- The clean-up removes embedded SVG and HTML data URIs, because they can carry scripts, and the frames, media and remote images of HTML inside `<foreignObject>`. Artwork that depends on them changes, and the pixel check reports it.
- *Crop to content* measures the drawn pixels, so the new `viewBox` can be a fraction of a percent larger than the exact outline, and it includes filter effects such as shadows.
- Flip and rotate wrap the content in a group with a transform. They do not rewrite path data.
- Colour replacement covers attributes, inline styles and `<style>` blocks. Colours inside embedded raster images cannot be changed.
- The favicon export contains PNG files and the SVG. It does not create a `.ico` file; current browsers do not need one.
- Images are limited to 16,384 px on a side, which is the canvas limit of most browsers. WebP export needs a browser that can encode WebP, such as Chrome, Edge or Firefox. Other browsers show a message instead of saving a file in another format.
- `npm audit` reports moderate advisories for `css-what` and `css-select`, which SVGO uses to read `<style>` selectors. They describe crashes on deeply nested selectors and selector text that is passed through unescaped. Here a crafted file can at most make the optimisation of that file fail in the user's own tab, where the error is caught and shown. No fixed version is available for SVGO 4 yet.
