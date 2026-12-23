export type Question = {
  id: string;
  q: string;
  a: string;
  /** Something real below the answer: measured weights, or a drawing that was rounded too far. */
  proof?: "weights" | "rounding";
};

export const faq: { id: string; title: string; questions: Question[] }[] = [
  {
    id: "optimising",
    title: "Making files smaller",
    questions: [
      {
        id: "smaller",
        q: "How much smaller does a file get?",
        a: "That depends on what the drawing program left in it. These are the samples that come with SVGSmith, weighed with the balanced preset.",
        proof: "weights",
      },
      {
        id: "steps",
        q: "What does the optimiser actually do?",
        a: "It runs SVGO, an open-source optimiser that many build tools use too, inside your browser. SVGO removes editor metadata, comments and unused definitions, shortens numbers and colours, merges and rewrites paths, and collapses redundant groups. SVGSmith weighs the file after every step and shows what each of them took off, so you can switch off those that are not worth it.",
      },
      {
        id: "break",
        q: "Can optimising break my SVG?",
        a: "It can, which is why SVGSmith checks. After every change it renders the original and the optimised file and compares them pixel by pixel. If they differ noticeably you get a warning, and the Difference view marks the changed pixels in magenta. The usual causes are too few decimals for a small icon, or a step that rewrites more of the structure. “Find the cause” looks for it and switches it off.",
        proof: "rounding",
      },
      {
        id: "animated",
        q: "Do animations survive?",
        a: "Yes. SVGO looks at the first moment of a drawing only, and would throw away whatever fades in later. For an animated file SVGSmith leaves out the steps that rebuild shapes or drop hidden ones, and tells you which. The pixel check cannot watch a film, though: it compares the drawing at rest, so look at the animation once yourself before you use the file.",
      },
      {
        id: "presets",
        q: "What is the difference between the presets?",
        a: "Safe only cleans up what cannot change the picture and keeps IDs, titles and structure. Balanced is the default set of SVGO and rounds to three decimals. Aggressive rounds to two and rewrites more of the structure. Whichever you choose, every step still has its own switch.",
      },
      {
        id: "viewbox",
        q: "Should I keep the viewBox?",
        a: "Almost always, yes. The viewBox is what lets an SVG scale to any size with CSS. SVGSmith keeps it by default. Removing width and height instead is often what you want for the web: the image then fills whatever box you give it.",
      },
      {
        id: "gzip",
        q: "Why is the gzipped size shown as well?",
        a: "Most web servers compress an SVG before they send it. The gzipped size is about what a visitor then downloads. Some optimisations shrink the raw file a lot but the gzipped file only a little, and seeing both numbers helps you judge whether a risky option is worth it.",
      },
      {
        id: "many",
        q: "Can I optimise many files at once?",
        a: "Yes. Drop in as many SVG files as you like. One set of options applies to all of them, each file shows its own saving and pixel check, and \"Download all as ZIP\" gives you the optimised files with a CSV summary of the savings.",
      },
    ],
  },
  {
    id: "editing",
    title: "Editing",
    questions: [
      {
        id: "points",
        q: "How do I change a drawing by its points?",
        a: "Drag any square, or one of the round handles that bend the line. Click a shape to see only its own points, and click a point to type its exact position, to add another one after it or to delete it. With the keyboard, Page Up and Page Down choose a point and the arrow keys move it. Text, bitmap images and copies made with <use> have no points of their own and are edited in the code.",
      },
      {
        id: "tools",
        q: "What can the edit tools change?",
        a: "They list every colour of the picture and let you swap any of them, switch fills and strokes to currentColor, crop the viewBox to the artwork or add padding around it, flip and rotate the drawing, and scale or set every stroke width at once. Each edit can be undone, and you can always edit the code directly.",
      },
      {
        id: "set",
        q: "What does SVGSmith compare in a set of icons?",
        a: "The viewBox, the width of the lines, the shape of their ends and corners, the colours, and how much of its box each icon fills. What most of the files have in common counts as the rule. Every file that differs is named, and one click brings it into line.",
      },
      {
        id: "names",
        q: "How do I describe a picture for screen readers?",
        a: "In the Edit drawer, give it a title that says what it shows, and a description if there is more to explain. Both are written into the file where screen readers look for them. A picture that is only decoration can be hidden from them in the same place.",
      },
    ],
  },
  {
    id: "exporting",
    title: "Exporting",
    questions: [
      {
        id: "formats",
        q: "Which formats can I convert an SVG to?",
        a: "PNG, JPEG and WebP at 1× to 8× or any custom pixel size, with a transparent or coloured background; a favicon set of PNGs in the standard sizes; a component for React, Vue or Svelte; an Android VectorDrawable; a CSS background-image rule; an <img> tag; and a plain data URI, either URL-encoded or base64.",
      },
      {
        id: "sprite",
        q: "How do I join icons into one sprite?",
        a: "Open the files together and choose “All files as a set”. Every icon becomes a <symbol> whose id is made from its file name, and next to the sheet you find the lines that put one of them on your page. Saved as a file, the sprite is fetched once for all icons. Pasted into the page, it needs no request at all.",
      },
      {
        id: "react",
        q: "How does the React component export work?",
        a: "The optimised markup is rewritten as JSX: attributes such as stroke-width become strokeWidth, class becomes className, inline styles become objects, and editor-only attributes are dropped. You can choose TSX or JSX, pass props through to the svg element, replace fills and strokes with currentColor so the icon follows the text colour, and size it with the font using 1em.",
      },
      {
        id: "android",
        q: "What gets lost in an Android VectorDrawable?",
        a: "The format knows paths, groups, fills, strokes, opacity, clipping and gradients. Text, bitmap images, filters, masks and patterns have no place in it. SVGSmith leaves them out and names each kind that is missing, so you find out before you build the app.",
      },
    ],
  },
  {
    id: "files",
    title: "Your files",
    questions: [
      {
        id: "upload",
        q: "Are my SVG files uploaded to a server?",
        a: "No. Files are read, optimised and converted by your own browser. Nothing is sent to a server or shared with anyone. After your first visit it also works without a connection.",
      },
      {
        id: "kept",
        q: "Are my files and settings kept?",
        a: "Yes, in this browser and nowhere else. When you come back, your files, your edits and your settings are as you left them. “Remove all” in the Files drawer or “Clear saved work” on the privacy page takes them out of the browser again. The files on your device are never changed.",
      },
      {
        id: "untrusted",
        q: "Is it safe to open an SVG I do not trust?",
        a: "Yes. An SVG can contain scripts, event handlers and links to outside files. SVGSmith only ever displays a file through an image element, where browsers refuse to run scripts or load anything external, and it reads the markup with an inert parser. The \"Strip scripts and external references\" option, on by default, also removes that content from the file you download.",
      },
      {
        id: "stripped",
        q: "What exactly does \"Strip scripts and external references\" remove?",
        a: "Script elements and embedded documents (iframe, object, embed and similar), every event handler attribute such as onload and onclick, javascript: links, images and <use> targets that point outside the file, CSS @import rules and url() values that are not local, and style sheets and DOCTYPE entities that come from other files. Bitmap images embedded as data, references to IDs inside the file and ordinary web links are kept.",
      },
      {
        id: "free",
        q: "Is SVGSmith really free?",
        a: "Yes. SVGSmith is free to use with no account, no watermark, no daily limit and no cap on the number of files. There are no paid tiers and no ads.",
      },
    ],
  },
];
