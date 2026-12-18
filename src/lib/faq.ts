export const faqs: { q: string; a: string }[] = [
  {
    q: "Is SVGSmith really free?",
    a: "Yes. SVGSmith is free to use with no account, no watermark, no daily limit and no cap on the number of files. There are no paid tiers and no ads.",
  },
  {
    q: "Are my SVG files uploaded to a server?",
    a: "No. Files are read, optimised and converted by your own browser. Nothing is sent to a server, stored in a database or shared with anyone. Once the page has loaded you can go offline and keep working.",
  },
  {
    q: "What does the optimiser actually do?",
    a: "It runs SVGO, the open-source optimiser most build tools use, inside your browser. SVGO removes editor metadata, comments and unused definitions, shortens numbers and colours, merges and rewrites paths, and collapses redundant groups. Files exported from design tools typically shrink by 30 to 80 percent.",
  },
  {
    q: "Can optimising break my SVG?",
    a: "It can, which is why SVGSmith checks. After every change it renders the original and the optimised file and compares them pixel by pixel. If they differ noticeably you get a warning, and the Difference view marks the changed pixels in magenta. The usual causes are a precision that is too low for a small icon, or an aggressive plugin such as removing the viewBox.",
  },
  {
    q: "What is the difference between the safe and aggressive plugins?",
    a: "Safe plugins only tidy the markup: they remove comments, metadata, editor data and default values, and shorten numbers and colours. They do not redraw anything. Aggressive plugins rewrite geometry and structure: they convert shapes to paths, merge paths, collapse groups, move attributes and shorten IDs. They save the most, and they are the ones that can change the picture or break CSS and scripts that target particular elements.",
  },
  {
    q: "Is it safe to open an SVG I do not trust?",
    a: "Yes. An SVG can contain scripts, event handlers and links to outside files. SVGSmith only ever displays a file through an image element, where browsers refuse to run scripts or load anything external, and it reads the markup with an inert parser. The \"Strip scripts and external references\" option, on by default, also removes that content from the file you download, so it is safe to use elsewhere.",
  },
  {
    q: "What exactly does \"Strip scripts and external references\" remove?",
    a: "Script elements and embedded documents (iframe, object, embed and similar), every event handler attribute such as onload and onclick, javascript: links, images and <use> targets that point outside the file, CSS @import rules and url() values that are not local, DOCTYPE entity declarations and stylesheet processing instructions. Bitmap images embedded as data, references to IDs inside the file and ordinary web links are kept.",
  },
  {
    q: "Should I keep the viewBox?",
    a: "Almost always, yes. The viewBox is what lets an SVG scale to any size with CSS. SVGSmith keeps it by default. Removing width and height instead is often what you want for the web: the image then fills whatever box you give it.",
  },
  {
    q: "Which formats can I convert an SVG to?",
    a: "PNG, JPEG and WebP at 1× to 8× or any custom pixel size, with a transparent or coloured background; a favicon set of PNGs in the standard sizes; a React component as JSX or TSX; a CSS background-image rule; an <img> tag; and a plain data URI, either URL-encoded or base64.",
  },
  {
    q: "How does the React component export work?",
    a: "The optimised markup is rewritten as JSX: attributes such as stroke-width become strokeWidth, class becomes className, inline styles become objects, and editor-only attributes are dropped. You can choose TSX or JSX, pass props through to the svg element, replace fills and strokes with currentColor so the icon follows the text colour, and size it with the font using 1em.",
  },
  {
    q: "What can the edit tools change?",
    a: "They list every colour the file uses and let you swap any of them, switch fills and strokes to currentColor, crop the viewBox to the artwork or add padding around it, flip and rotate the drawing, and scale or set every stroke width at once. Each edit can be undone, and you can always edit the code directly.",
  },
  {
    q: "Can I optimise many files at once?",
    a: "Yes. Drop in as many SVG files as you like. One set of options applies to all of them, each file shows its own saving and pixel check, and \"Download all as ZIP\" gives you the optimised files with a CSV summary of the savings.",
  },
  {
    q: "Why is the gzipped size shown as well?",
    a: "Web servers compress SVG before sending it, so the gzipped size is what your visitors actually download. Some optimisations shrink the raw file a lot but the gzipped file only a little, and seeing both numbers helps you judge whether a risky option is worth it.",
  },
  {
    q: "Are my settings remembered?",
    a: "Yes. Your optimisation options are saved in your browser's local storage and restored on your next visit. They never leave your device, and \"Reset all settings\" clears them. Your files are never saved: closing the tab discards them.",
  },
];
