export const kinds = {
  nav: "Navigation",
  hero: "Hero",
  features: "Features",
  text: "Text & image",
  gallery: "Gallery",
  listing: "Store listing",
  video: "Video",
  faq: "FAQ",
  reviews: "Reviews",
  store: "Play updates",
  pricing: "Pricing",
  contact: "Contact",
  feedback: "Feedback",
  newsletter: "Newsletter",
  account: "Sign in",
  post: "Article",
  social: "Social links",
  custom: "Custom design",
  footer: "Footer",
};
export const styles = [
  "Signature",
  "Minimal",
  "Editorial",
  "Playful",
  "Glass",
  "Bold",
];
export const productLink = (a) =>
  a.link ||
  (a.pkg ? "https://play.google.com/store/apps/details?id=" + a.pkg : "");
export const uid = () => crypto.randomUUID().slice(0, 12);
export function block(type, a = {}) {
  const defaults = {
    nav: {
      title: a.name || "Your app",
      label: "Explore features",
      link: "#features",
    },
    hero: {
      title: a.headline || a.name || "Make it yours",
      text: a.summary || "",
      label: a.action || (a.pkg ? "Get it on Google Play" : "Explore features"),
      link: productLink(a) || "#features",
      image: a.shots?.[0] || "",
    },
    features: {
      title: "Features",
      text: a.features?.join("\n") || "Add your first feature",
    },
    text: {
      title: "Your story",
      text: "Tell visitors what makes this app different.",
      image: "",
      label: "",
      link: "",
    },
    gallery: { title: "Take a closer look" },
    video: { title: "See how it works", link: "", poster: "" },
    listing: {
      title: a.name || "Your product",
      text: a.facts || "",
      label: a.action || (a.pkg ? "Get it on Google Play" : ""),
      link: productLink(a),
    },
    faq: {
      title: "Frequently asked questions",
      text: "How do I get started? | Open the app and follow the setup steps.",
    },
    reviews: { title: "What people say", text: "" },
    store: { title: "On Google Play" },
    pricing: { title: "Plans", text: "", label: "Choose plan", link: "" },
    contact: { title: "Get in touch", label: "Send message" },
    feedback: { title: "Share feedback", label: "Send feedback" },
    newsletter: { title: "Stay up to date", label: "Subscribe" },
    account: { title: "Your account", label: "Email me a sign-in link" },
    post: { title: "Latest news", text: "Write your article here.", image: "" },
    social: { title: "Find us online" },
    custom: { html: "<h2>Design your own section</h2>", css: "", js: "" },
    footer: { title: "© " + (a.name || "Your app") },
  };
  return { id: uid(), type, ...defaults[type] };
}
export function init(a) {
  if (a.design?.pages?.length) return a.design;
  return {
    style: "Signature",
    font: "Sans",
    radius: 18,
    social: [],
    pages: [
      {
        id: "home",
        name: "Home",
        slug: "",
        blocks: [
          "nav",
          "hero",
          ...(!a.source || a.features?.length ? ["features"] : []),
          ...(a.shots?.length > 1 && !a.facts ? ["gallery"] : []),
          ...(a.facts ? ["listing"] : []),
          "footer",
        ].map((t) => block(t, a)),
      },
    ],
  };
}
export function normalize(a) {
  const d = init(a);
  if (!Array.isArray(d.pages) || d.pages.length > 50)
    throw Error("Use up to 50 pages per website");
  const seen = new Set();
  for (const [i, p] of d.pages.entries()) {
    if (i === 0) p.slug = "";
    if ((i && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) || seen.has(p.slug))
      throw Error(
        "Choose a unique page address using letters, numbers and hyphens",
      );
    seen.add(p.slug);
    if (!Array.isArray(p.blocks) || p.blocks.length > 80)
      throw Error("Check your section list");
    for (const b of p.blocks) {
      if (!Object.hasOwn(kinds, b.type) || !/^[a-z0-9-]+$/i.test(b.id))
        throw Error("Invalid section");
    }
  }
  return d;
}
