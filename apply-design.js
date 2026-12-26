import { block, kinds, styles } from "./design.js";
// Turn an AI reply into a new draft. The previous draft is never changed.
export function applyDesign(a, page, x, { sanitize, prompt, provider }) {
  const d = a.design;
  const fill = (s) =>
    String(s)
      .replaceAll("{{icon}}", a.icon)
      .replace(/\{\{image(\d+)\}\}/g, (_, n) => a.shots[n] || "");
  const styling = (s) =>
    fill(s)
      .replace(/@import[^;]*;?/gi, "")
      .replace(
        /url\(\s*['"]?(?!data:image\/|#|https:\/\/play-lh\.googleusercontent\.com\/)[^)]*\)/gi,
        "none",
      );
  const freeform = !!(x.fresh || page.freeform);
  const blocks = (x.blocks || [])
    .map((y) => {
      if (y?.type === "keep") return page.blocks.find((b) => b.id === y.id);
      if (!y || !Object.hasOwn(kinds, y.type)) return;
      const prior = page.blocks.find((b) => b.id === y.id && b.type === y.type);
      const out = { ...block(y.type, a), ...prior };
      for (const k of [
        "name",
        "title",
        "text",
        "image",
        "link",
        "label",
        "layout",
        "motion",
        "bg",
        "ink",
      ])
        if (typeof y[k] === "string") out[k] = fill(y[k]);
      if (typeof y.css === "string") out.css = styling(y.css);
      if (y.type === "custom" && typeof y.html === "string") {
        const html = sanitize(fill(y.html));
        if (html !== prior?.html) {
          out.html = html;
          delete out.js;
        }
      }
      if (typeof y.pad === "number") out.pad = y.pad;
      return out;
    })
    .filter(Boolean);
  if (!blocks.length) throw Error("The AI returned no usable sections.");
  const next = {
    ...page,
    blocks,
    seo: typeof x.seo === "string" ? x.seo : page.seo,
    description:
      typeof x.description === "string" ? x.description : page.description,
  };
  if (freeform) {
    next.freeform = true;
    if (typeof x.css === "string") next.css = styling(x.css);
    if (x.concept) next.concept = String(x.concept).slice(0, 300);
  }
  const theme = freeform
    ? {}
    : {
        style: styles.includes(x.style) ? x.style : d.style,
        font: ["Sans", "Serif", "Mono"].includes(x.font) ? x.font : d.font,
        css: typeof x.css === "string" ? styling(x.css) : d.css,
      };
  return {
    ...a,
    dark: !freeform && typeof x.dark === "boolean" ? x.dark : a.dark,
    color: !freeform && /^#[\da-f]{6}$/i.test(x.color) ? x.color : a.color,
    design: {
      ...d,
      ...theme,
      ...(x.fresh
        ? {
            ideas: [
              ...(d.ideas || []),
              { lens: x.lens, concept: next.concept || "" },
            ].slice(-6),
          }
        : {}),
      conversation: [
        ...(d.conversation || []),
        {
          prompt: prompt || "Design this page",
          page: page.name,
          provider,
          reply:
            typeof x.reply === "string"
              ? x.reply
              : "Updated " + blocks.length + " sections in the preview.",
        },
      ].slice(-20),
      pages: d.pages.map((y) => (y === page ? next : y)),
    },
  };
}
