import { extractFrames } from "./frames";
import React, { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  Plus,
  Layers,
  Palette,
  SlidersHorizontal,
  GripVertical,
  Monitor,
  Smartphone,
  Tablet,
  Eye,
  EyeOff,
  Undo2,
  Redo2,
  History,
  Copy,
  Trash2,
  X,
  Globe,
  Check,
  PanelTop,
  Heading1,
  LayoutGrid,
  Images,
  Type,
  Play,
  MessageSquare,
  FileText,
  PanelBottom,
  Code,
  Mail,
  Share2,
  Sparkles,
  LoaderCircle,
  Download,
  RotateCw,
  Settings2,
  ArrowUpRight,
  Maximize2,
  MoreHorizontal,
  SquareDashed,
  ChartColumn,
} from "lucide-react";
import DOMPurify from "dompurify";
import { api } from "./api";
import { deleteQuestion } from "./Home";
import { applyDesign } from "./apply-design";
import { init, block, kinds, styles, uid } from "./design";
import "./editor.css";
import { matchApp } from "./match";
const icons = {
  nav: PanelTop,
  hero: Heading1,
  features: LayoutGrid,
  gallery: Images,
  text: Type,
  video: Play,
  contact: Mail,
  feedback: MessageSquare,
  custom: Code,
  social: Share2,
  footer: PanelBottom,
  newsletter: Mail,
};
const engines = ["Claude", "ChatGPT (Codex)", "Free tools"];
const ideas = [
  ["Design from scratch", "FIRST"],
  [
    "Make the text clearer",
    "Rewrite this page around a real question people search for. Keep the visual design.",
  ],
  [
    "Show how it works",
    "Show the main task in a step-by-step demo. Use my screenshots.",
  ],
];
const firstBrief =
  "Look closely at my product. Design an original website around what it really does, and show how it works.";
const defaults = {
  name: "",
  headline: "",
  summary: "",
  description: "",
  pkg: "",
  kind: "",
  link: "",
  action: "",
  facts: "",
  source: "",
  features: [],
  shots: [],
  icon: "",
  color: "#6055df",
  dark: false,
};
function model(a) {
  const r = { ...defaults, ...a };
  return { ...r, design: init(r) };
}
function imageFile(f) {
  return new Promise((resolve, reject) => {
    if (
      !f ||
      !["image/jpeg", "image/webp", "image/png"].includes(f.type) ||
      f.size > 4000000
    )
      return reject(Error("Choose a PNG, JPEG or WebP under 4 MB."));
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(f);
  });
}
function Tool({ icon: I, label, ...rest }) {
  return (
    <button
      className="edIcon"
      type="button"
      title={label}
      aria-label={label}
      {...rest}
    >
      <I size={17} />
    </button>
  );
}
function Field({
  name,
  value = "",
  set,
  area = false,
  placeholder,
  options,
  help,
  code = false,
  type = "text",
}) {
  const Tag = options ? "select" : area ? "textarea" : "input";
  return (
    <label className="edField">
      {name}
      <Tag
        aria-label={name}
        className={code ? "edCode" : ""}
        type={type}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => set(e.target.value)}
      >
        {options?.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Tag>
      {help && <small>{help}</small>}
    </label>
  );
}
function Color({ name, value, set }) {
  return (
    <label className="edColor">
      {name}
      <span>
        <input
          type="color"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        {value?.toUpperCase()}
      </span>
    </label>
  );
}
function Slider({ name, value, set, min = 0, max = 130, unit = "px" }) {
  return (
    <label className="edRange">
      {name}
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        onChange={(e) => set(+e.target.value)}
      />
      <span>
        {value}
        {unit}
      </span>
    </label>
  );
}
function CheckBox({ name, value, set }) {
  return (
    <label className="edColor">
      {name}
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => set(e.target.checked)}
      />
    </label>
  );
}
function HistoryPanel({ a, restore, notify }) {
  const [items, set] = useState([]);
  useEffect(() => {
    if (a.id)
      api("history/" + a.id)
        .then(set)
        .catch((e) => notify(e.message));
  }, [a.id, a.revision]);
  return (
    <>
      <small>Restore into the editor, then save when ready.</small>
      {!items.length && <p>Save a draft to start a version history.</p>}
      {items.map((v) => (
        <button
          className="edRow"
          key={v.id}
          onClick={() =>
            api("history/" + a.id + "/" + v.id)
              .then(restore)
              .catch((e) => notify(e.message))
          }
        >
          <History />
          {v.kind}
          <small>{new Date(v.created).toLocaleString()}</small>
        </button>
      ))}
    </>
  );
}
export function Editor({
  initial,
  drafts,
  view: start,
  open,
  close,
  stats,
  notify,
  refresh,
}) {
  const [a, update] = useState(() => model(initial)),
    [base, baseline] = useState(a),
    [undo, past] = useState([]),
    [redo, future] = useState([]);
  const [index, page] = useState(0),
    [active, select] = useState(""),
    [tab, panel] = useState(
      ["Chat", "Pages"].includes(start)
        ? start
        : initial.name
          ? "Sections"
          : "Chat",
    ),
    [blank, startBlank] = useState(false),
    [prompt, write] = useState(""),
    [engine, choose] = useState("Claude"),
    [busy, wait] = useState(""),
    [device, resize] = useState(innerWidth < 650 ? 390 : 1100),
    [preview, show] = useState(""),
    [width, measure] = useState(850),
    [drawer, expand] = useState(!initial.name || !!start),
    [full, zoom] = useState(false),
    [storeURL, link] = useState(a.source || a.pkg),
    [web, address] = useState(""),
    [loading, spin] = useState(false);
  const frame = useRef(),
    stage = useRef(),
    drag = useRef(),
    scroll = useRef(0),
    queued = useRef(false),
    latest = useRef(a);
  latest.current = a;
  const d = a.design,
    p = d.pages[index] || d.pages[0],
    blocks = p.blocks,
    b = blocks.find((x) => x.id === active),
    dirty = a !== base,
    starting = !a.id && !a.name && !blank,
    scale = Math.min(1, width / device);
  const set = (patch) => {
    past((v) => [...v.slice(-59), a]);
    future([]);
    update({ ...a, ...patch });
  };
  const theme = (patch) => set({ design: { ...d, ...patch } });
  const setPage = (patch) =>
    theme({ pages: d.pages.map((x) => (x === p ? { ...x, ...patch } : x)) });
  const list = (blocks) => setPage({ blocks });
  const patch = (props) =>
    list(blocks.map((x) => (x === b ? { ...x, ...props } : x)));
  function visit(n) {
    page(n);
    select("");
    panel("Sections");
    scroll.current = 0;
  }
  function focus(id, move = true) {
    select(id);
    panel("Sections");
    expand(true);
    queued.current = move;
    frame.current?.contentWindow.postMessage(
      { focusBlock: id, scroll: move },
      "*",
    );
  }
  function add(t) {
    const x = block(t, a),
      xs = [...blocks];
    xs.splice(
      t === "nav"
        ? 0
        : xs.at(-1)?.type === "footer"
          ? xs.length - 1
          : xs.length,
      0,
      x,
    );
    list(xs);
    focus(x.id);
  }
  function move(i, j) {
    if (!Number.isInteger(i) || i === j || i < 0 || j < 0 || j >= blocks.length)
      return;
    const xs = [...blocks];
    xs.splice(j, 0, ...xs.splice(i, 1));
    list(xs);
  }
  function travel(back) {
    const arr = back ? undo : redo;
    if (busy || !arr.length) return;
    const next = arr.at(-1);
    (back ? past : future)(arr.slice(0, -1));
    (back ? future : past)((v) => [...v, a]);
    update(next);
    link(next.source || next.pkg || "");
    if (index >= next.design.pages.length) visit(0);
  }
  function restore(x) {
    link(x.source || x.pkg || "");
    set({
      ...model(x),
      id: a.id,
      revision: a.revision,
      project: a.project,
      published: a.published,
    });
    visit(0);
    notify("Version restored into the editor. Save to keep it.");
  }
  function swapApp(id) {
    if (!confirmLeave()) return;
    open(id || "new");
  }
  const confirmLeave = () =>
    !dirty || confirm("Leave without saving your edits?");
  function back() {
    if (confirmLeave()) close();
  }
  useEffect(() => {
    const r = new ResizeObserver(([entry]) =>
      measure(
        Math.max(200, entry.contentRect.width - (innerWidth <= 740 ? 20 : 60)),
      ),
    );
    r.observe(stage.current);
    return () => r.disconnect();
  }, []);
  useEffect(() => {
    const guard = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const msg = (e) => {
      if (
        busy ||
        e.source !== frame.current?.contentWindow ||
        !e.data?.launchbase
      )
        return;
      if (e.data.select && blocks.some((x) => x.id === e.data.select))
        focus(e.data.select, false);
      if (
        e.data.change &&
        ["title", "text", "label", "html"].includes(e.data.key) &&
        typeof e.data.value === "string"
      )
        list(
          blocks.map((x) =>
            x.id === e.data.change ? { ...x, [e.data.key]: e.data.value } : x,
          ),
        );
      if (typeof e.data.scrollTop === "number")
        scroll.current = e.data.scrollTop;
    };
    const keys = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        if (!busy) run("Saving", () => persist());
      }
      if (e.key === "Escape") {
        zoom(false);
        expand(false);
      }
    };
    addEventListener("keydown", keys);
    addEventListener("beforeunload", guard);
    addEventListener("message", msg);
    return () => {
      removeEventListener("message", msg);
      removeEventListener("keydown", keys);
      removeEventListener("beforeunload", guard);
    };
  });
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(
      () =>
        api("preview", {
          ...a,
          name: a.name || "Your app",
          domain: "",
          slug: p.slug,
        })
          .then((x) => {
            if (!stale) show(x.html);
          })
          .catch((e) => !stale && notify(e.message)),
      180,
    );
    return () => {
      clearTimeout(timer);
      stale = true;
    };
  }, [a, p]);
  async function run(label, fn) {
    if (busy) return;
    wait(label);
    try {
      await fn();
    } catch (e) {
      notify(e.message);
    } finally {
      wait("");
    }
  }
  function payload(from = a) {
    const { blocks } = from.design.pages[0],
      hero = blocks.find((x) => x.type === "hero"),
      fs = blocks.find((x) => x.type === "features");
    return {
      ...from,
      headline: hero?.title || from.headline,
      summary: hero?.text || from.summary,
      features: fs ? fs.text.split("\n") : from.features,
    };
  }
  async function persist() {
    if (!a.name.trim()) {
      panel("Setup");
      expand(true);
      throw Error("Enter a product name to save.");
    }
    const x = await api("drafts", payload());
    baseline(x);
    update(x);
    past((v) => v.map((y) => ({ ...y, id: x.id, revision: x.revision })));
    future([]);
    link(x.source || x.pkg);
    await refresh();
    history.replaceState(
      null,
      "",
      "?edit=" + x.id + (tab === "Chat" ? "&view=Chat" : ""),
    );
    notify("Draft saved");
    return x;
  }
  async function publish() {
    if (
      !confirm(
        a.published
          ? "Update the live website at " + a.published + "?"
          : "Publish this website on the public internet with Cloudflare Pages? It gets its own new address.",
      )
    )
      return;
    const x = dirty || !a.id ? await persist() : a;
    const y = await api("publish/" + x.id, {});
    update(y);
    baseline(y);
    panel("More");
    expand(true);
    await refresh();
    notify("Live at " + y.published + ". A new address can take a minute.");
  }
  async function remove() {
    if (!confirm(deleteQuestion(a))) return;
    await api("drafts/" + a.id, undefined, "DELETE");
    await refresh();
    close();
  }
  async function duplicate() {
    const r = await api("drafts", {
      ...payload(),
      name: a.name + " copy",
      id: undefined,
    });
    await refresh();
    open(r.id);
  }
  // From a pasted link to a designed website in one step.
  async function create() {
    const next = await importProduct();
    wait("Designing");
    await design(next, next.design.pages[0], firstBrief);
  }
  async function importProduct() {
    const r = await api("import", { source: storeURL });
    const x = { ...a, ...r, ...(await matchApp(r)), design: null };
    const layout = init(x);
    if (x.wide)
      layout.pages[0].blocks.find((b) => b.type === "hero").layout = "center";
    if (/GAME|ENTERTAINMENT/.test(r.genre)) layout.style = "Playful";
    if (/BOOKS|NEWS/.test(r.genre)) {
      layout.style = "Editorial";
      layout.font = "Serif";
    }
    if (/PHOTO|ART|VIDEO|GAME/.test(r.genre))
      layout.pages[0].blocks.sort(
        (a, b) =>
          ["nav", "hero", "gallery", "features", "listing", "footer"].indexOf(
            a.type,
          ) -
          ["nav", "hero", "gallery", "features", "listing", "footer"].indexOf(
            b.type,
          ),
      );
    const next = { ...x, design: layout };
    past((v) => [...v.slice(-59), a]);
    future([]);
    update(next);
    visit(0);
    write(firstBrief);
    panel("Chat");
    return next;
  }
  async function makeVideo() {
    const provider = engine === "Free tools" ? "Claude" : engine;
    const x = dirty || !a.id ? await persist() : a;
    const v = await api("video/" + x.id, { provider, brief: prompt });
    const pages = x.design.pages.map((y) => {
      if (y.id !== p.id && y !== p) return y;
      const xs = [...y.blocks],
        at = xs.findIndex((q) => q.type === "video");
      const clip = {
        ...(at < 0 ? block("video") : xs[at]),
        link: v.link,
        poster: v.poster,
      };
      if (at >= 0) xs[at] = clip;
      else {
        const before = xs.findIndex((q) =>
          ["listing", "footer"].includes(q.type),
        );
        xs.splice(before < 0 ? Math.min(2, xs.length) : before, 0, clip);
      }
      return { ...y, blocks: xs };
    });
    past((list) => [...list.slice(-59), x]);
    future([]);
    update({ ...x, design: { ...x.design, pages } });
    write("");
    notify(
      "Your " +
        Math.round(v.seconds) +
        " second video is on the page. Save to keep it.",
    );
  }
  async function importWeb(html) {
    const result = await api("website", { url: web, html });
    const x = {
      ...block("custom"),
      html: DOMPurify.sanitize(result.html, {
        ADD_TAGS: ["style", "link"],
        FORCE_BODY: true,
      }),
    };
    set({
      name: a.name || result.name || "Imported site",
      headline: result.title,
      design: {
        ...d,
        pages: d.pages.map((y) => (y === p ? { ...p, blocks: [x] } : y)),
      },
    });
    focus(x.id);
  }
  async function design(from, page, brief) {
    const x = await api("generate", {
      ...payload(from),
      slug: page.slug,
      provider: engine,
      brief: brief || firstBrief,
      recentIdeas: (from.design.ideas || []).map((i) => i.lens),
      previousConcepts: (from.design.ideas || []).map((i) => i.concept),
    });
    if (latest.current !== from)
      throw Error(
        "Draft changed during generation. Try again to keep your edits.",
      );
    past((v) => [...v.slice(-59), from]);
    future([]);
    update({
      ...from,
      ...applyDesign(from, page, x, {
        sanitize: (html) => DOMPurify.sanitize(html),
        prompt: brief,
        provider: engine,
      }),
    });
    write("");
    panel("Chat");
    select("");
    notify("Your design is ready. Use Undo to go back.");
  }
  async function generate() {
    if (!a.name) {
      panel("Setup");
      throw Error("Give your product a name first.");
    }
    const q = prompt.toLowerCase().trim();
    if (engine === "Free tools") {
      let xs = [...blocks],
        changes = {},
        themeChanges = {};
      if (!q) {
        if (
          !a.id &&
          !a.headline &&
          !a.features.length &&
          !a.design.pages[0].blocks.some((y) => y.type === "custom")
        )
          xs = xs.map((y) =>
            y.type === "hero"
              ? {
                  ...y,
                  title: y.title || a.name,
                  text: y.text || a.description,
                }
              : y,
          );
        else
          throw Error(
            "Describe a change, for example “add FAQ”, or choose a section to edit.",
          );
      } else {
        if (/dark|night/.test(q)) changes.dark = true;
        if (/light|white/.test(q)) changes.dark = false;
        if (q.match(/#[a-f0-9]{6}/)) changes.color = q.match(/#[a-f0-9]{6}/)[0];
        for (const [name, c] of Object.entries({
          blue: "#2871df",
          green: "#008268",
          purple: "#7048df",
          pink: "#cc357c",
          orange: "#df6525",
          red: "#d13450",
        }))
          if (q.includes(name)) changes.color = c;
        for (const style of styles)
          if (q.includes(style.toLowerCase())) themeChanges.style = style;
        if (q.includes("serif")) themeChanges.font = "Serif";
        if (q.includes("animate"))
          xs = xs.map((x) => ({
            ...x,
            motion: x.type === "hero" ? "float" : "rise",
          }));
        for (const [k, v] of Object.entries(kinds)) {
          const pattern = new RegExp(
            "(?:add|insert|include|remove|delete|hide)\\s+(?:an? |the )?(?:" +
              k +
              "|" +
              v.toLowerCase() +
              ")",
          );
          const m = q.match(pattern);
          if (!m) continue;
          if (/^(remove|delete|hide)/.test(m[0]))
            xs = xs.filter((x) => x.type !== k);
          else
            xs.splice(
              xs.at(-1)?.type === "footer" ? xs.length - 1 : xs.length,
              0,
              block(k, a),
            );
        }
        if (
          !Object.keys(changes).length &&
          !Object.keys(themeChanges).length &&
          JSON.stringify(xs) === JSON.stringify(blocks)
        )
          throw Error(
            "Free tools understand colors, styles and “add FAQ”. Select an AI model for open-ended changes.",
          );
      }
      set({
        ...changes,
        design: {
          ...d,
          ...themeChanges,
          pages: d.pages.map((y) => (y === p ? { ...p, blocks: xs } : y)),
        },
      });
    } else {
      return design(a, p, prompt);
    }
    write("");
    panel("Sections");
    select("");
    notify("Design updated. Undo to revert.");
  }
  function area(name, v, fn, help) {
    return <Field name={name} area value={v} set={fn} help={help} />;
  }
  function buttons() {
    return (
      <div className="edTools">
        <Tool
          label="Move up"
          icon={ArrowUp}
          onClick={() => move(blocks.indexOf(b), blocks.indexOf(b) - 1)}
        />
        <Tool
          label="Move down"
          icon={ArrowDown}
          onClick={() => move(blocks.indexOf(b), blocks.indexOf(b) + 1)}
        />
        <Tool
          label="Duplicate section"
          icon={Copy}
          onClick={() => {
            const x = { ...b, id: uid() },
              xs = [...blocks];
            xs.splice(xs.indexOf(b) + 1, 0, x);
            list(xs);
            focus(x.id);
          }}
        />
        <Tool
          icon={b.hidden ? Eye : EyeOff}
          label="Toggle visibility"
          onClick={() => patch({ hidden: !b.hidden })}
        />
        <Tool
          icon={Trash2}
          label="Remove section"
          onClick={() => {
            list(blocks.filter((x) => x !== b));
            select("");
          }}
        />
      </div>
    );
  }
  function inspector() {
    const field = (key, name, extra = {}) => (
      <Field
        name={name}
        value={b[key]}
        set={(v) => patch({ [key]: v })}
        {...extra}
      />
    );
    return (
      <>
        <div className="between">
          <b>{b.name || kinds[b.type]}</b>
          {buttons()}
        </div>
        {"title" in b && field("title", "Title", { area: b.type === "hero" })}
        {"text" in b &&
          field(
            "text",
            b.type === "features" ? "Features, one per line" : "Content",
            {
              area: true,
              help:
                b.type === "faq"
                  ? "One question | answer per line"
                  : b.type === "listing"
                    ? "One detail | value per line"
                    : ["pricing", "reviews"].includes(b.type)
                      ? "One entry per line"
                      : undefined,
            },
          )}
        {"label" in b && field("label", "Button text")}
        {"link" in b &&
          field(
            "link",
            b.type === "pricing"
              ? "Hosted checkout URL"
              : b.type === "video"
                ? "Direct video URL"
                : "Link",
            { placeholder: "https://… or /page-name" },
          )}
        {b.type === "social" && (
          <button onClick={() => panel("Setup")}>Manage social links</button>
        )}
        {b.type === "video" && (
          <button onClick={() => run("Making video", makeVideo)}>
            <Play />
            Make how-it-works video with AI
          </button>
        )}
        {b.type === "store" && (
          <button
            onClick={() =>
              run("Refreshing", async () =>
                set({ store: await api("refresh-store", { pkg: a.pkg }) }),
              )
            }
          >
            Refresh Google Play data
          </button>
        )}
        {b.type === "account" && (
          <small>Sign-in is not available on published websites yet.</small>
        )}
        {b.type === "gallery" && (
          <button onClick={() => panel("Assets")}>Manage images</button>
        )}
        {"image" in b && (
          <>
            <div className="edImages">
              {a.shots.map((s, i) => (
                <button
                  key={i}
                  className={b.image === s ? "picked" : ""}
                  onClick={() => patch({ image: s })}
                >
                  <img src={s} />
                </button>
              ))}
              <button onClick={() => panel("Assets")}>
                <Plus />
              </button>
            </div>
            {field("image", "Image URL", {
              value: b.image?.startsWith("data:") ? "" : b.image,
            })}
            <button onClick={() => patch({ image: "" })}>Remove image</button>
          </>
        )}
        {b.type === "custom" && (
          <>
            {["html", "css", "js"].map((k) => (
              <React.Fragment key={k}>
                {field(k, k.toUpperCase(), { code: true, area: true })}
              </React.Fragment>
            ))}
            <small>
              Use trusted code only. JavaScript runs on the test and published
              sites.
            </small>
          </>
        )}
        <details>
          <summary>Appearance</summary>
          <div className="edStack">
            {field("layout", "Layout", {
              options: ["default", "center", "reverse"],
            })}
            {field("motion", "Animation", {
              options: ["none", "rise", "fade", "float"],
            })}
            <Slider
              name="Spacing"
              value={b.pad ?? (["nav", "footer"].includes(b.type) ? 24 : 60)}
              set={(pad) => patch({ pad })}
            />
            <Slider
              name="Text size"
              value={b.size || 100}
              min={65}
              max={170}
              unit="%"
              set={(size) => patch({ size })}
            />
            <Color
              name="Background"
              value={b.bg || (a.dark ? "#0d0e17" : "#ffffff")}
              set={(bg) => patch({ bg })}
            />
            <Color
              name="Text"
              value={b.ink || (a.dark ? "#fafaff" : "#161625")}
              set={(ink) => patch({ ink })}
            />
            <button
              onClick={() =>
                patch({
                  bg: null,
                  ink: null,
                  size: null,
                  pad: null,
                  layout: "default",
                  motion: "none",
                })
              }
            >
              Reset appearance
            </button>
          </div>
        </details>
      </>
    );
  }
  function content() {
    switch (tab) {
      case "Chat":
        return (
          <>
            <div className="between">
              <b>Design with AI</b>
              <button className="plain" onClick={() => panel("Pages")}>
                <FileText />
                {p.name}
              </button>
            </div>
            <div className="thread">
              {(d.conversation || []).map((m, i) => (
                <React.Fragment key={i}>
                  <div className="ask">{m.prompt}</div>
                  <div>
                    <small>
                      {m.provider} · {m.page}
                    </small>
                    {m.reply}
                  </div>
                </React.Fragment>
              ))}
            </div>
            <div className="chatTools">
              {ideas.map(([name, q]) => (
                <button
                  key={name}
                  onClick={() => write(q === "FIRST" ? firstBrief : q)}
                >
                  {name}
                </button>
              ))}
              <button onClick={() => run("Making video", makeVideo)}>
                <Play />
                {d.pages.some((y) => y.blocks.some((q) => q.type === "video"))
                  ? "Make a new video"
                  : "Make a video"}
              </button>
            </div>
            <details open={!!a.walkthrough?.length}>
              <summary>Give the AI more to see</summary>
              <div className="edStack">
                <button onClick={() => panel("Assets")}>
                  <Images />
                  Change screenshots
                </button>
                {!!a.walkthrough?.length && (
                  <div className="flowFrames">
                    {a.walkthrough.map((s, i) => (
                      <button
                        title="Remove this frame"
                        key={i}
                        onClick={() =>
                          set({
                            walkthrough: a.walkthrough.filter(
                              (_, n) => i !== n,
                            ),
                          })
                        }
                      >
                        <img src={s} alt={"Frame " + (i + 1)} />
                        <X />
                      </button>
                    ))}
                  </div>
                )}
                <small>
                  Choose a recording to sample five frames locally. Remove
                  private screens before sending. These frames are excluded from
                  the website.
                </small>
                <input
                  aria-label="Screen recording"
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    if (f)
                      run("Reading video", async () =>
                        set({ walkthrough: await extractFrames(f) }),
                      );
                  }}
                />
              </div>
            </details>
            <small>
              {engine === "Free tools"
                ? "Works on this computer. Nothing is sent."
                : "Sends your product details, recent messages and pictures to " +
                  engine +
                  "."}
            </small>
            {busy && (
              <p>
                {busy === "Making video"
                  ? "Studying your product, then filming each step. This takes a few minutes…"
                  : "Studying your product and designing. This takes a few minutes…"}
              </p>
            )}
          </>
        );
      case "Sections":
        return b ? (
          inspector()
        ) : (
          <>
            <button className="edPage" onClick={() => panel("Pages")}>
              <FileText />
              {p.name}
              <ChevronDown />
            </button>
            <div className="between">
              <b>Page sections</b>
              <Tool
                icon={Plus}
                label="Insert section"
                onClick={() => panel("Insert")}
              />
            </div>
            <div className="edRows">
              {blocks.map((x, i) => {
                const I = icons[x.type] || Layers;
                return (
                  <div
                    key={x.id}
                    className={"edLayer " + (x.hidden ? "faded" : "")}
                    draggable
                    onDragStart={() => (drag.current = i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDragEnd={() => (drag.current = null)}
                    onDrop={() => move(drag.current, i)}
                  >
                    <GripVertical size={15} />
                    <button onClick={() => focus(x.id)}>
                      <I />
                      {x.name || kinds[x.type]}
                    </button>
                    <Tool
                      icon={x.hidden ? EyeOff : Eye}
                      label={"Toggle " + kinds[x.type]}
                      onClick={() =>
                        list(
                          blocks.map((y) =>
                            x === y ? { ...y, hidden: !x.hidden } : y,
                          ),
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
            <button className="addSection" onClick={() => panel("Insert")}>
              <Plus />
              Add section
            </button>
            <small>
              Drag to reorder. Click a section to edit it, or double-click text
              on the canvas.
            </small>
          </>
        );
      case "Insert":
        return (
          <div className="edLibrary">
            {Object.entries(kinds).map(([t, label]) => {
              const I = icons[t] || Layers;
              return (
                <button key={t} onClick={() => add(t)}>
                  <I />
                  {label}
                </button>
              );
            })}
          </div>
        );
      case "Pages":
        return (
          <>
            {d.pages.map((x, i) => (
              <button key={x.id} className="edRow" onClick={() => visit(i)}>
                <FileText />
                {x.name}
                {p === x && <Check />}
              </button>
            ))}
            <button
              onClick={() => {
                const n = d.pages.length;
                theme({
                  pages: [
                    ...d.pages,
                    {
                      name: "New page",
                      id: uid(),
                      slug: "page-" + uid().slice(0, 5),
                      blocks: [
                        block("nav", a),
                        block("text", a),
                        block("footer", a),
                      ],
                    },
                  ],
                });
                page(n);
                select("");
              }}
            >
              <Plus />
              New page
            </button>
            <Field
              name="Page name"
              value={p.name}
              set={(name) => setPage({ name })}
            />
            {p !== d.pages[0] && (
              <Field
                name="Address"
                value={p.slug}
                set={(slug) =>
                  setPage({
                    slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                  })
                }
              />
            )}
            <Field
              name="Search intent"
              placeholder="Did I lock the door?"
              value={p.keyword}
              set={(keyword) => setPage({ keyword })}
            />
            <Field
              name="SEO title"
              value={p.seo}
              set={(seo) => setPage({ seo })}
            />
            {area("Search description", p.description, (description) =>
              setPage({ description }),
            )}
            <CheckBox
              name="Hide in navigation and sitemap"
              value={p.unlisted}
              set={(unlisted) => setPage({ unlisted })}
            />
            {p !== d.pages[0] && (
              <button
                onClick={() => {
                  theme({ pages: d.pages.filter((x) => x !== p) });
                  visit(0);
                }}
              >
                Delete page
              </button>
            )}
            <button
              onClick={() => {
                setPage({ blocks: [] });
                select("");
                panel("Sections");
              }}
            >
              <SquareDashed />
              Start with blank page
            </button>
          </>
        );
      case "Style":
        return (
          <>
            {(a.icon || a.shots.length > 0) && (
              <button
                onClick={() =>
                  run("Matching", async () => {
                    const match = await matchApp(a);
                    if (!match.color)
                      throw Error(
                        "Upload an app icon or screenshot to match colors.",
                      );
                    set({
                      ...match,
                      design: { ...d, background: null, foreground: null },
                    });
                    notify(
                      "Matched colors from your app icon and first screenshot.",
                    );
                  })
                }
              >
                <Palette />
                Match product colors
              </button>
            )}
            <b>Design style</b>
            <div className="edLibrary">
              {styles.map((s) => (
                <button
                  className={d.style === s ? "picked" : ""}
                  key={s}
                  onClick={() => theme({ style: s })}
                >
                  <span className={"style" + s}>Aa</span>
                  {s}
                </button>
              ))}
            </div>
            <CheckBox
              name="Dark mode"
              value={a.dark}
              set={(dark) =>
                set({
                  dark,
                  design: { ...d, background: null, foreground: null },
                })
              }
            />
            <Color
              name="Accent"
              value={a.color}
              set={(color) => set({ color })}
            />
            <Color
              name="Page background"
              value={d.background || (a.dark ? "#0d0e17" : "#ffffff")}
              set={(background) => theme({ background })}
            />
            <Color
              name="Text"
              value={d.foreground || (a.dark ? "#fafaff" : "#141623")}
              set={(foreground) => theme({ foreground })}
            />
            <Field
              name="Typography"
              value={d.font}
              set={(font) => theme({ font })}
              options={["Sans", "Serif", "Mono", "Rounded"]}
            />
            <Slider
              name="Corners"
              value={d.radius}
              max={54}
              set={(radius) => theme({ radius })}
            />
            <details>
              <summary>Custom CSS</summary>
              <Field
                name="Site styles"
                code
                area
                value={d.css}
                set={(css) => theme({ css })}
              />
            </details>
          </>
        );
      case "Setup":
        return (
          <>
            <Field
              name="Product name"
              value={a.name}
              placeholder="e.g. Daybook"
              set={(name) =>
                set({
                  name,
                  design: {
                    ...d,
                    pages: d.pages.map((x) => ({
                      ...x,
                      blocks: x.blocks.map((y) =>
                        y.type === "nav"
                          ? { ...y, title: name }
                          : y.type === "hero" &&
                              (y.title === a.name ||
                                y.title === "Make it yours")
                            ? { ...y, title: name }
                            : y.type === "footer"
                              ? { ...y, title: "© " + name }
                              : y,
                      ),
                    })),
                  },
                })
              }
            />
            <Field
              name="Product link or folder"
              value={storeURL}
              placeholder="Play Store, GitHub, website or ~/folder"
              set={link}
              help="The AI reads the real product: its screens, facts and description."
            />
            <button
              className="primary"
              disabled={!storeURL}
              onClick={() => run("Reading product", importProduct)}
            >
              <Download />
              Read this product
            </button>
            <Field
              name="Where people get it"
              type="url"
              value={a.link}
              placeholder="https://…"
              set={(v) =>
                set({
                  link: v,
                  design: {
                    ...d,
                    pages: d.pages.map((x) => ({
                      ...x,
                      blocks: x.blocks.map((y) =>
                        ["hero", "listing"].includes(y.type)
                          ? { ...y, link: v, label: y.label || "Get started" }
                          : y,
                      ),
                    })),
                  },
                })
              }
            />
            {area(
              "About this product",
              a.description,
              (description) => set({ description }),
              "Give the AI context about the product and audience.",
            )}
            <button onClick={() => panel("Assets")}>
              <Images />
              Manage assets
            </button>
            <details open={!!d.apple || !!d.social.length}>
              <summary>App Store and social links</summary>
              <div className="edStack">
                <Field
                  name="App Store URL"
                  value={d.apple}
                  set={(apple) => theme({ apple })}
                  placeholder="https://apps.apple.com/…"
                />
                {d.social.map((s, i) => (
                  <div key={i} className="edSocial">
                    <input
                      aria-label="Platform"
                      value={s.name}
                      placeholder="Instagram"
                      onChange={(e) =>
                        theme({
                          social: d.social.map((y) =>
                            y === s ? { ...y, name: e.target.value } : y,
                          ),
                        })
                      }
                    />
                    <input
                      aria-label="Profile URL"
                      placeholder="https://…"
                      value={s.url}
                      onChange={(e) =>
                        theme({
                          social: d.social.map((y) =>
                            y === s ? { ...y, url: e.target.value } : y,
                          ),
                        })
                      }
                    />
                    <Tool
                      icon={X}
                      label="Remove social link"
                      onClick={() =>
                        theme({ social: d.social.filter((y) => y !== s) })
                      }
                    />
                  </div>
                ))}
                <button
                  onClick={() =>
                    theme({ social: [...d.social, { name: "", url: "" }] })
                  }
                >
                  <Plus />
                  Add social link
                </button>
                <small>Shown in the footer and Social links sections.</small>
              </div>
            </details>
            <details>
              <summary>Google reports</summary>
              <div className="edStack">
                <Field
                  name="GA4 property ID"
                  value={a.property}
                  set={(property) => set({ property })}
                />
                <CheckBox
                  name="Refresh Play data daily"
                  value={d.autoStore}
                  set={(autoStore) => theme({ autoStore })}
                />
                <small>
                  Add Play updates and Reviews sections. Refresh runs while
                  Launchbase is open.
                </small>
              </div>
            </details>
            <details>
              <summary>Import a website you own</summary>
              <div className="edStack">
                <Field
                  name="Website URL"
                  placeholder="https://…"
                  value={web}
                  set={address}
                />
                <button onClick={() => run("Importing", () => importWeb())}>
                  Import page
                </button>
                <input
                  type="file"
                  accept=".html"
                  onChange={(e) =>
                    run("Importing", async () =>
                      importWeb(await e.target.files[0].text()),
                    )
                  }
                />
                <small>
                  Replaces this page with editable HTML. Scripts and forms are
                  removed. Dynamic sites may need manual adjustments.
                </small>
              </div>
            </details>
          </>
        );
      case "Assets":
        return (
          <>
            <b>Product icon</b>
            {a.icon && <img src={a.icon} className="logo" />}
            <input
              type="file"
              accept="image/*"
              onChange={(e) =>
                run("Uploading", async () => {
                  set({ icon: await imageFile(e.target.files[0]) });
                })
              }
            />
            <b>Images</b>
            <div className="edImages">
              {a.shots.map((s, i) => (
                <button
                  key={i}
                  title="Remove image"
                  onClick={() =>
                    set({
                      shots: a.shots.filter((_, n) => n !== i),
                      design: {
                        ...d,
                        pages: d.pages.map((x) => ({
                          ...x,
                          blocks: x.blocks.map((y) =>
                            y.image === s ? { ...y, image: "" } : y,
                          ),
                        })),
                      },
                    })
                  }
                >
                  <img src={s} />
                  <X />
                </button>
              ))}
            </div>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) =>
                run("Uploading", async () => {
                  const files = [...e.target.files];
                  if (files.length + a.shots.length > 6)
                    throw Error("Use up to six images");
                  set({
                    shots: [
                      ...a.shots,
                      ...(await Promise.all(files.map(imageFile))),
                    ],
                  });
                })
              }
            />
            <small>
              Select an image from the Hero, Article or Text section. Gallery
              shows all images.
            </small>
          </>
        );
      case "Versions":
        return <HistoryPanel {...{ a, restore, notify }} />;
      case "More":
        return (
          <>
            <button onClick={() => panel("Versions")}>
              <History />
              Version history
            </button>
            <button onClick={() => panel("Pages")}>
              <FileText />
              Pages & SEO
            </button>
            <button onClick={() => panel("Assets")}>
              <Images />
              Assets
            </button>
            <button onClick={() => run("Duplicating", duplicate)}>
              <Copy />
              Duplicate website
            </button>
            {a.id && (
              <>
                <a className="btn" href={"/api/source/" + a.id}>
                  <Download />
                  Export saved source
                </a>
                <a
                  className="btn"
                  target="_blank"
                  href={"/site/" + a.id + "/" + p.slug}
                >
                  <ArrowUpRight />
                  Open saved test site
                </a>
              </>
            )}
            <button
              onClick={() => {
                if (confirmLeave()) open("new");
              }}
            >
              New website
            </button>
            {a.published && (
              <>
                <a
                  className="btn"
                  target="_blank"
                  rel="noreferrer"
                  href={"https://" + a.published}
                >
                  <Globe />
                  Open live website
                </a>
                <button onClick={() => confirmLeave() && stats(a.analyticsId)}>
                  <ChartColumn />
                  See visitors
                </button>
              </>
            )}
            {a.id && (
              <button
                className="danger"
                onClick={() => run("Deleting", remove)}
              >
                <Trash2 />
                Delete from My products
              </button>
            )}
          </>
        );
    }
  }
  useEffect(() => {
    if (tab === "Chat")
      document
        .querySelector(".thread")
        ?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [tab, d.conversation]);
  const title = tab === "Sections" && b ? "Section settings" : tab;
  return (
    <div className={"ed " + (drawer ? "edOpen " : "") + (full ? "edFull" : "")}>
      {starting && (
        <div className="edStart">
          <Tool label="Exit editor" icon={ArrowLeft} onClick={back} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run("Reading product", create);
            }}
          >
            <h1>What are you making a website for?</h1>
            <p>
              Paste a link to your product. The AI reads it and designs a
              website.
            </p>
            <input
              autoFocus
              required
              aria-label="Product link or folder"
              placeholder="Play Store, GitHub, website or ~/folder"
              value={storeURL}
              disabled={!!busy}
              onChange={(e) => link(e.target.value)}
            />
            <div className="edEngines" role="group" aria-label="Design with">
              {engines.slice(0, 2).map((n) => (
                <button
                  type="button"
                  key={n}
                  disabled={!!busy}
                  aria-pressed={engine === n}
                  onClick={() => choose(n)}
                >
                  {n.replace(" (Codex)", "")}
                </button>
              ))}
            </div>
            <button className="primary" disabled={!!busy || !storeURL.trim()}>
              {busy ? <LoaderCircle /> : <Sparkles />}
              {busy ? "Reading your product…" : "Create my website"}
            </button>
            <small>
              Uses your own {engine.replace(" (Codex)", "")} plan and takes a
              few minutes. Nothing goes online until you publish.
            </small>
            <button
              type="button"
              className="plain"
              disabled={!!busy}
              onClick={() => {
                startBlank(true);
                panel("Setup");
              }}
            >
              Start with a blank page
            </button>
          </form>
        </div>
      )}
      <div className="edBar">
        <div className="flex">
          <Tool label="Exit editor" icon={ArrowLeft} onClick={back} />
          {a.icon ? (
            <img crossOrigin="anonymous" src={a.icon} alt="" />
          ) : (
            <Layers size={20} />
          )}
          <label className="switcher">
            <b>{a.name || "New website"}</b>
            <ChevronDown size={13} />
            <select
              aria-label="Switch website"
              value={a.id || ""}
              onChange={(e) => swapApp(e.target.value)}
            >
              <option value="">New website</option>
              {drafts.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <small>
            {busy ? busy + "…" : dirty ? "Unsaved" : a.id ? "Saved" : "Draft"}
          </small>
        </div>
        <div className="edDevices">
          {[
            [1100, Monitor, "Desktop"],
            [768, Tablet, "Tablet"],
            [390, Smartphone, "Phone"],
          ].map(([w, I, n]) => (
            <Tool
              key={w}
              icon={I}
              label={n}
              data-on={device === w}
              onClick={() => {
                resize(w);
                expand(false);
              }}
            />
          ))}
        </div>
        <div className="edTools">
          <Tool
            icon={Undo2}
            label="Undo"
            disabled={!undo.length}
            onClick={() => travel(true)}
          />
          <Tool
            icon={Redo2}
            label="Redo"
            disabled={!redo.length}
            onClick={() => travel(false)}
          />
          <Tool
            icon={MoreHorizontal}
            label="More"
            onClick={() => {
              zoom(false);
              expand(true);
              panel("More");
            }}
          />
          <button
            disabled={!!busy}
            onClick={() => run("Saving", () => persist())}
          >
            Save draft
          </button>
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => run("Publishing", () => publish())}
          >
            <Globe />
            Publish
          </button>
        </div>
      </div>
      <div className="edBody">
        <div className="edPanel" inert={!!busy}>
          <div className="edTabs">
            {[
              ["Chat", Sparkles],
              ["Sections", Layers],
              ["Style", Palette],
              ["Setup", SlidersHorizontal, "Details"],
            ].map(([n, I, label = n]) => (
              <button
                key={n}
                data-on={n === tab}
                onClick={() => {
                  panel(n);
                  select("");
                }}
              >
                <I />
                {label}
              </button>
            ))}
            <Tool label="Close panel" icon={X} onClick={() => expand(false)} />
          </div>
          <div className="edScroll" key={title + active}>
            {(!["Chat", "Sections", "Style", "Setup"].includes(tab) ||
              (b && tab === "Sections")) && (
              <button
                className="plain edBack"
                onClick={() => {
                  panel("Sections");
                  select("");
                }}
              >
                <ArrowLeft />
                {title}
              </button>
            )}
            {content()}
          </div>
          {tab === "Chat" && !starting && (
            <div className="composer">
              <div>
                <textarea
                  aria-label="Design prompt"
                  placeholder={
                    engine === "Free tools"
                      ? "Try “dark mode, add FAQ”"
                      : "Describe the design you want…"
                  }
                  value={prompt}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      run("Designing", generate);
                    }
                  }}
                />
                <div className="between">
                  <label>
                    <Sparkles size={15} />
                    {engine}
                    <ChevronDown size={13} />
                    <select
                      aria-label="Design engine"
                      value={engine}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {engines.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="primary"
                    aria-label="Generate website"
                    title="Generate website"
                    disabled={!!busy}
                    onClick={() => run("Designing", generate)}
                  >
                    {busy ? <LoaderCircle /> : <ArrowUp />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="edStage" ref={stage}>
          <div className="edCanvasBar">
            <button
              className="plain"
              onClick={() => {
                zoom(false);
                expand(true);
                panel("Pages");
              }}
            >
              <FileText size={14} />
              {p.name}
              <ChevronDown />
            </button>
            <Tool
              icon={full ? X : Maximize2}
              label="Toggle wide preview"
              onClick={() => zoom(!full)}
            />
          </div>
          <div className="edView" style={{ width: device * scale }}>
            <iframe
              ref={frame}
              title="Website preview"
              sandbox="allow-scripts"
              srcDoc={preview}
              style={{
                width: device,
                height: 100 / scale + "%",
                transform: "scale(" + scale + ")",
              }}
              onLoad={() => {
                frame.current?.contentWindow.postMessage(
                  {
                    restoreScroll: scroll.current,
                    focusBlock: active || "none",
                    scroll: queued.current,
                  },
                  "*",
                );
                queued.current = false;
              }}
            />
          </div>
          <button
            className="edMobile primary"
            onClick={() => {
              zoom(false);
              expand(true);
            }}
          >
            <Settings2 />
            Edit website
          </button>
        </div>
      </div>
    </div>
  );
}
