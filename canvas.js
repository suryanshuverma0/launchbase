import { escape as e } from "./site.js";
import { init, productLink } from "./design.js";
const color = (v, f) => (/^#[\da-f]{6}$/i.test(v) ? v : f);
const href = (s) =>
  /^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(s || "") ? e(s) : "#";
const media = (s) =>
  /^data:image\/(jpeg|png|webp);base64,/i.test(s) ? e(s) : href(s);
const lines = (s) =>
  String(s || "")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
const js = (x) => JSON.stringify(x).replaceAll("<", "\\u003c");
function editor() {
  const parentSend = (obj) =>
    parent.postMessage({ launchbase: true, ...obj }, "*");
  addEventListener("scroll", () => parentSend({ scrollTop: scrollY }));
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-block]");
    if (!b) return;
    if (ev.target.closest("a,button")) ev.preventDefault();
    parentSend({ select: b.dataset.block });
  });
  document.addEventListener("dblclick", (ev) => {
    const custom = ev.target.closest("[data-fragment]");
    if (
      custom &&
      ev.target.childElementCount === 0 &&
      ev.target.textContent?.trim()
    ) {
      const node = ev.target;
      node.contentEditable = "plaintext-only";
      node.focus();
      node.onblur = () => {
        node.removeAttribute("contenteditable");
        parentSend({
          change: custom.closest("[data-block]").dataset.block,
          key: "html",
          value: custom.innerHTML,
        });
      };
      return;
    }
    const field = ev.target.closest("[data-field]");
    if (!field) return;
    field.contentEditable = "plaintext-only";
    field.focus();
    field.onblur = () => {
      field.contentEditable = "false";
      parentSend({
        change: field.closest("[data-block]").dataset.block,
        key: field.dataset.field,
        value: field.innerText,
      });
    };
  });
  addEventListener("message", ({ data }) => {
    if (!data?.focusBlock) return;
    if (data.restoreScroll)
      scrollTo({ top: data.restoreScroll, behavior: "instant" });
    for (const b of document.querySelectorAll("[data-block]")) {
      b.classList.toggle("chosen", b.dataset.block === data.focusBlock);
      if (data.scroll && b.classList.contains("chosen"))
        b.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });
}
function client(config) {
  const { id, base, key, local, slug, revision } = config;
  const rpc = async (name, body) => {
    const r = await fetch(
      base + (local ? "/public/" : "/rest/v1/rpc/portfolio_") + name,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { apikey: key } : {}),
        },
        body: JSON.stringify({ site: id, ...body }),
      },
    );
    if (!r.ok) throw Error("Unavailable");
    return r.json();
  };
  let auth;
  for (const form of document.querySelectorAll("form[data-kind]")) {
    const kind = form.dataset.kind,
      out = form.querySelector("output"),
      button = form.querySelector("button");
    if (kind === "account" && key) {
      import("https://esm.sh/@supabase/supabase-js@2")
        .then(async ({ createClient }) => {
          auth = createClient(base, key).auth;
          const { data } = await auth.getSession();
          if (data.session) {
            out.textContent = "Signed in as " + data.session.user.email;
            form.querySelector("input").remove();
            button.textContent = "Sign out";
          }
        })
        .catch(() => (out.textContent = "Sign-in unavailable"));
    }
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      button.disabled = true;
      try {
        const { email, message, company } = Object.fromEntries(
          new FormData(form),
        );
        if (kind === "account") {
          if (!auth) {
            out.textContent =
              "Connect Supabase Auth on a published site to enable sign-in.";
            return;
          }
          if (!email) {
            await auth.signOut();
            location.reload();
            return;
          }
          const { error } = await auth.signInWithOtp({
            email,
            options: { emailRedirectTo: location.origin + location.pathname },
          });
          if (error) throw error;
          out.textContent = "Check your inbox for a sign-in link.";
        } else {
          if (!base) {
            out.textContent = "The site owner has not connected a database.";
            return;
          }
          if (!company)
            await rpc("submit", { kind, email, body: message || "" });
          form.reset();
          out.textContent =
            kind === "newsletter"
              ? "You’re on the list."
              : "Thanks, your message was sent.";
        }
      } catch {
        out.textContent = "Could not send. Please try again.";
      } finally {
        button.disabled = false;
      }
    };
  }
  if (base) {
    async function check() {
      if (document.hidden) return;
      try {
        const x = await rpc("live", { page: slug, known: revision || "" });
        if (x?.store)
          for (const box of document.querySelectorAll("[data-store]")) {
            const info = x.store;
            box.textContent = [
              info.rating && info.rating + " ★",
              info.version && "Version " + info.version,
              info.notes,
            ]
              .filter(Boolean)
              .join(" · ");
          }
        if (Array.isArray(x?.store?.reviews))
          for (const grid of document.querySelectorAll("[data-reviews]")) {
            grid.replaceChildren(
              ...x.store.reviews.map((r) => {
                const card = document.createElement("article");
                card.textContent = r.score + " ★ " + r.text;
                return card;
              }),
            );
          }
        if (
          x?.revision &&
          x.revision !== revision &&
          !document.querySelector("form:focus-within")
        ) {
          if (local) location.reload();
          else if (x.html) {
            document.open();
            document.write(x.html);
            document.close();
          }
        }
      } catch {}
    }
    if (!local) check();
    setInterval(check, 30000);
  }
}
// Styles for the ready-made sections. AI-designed pages scope them to .preset.
const preset = `nav,nav div,footer,footer div,.buttons,nav strong{display:flex;align-items:center;flex-wrap:wrap;gap:1.2em}nav,footer{justify-content:space-between}nav strong{font-size:1.45em;letter-spacing:-.05em;gap:.5em}nav img{width:1.85em;border-radius:26%}.nav,.footer{border-bottom:1px solid #8883}nav div,footer{font-size:.94em}a{color:inherit;text-decoration:none;font-weight:550}a:hover,button:hover{filter:brightness(1.2);text-decoration:underline}
h1,h2{font-size:clamp(2.7em,6.4vw,5em);letter-spacing:-.06em;line-height:1.04;margin:0 0 .38em;text-wrap:balance}h2{font-size:clamp(1.9em,4vw,3em);margin-bottom:.8em}p{font-size:1.23em;opacity:.78;line-height:1.6;white-space:pre-line;max-width:58ch;margin:0 0 1.6em}.split{display:grid;grid-template-columns:1.25fr 1fr;align-items:center;gap:6%}.solo,.center .split{display:block;text-align:center;max-width:830px;margin:auto}.solo p,.center p{margin-inline:auto}.solo .buttons,.center .buttons{justify-content:center}.center{text-align:center}.center figure{margin-top:36px}.reverse figure{order:-1}.reverse .split:not(.solo){grid-template-columns:1fr 1.25fr}
figure{margin:0;position:relative;isolation:isolate;display:grid;place-items:center}figure:before{content:'';position:absolute;inset:-8% -4%;z-index:-1;background:radial-gradient(ellipse,color-mix(in srgb,var(--accent) 53%,transparent),transparent 68%)}figure img{max-height:520px;max-width:100%;border:6px solid #8884;border-radius:calc(var(--radius) * 1.7);box-shadow:0 24px 55px #0003}
.cta{border:0;cursor:pointer;display:inline-flex;align-items:center;gap:13px;padding:1em 1.35em;background:var(--accent);color:white;font:bold 1em system-ui;border-radius:calc(var(--radius)*.72);text-decoration:none}.grid,.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:1em;margin-bottom:20px}article{padding:1.7em;background:color-mix(in srgb,var(--accent) 10%,transparent);border-radius:var(--radius);line-height:1.6;font-size:1.15em}article b{display:block;margin-bottom:1em;color:color-mix(in srgb,var(--accent),currentColor)}.listTop{display:flex;align-items:center;flex-wrap:wrap;gap:22px;margin-bottom:26px}.listTop>img{width:92px;height:92px;border-radius:22%;object-fit:cover}.listTop>div{flex:1 1 260px}.listTop h2{margin:0 0 .15em;font-size:clamp(1.6em,3vw,2.2em)}.listTop p{margin:0;font-size:1.05em}dl{display:flex;overflow-x:auto;gap:0;margin:0 0 26px;border-block:1px solid #8884}dl div{flex:1 0 auto;padding:15px 22px;text-align:center;border-right:1px solid #8883}dl div:last-child{border:0}dt{font-size:.8em;opacity:.7;margin-bottom:5px}dd{margin:0;font-weight:650}.shots{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:12px;margin-bottom:22px}.shots img{height:390px;max-width:86vw;width:auto;object-fit:contain;border-radius:var(--radius);scroll-snap-align:start}h3{margin:0 0 .4em}.gallery img{width:100%;border-radius:var(--radius)}video{display:block;width:100%;max-height:78vh;border-radius:var(--radius);background:#0d1020}summary{cursor:pointer;font-weight:bold}details{border-bottom:1px solid #8884;padding:20px 0}details p{margin:15px 0}form{display:grid;gap:14px;max-width:550px}input,textarea{padding:15px;border-radius:10px;background:#8881;color:inherit;border:1px solid #8887;font:inherit}textarea{min-height:120px}form button{justify-self:start}
.Editorial h1,.Editorial h2{font-family:Georgia,serif;font-weight:400;letter-spacing:-.04em}.Minimal figure:before{display:none}.Minimal article{border-top:1px solid #8886;border-radius:0;background:transparent}.Bold h1,.Bold h2{text-transform:uppercase;font-weight:950}.Bold .cta,.Bold article{border-radius:0}.Glass{background-image:radial-gradient(circle at 12% 16%,color-mix(in srgb,var(--accent) 24%,transparent),transparent 34%)}.Glass article{border:1px solid #8885;backdrop-filter:blur(20px)}.Playful .cta{border-radius:99px}.Playful figure img{transform:rotate(5deg)}.Playful article{box-shadow:4px 5px var(--accent);border:2px solid var(--accent)}
@media(max-width:680px){.split,.reverse .split:not(.solo){display:flex;flex-direction:column;gap:32px}.wrap{padding-block:min(var(--pace),42px)}figure img{max-width:80vw;max-height:450px}nav,footer{font-size:.87em}nav div{gap:10px}.gallery{grid-template-columns:1fr 1fr}p{font-size:1.1em}}
@media(prefers-reduced-motion:no-preference){.rise .wrap{animation:rise .7s ease-out}.float figure img{animation:drift 4s ease-in-out infinite}.fade .wrap{animation:appear 1s ease-out}}`;
export function canvas(a, opts = {}) {
  const d = init(a),
    p = d.pages.find((x) => x.slug === (opts.slug || "")) || d.pages[0],
    editing = opts.edit;
  const dark = a.dark,
    accent = color(a.color, "#6055df"),
    style = d.style;
  const font =
    {
      Serif: "Georgia,serif",
      Mono: "monospace",
      Rounded: "ui-rounded,system-ui",
      Sans: "Inter,system-ui,sans-serif",
    }[d.font] || "system-ui";
  const link = (b) =>
    b.label && b.link
      ? '<a class="cta" data-event="' +
        (b.link.includes("play.google.com")
          ? "play"
          : b.link === "#features"
            ? "features"
            : "link") +
        '" href="' +
        href(b.link) +
        '"><span data-field="label">' +
        e(b.label) +
        "</span> <span>↗</span></a>"
      : "";
  const social = (d.social || [])
    .filter((s) => s.url)
    .map((s) => '<a href="' + href(s.url) + '">' + e(s.name) + "</a>")
    .join("");
  const navlinks = d.pages
    .filter((x) => x !== p && !x.unlisted)
    .map(
      (x) =>
        '<a href="' +
        e((opts.prefix || "/") + x.slug + (x.slug && !opts.local ? "/" : "")) +
        '">' +
        e(x.name) +
        "</a>",
    )
    .join("");
  const image = (src, alt) =>
    src ? '<img src="' + media(src) + '" alt="' + e(alt) + '">' : "";
  const rendered = p.blocks
    .filter((b) => !b.hidden)
    .map((b) => {
      const title = '<span data-field="title">' + e(b.title) + "</span>",
        h = b.title ? "<h2>" + title + "</h2>" : "",
        text = b.text ? '<p data-field="text">' + e(b.text) + "</p>" : "",
        items = lines(b.text);
      if (b.type === "reviews" && !items.length)
        items.push(
          ...(a.store?.reviews || []).map((r) => r.score + " ★ " + r.text),
        );
      let inner = "";
      switch (b.type) {
        case "nav":
          inner =
            "<nav><strong>" +
            image(a.icon, a.name) +
            title +
            "</strong><div>" +
            navlinks +
            (b.label
              ? '<a data-event="features" href="' +
                href(b.link) +
                '">' +
                e(b.label) +
                " ↓</a>"
              : "") +
            "</div></nav>";
          break;
        case "hero":
        case "text":
        case "post": {
          const tag = b.type === "hero" ? "h1" : "h2";
          inner =
            '<div class="split ' +
            (!b.image ? "solo" : "") +
            '"><div><' +
            tag +
            ">" +
            title +
            "</" +
            tag +
            ">" +
            text +
            '<div class="buttons">' +
            link(b) +
            (b.type === "hero" && d.apple
              ? '<a class="cta" href="' + href(d.apple) + '">App Store ↗</a>'
              : "") +
            "</div></div>" +
            (b.image ? "<figure>" + image(b.image, a.name) + "</figure>" : "") +
            "</div>";
          break;
        }
        case "features":
        case "reviews":
        case "pricing":
          inner =
            h +
            '<div class="grid"' +
            (b.type === "reviews" && !b.text ? " data-reviews" : "") +
            ">" +
            items
              .map(
                (s, i) =>
                  "<article><b>" +
                  (b.type === "features"
                    ? String(i + 1).padStart(2, "0")
                    : b.type === "reviews"
                      ? "“"
                      : "") +
                  "</b>" +
                  e(s) +
                  "</article>",
              )
              .join("") +
            "</div>" +
            link(b);
          break;
        case "faq":
          inner =
            h +
            items
              .map((s) => {
                const [q, ...rest] = s.split("|");
                return (
                  "<details><summary>" +
                  e(q) +
                  "</summary><p>" +
                  e(rest.join("|")) +
                  "</p></details>"
                );
              })
              .join("");
          break;
        case "gallery":
          inner =
            h +
            '<div class="gallery">' +
            (a.shots || [])
              .map((s, i) => image(s, a.name + " " + (i + 1)))
              .join("") +
            "</div>";
          break;
        case "video":
          inner =
            h +
            (b.link
              ? '<video controls playsinline preload="metadata"' +
                (b.poster ? ' poster="' + href(b.poster) + '"' : "") +
                ' src="' +
                href(b.link) +
                '"></video>'
              : "");
          break;
        case "listing":
          inner =
            '<div class="listTop">' +
            image(a.icon, a.name + " icon") +
            "<div>" +
            h +
            "<p>" +
            e(a.headline) +
            "</p></div>" +
            link(b) +
            "</div>" +
            (items.length
              ? "<dl>" +
                items
                  .map((s) => {
                    const [k, ...v] = s.split("|");
                    return (
                      "<div><dt>" +
                      e(k.trim()) +
                      "</dt><dd>" +
                      e(v.join("|").trim()) +
                      "</dd></div>"
                    );
                  })
                  .join("") +
                "</dl>"
              : "") +
            (a.shots?.length
              ? '<div class="shots" tabindex="0" role="group" aria-label="Screenshots">' +
                a.shots
                  .map((s, i) => image(s, a.name + " screenshot " + (i + 1)))
                  .join("") +
                "</div>"
              : "") +
            (a.store?.notes
              ? "<h3>What’s new</h3><p>" + e(a.store.notes) + "</p>"
              : "");
          break;
        case "social":
          inner = h + '<div class="buttons">' + social + "</div>";
          break;
        case "footer":
          inner =
            "<footer>" +
            title +
            "<div>" +
            navlinks +
            social +
            "</div></footer>";
          break;
        case "store":
          inner =
            h +
            "<p data-store>" +
            e(
              [
                a.store?.rating && a.store.rating + " ★",
                a.store?.version && "Version " + a.store.version,
                a.store?.notes,
              ]
                .filter(Boolean)
                .join(" · ") || "Store details unavailable",
            ) +
            "</p>";
          break;
        case "custom":
          inner =
            "<style>" +
            String(b.css || "").replace(/<\/style/gi, "") +
            "</style><div data-fragment>" +
            String(b.html || "") +
            "</div>" +
            (!editing && b.js
              ? "<script>" +
                String(b.js).replace(/<\/script/gi, "<\\/script") +
                "</script>"
              : "");
          break;
        default:
          inner =
            h +
            '<form data-kind="' +
            e(b.type) +
            '"><input type="email" name="email" required maxlength="254" placeholder="Email address" aria-label="Email address"><input tabindex="-1" autocomplete="off" hidden name="company">' +
            (["contact", "feedback"].includes(b.type)
              ? '<textarea name="message" required maxlength="4000" placeholder="Your message" aria-label="Your message"></textarea>'
              : "") +
            '<button class="cta">' +
            e(b.label) +
            '</button><output aria-live="polite"></output></form>';
      }
      const spacing = b.pad ?? (["nav", "footer"].includes(b.type) ? 24 : 60);
      return (
        '<section id="' +
        e(b.type) +
        '" data-block="' +
        e(b.id) +
        '" class="' +
        e(
          [
            b.type,
            b.layout,
            b.motion,
            p.freeform && (b.type === "custom" ? "free" : "preset"),
          ]
            .filter(Boolean)
            .join(" "),
        ) +
        '" style="--pace:' +
        Number(spacing) +
        "px;--size:" +
        (Number(b.size) || 100) +
        "%;background-color:" +
        color(b.bg, "transparent") +
        ";color:" +
        color(b.ink, "inherit") +
        '"><div class="wrap">' +
        inner +
        "</div></section>"
      );
    })
    .join("");
  const title =
    p.seo ||
    (p.slug ? p.name : a.name) + (a.headline ? " — " + a.headline : "");
  const canonical = opts.domain
    ? "https://" + opts.domain + "/" + p.slug + (p.slug ? "/" : "")
    : "";
  const description = p.description || a.summary;
  const metadata =
    (canonical
      ? '<link rel="canonical" href="' +
        e(canonical) +
        '"><meta property="og:url" content="' +
        e(canonical) +
        '">'
      : "") +
    '<meta property="og:description" content="' +
    e(description) +
    '"><meta property="og:type" content="website"><meta name="twitter:card" content="summary">' +
    (p.unlisted || opts.local ? '<meta name="robots" content="noindex">' : "") +
    (!p.slug && (a.pkg || a.link)
      ? '<script type="application/ld+json">' +
        js({
          "@context": "https://schema.org",
          "@type": a.pkg ? "MobileApplication" : "SoftwareApplication",
          name: a.name,
          description,
          operatingSystem: a.pkg ? "Android" : undefined,
          downloadUrl: productLink(a),
          url: canonical || undefined,
          image: a.icon || undefined,
        }) +
        "</script>"
      : "");
  const runtime = {
    id: a.id,
    slug: p.slug,
    base: opts.base || "",
    key: opts.key || "",
    revision: a.revision,
    local: !!opts.local,
  };
  // Mark every link to the product itself, so its clicks count as main button clicks.
  const main = productLink(a);
  const marked =
    main && !editing
      ? rendered.replaceAll(
          ' href="' + e(main) + '"',
          ' data-cta href="' + e(main) + '"',
        )
      : rendered;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title>${metadata}<meta name="description" content="${e(p.description || a.summary)}"><meta property="og:title" content="${e(title)}"><meta property="og:image" content="${media(a.icon)}">${a.icon ? '<link rel="icon" href="' + media(a.icon) + '">' : ""}
<style>
*{box-sizing:border-box}body{margin:0;--accent:${accent};--radius:${Math.max(0, Math.min(60, +d.radius || 0))}px;background:${color(d.background, dark ? "#0d0e17" : "#ffffff")};color:${color(d.foreground, dark ? "#fafaff" : "#141623")};font:16px ${font};overflow-wrap:anywhere}html{scroll-behavior:smooth}section{position:relative;font-size:var(--size)}.wrap{max-width:1240px;padding:var(--pace) 6%;margin:auto}
${p.freeform ? ".free>.wrap{max-width:none;padding:0}.preset{" + preset + "}" : preset}
@keyframes rise{from{opacity:0;translate:0 18px}}@keyframes drift{50%{translate:0 -10px}}@keyframes appear{from{opacity:0}}
${editing ? "section:hover,section.chosen{outline:2px solid #8b7aff;outline-offset:-2px;cursor:pointer}[data-field]:hover{cursor:text;text-decoration:underline dotted #9085fd}[contenteditable]{outline:2px solid #897aff}section:empty{min-height:40px}" : ""}
${String((p.freeform ? p.css : d.css) || "").replace(/<\/style/gi, "")}
</style></head><body class="${e(style)}">${marked}<script>${editing ? "(" + editor.toString() + ")()" : "(" + client.toString() + ")(" + js(runtime) + ")"}</script>${opts.script || ""}</body></html>`;
}
