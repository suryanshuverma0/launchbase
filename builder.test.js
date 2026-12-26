import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { unzipSync, strFromU8 } from "fflate";
import { registerBuilder, createdDomain } from "./builder.js";
import { applyDesign } from "./apply-design.js";
import { init, block } from "./design.js";
import { canvas } from "./canvas.js";

process.env.LAUNCHBASE_URL = "https://dashboard.test";
async function setup(deps = {}) {
  const db = new PGlite();
  await db.exec(fs.readFileSync("schema.sql", "utf8"));
  const rows = async (q, args) => (await db.query(q, args)).rows;
  const app = express();
  const calls = [];
  registerBuilder(app, {
    rows,
    origin: "http://127.0.0.1:1",
    archive: (a) => calls.push(["archive", a.id]),
    wrangler: async (args) => {
      calls.push(["wrangler", ...args.slice(0, 3)]);
      if (args[1] === "create")
        return (
          "Successfully created. It will be available at https://" +
          args[2] +
          "-x1y.pages.dev/ once you create your first deployment."
        );
      const files = fs.readdirSync(args[1], { recursive: true }).map(String);
      calls.push([
        "files",
        files,
        fs.readFileSync(args[1] + "/index.html", "utf8"),
      ]);
      return "";
    },
    registerSite: async (site) => {
      calls.push(["register", site]);
      return { id: "analytics-1" };
    },
    generate: async () => "{}",
    ...deps,
  });
  app.use((err, req, res, next) =>
    res.status(400).json({ error: err.message }),
  );
  const server = await new Promise((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const api = async (path, body, method) => {
    const r = await fetch(base + "/api/" + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: r.status, data: await r.json() };
  };
  return {
    api,
    base,
    rows,
    calls,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await db.close();
    },
  };
}
const app = {
  name: "Tidy",
  pkg: "com.example.tidy",
  description: "Lists",
  features: ["Fast"],
  shots: [],
  icon: "",
};
const site = () => ({ ...app, design: init(app) });

test("drafts save, list, restore from history and reject stale edits", async () => {
  const s = await setup();
  try {
    const one = (await s.api("drafts", site())).data;
    assert(one.id && one.revision);
    const two = (await s.api("drafts", { ...one, headline: "Second" })).data;
    assert.equal(
      (await s.api("drafts", { ...one, headline: "Stale" })).status,
      400,
    );
    const list = (await s.api("drafts")).data;
    assert.deepEqual(
      list.map((x) => [x.id, x.headline, x.pages]),
      [[one.id, "Second", 1]],
    );
    const history = (await s.api("history/" + one.id)).data;
    assert.equal(history.length, 2);
    const old = (await s.api("history/" + one.id + "/" + history[1].id)).data;
    assert.equal(old.revision, one.revision);
    assert.equal((await s.api("drafts/" + one.id)).data.revision, two.revision);
  } finally {
    await s.close();
  }
});
test("analytics-only websites cannot be edited, deleted or published by the builder", async () => {
  const s = await setup();
  try {
    await s.rows("insert into portfolio_apps(id,data) values('live',$1)", [
      JSON.stringify({
        id: "live",
        name: "NoDoubt",
        domain: "nodoubt.pages.dev",
      }),
    ]);
    assert.equal(
      (await s.api("drafts", { ...site(), id: "live" })).status,
      400,
    );
    assert.equal((await s.api("publish/live", {})).status, 400);
    assert.equal((await s.api("drafts/live", undefined, "DELETE")).status, 400);
    assert.equal((await s.api("drafts")).data.length, 0);
    assert.equal(s.calls.length, 0);
  } finally {
    await s.close();
  }
});
test("publishing creates its own project once, registers analytics and deploys tracked pages", async () => {
  const s = await setup();
  try {
    const a = (await s.api("drafts", site())).data;
    const p = (await s.api("publish/" + a.id, {})).data;
    assert.match(p.project, /^tidy-[a-f0-9]{6}$/);
    assert.equal(p.published, p.project + "-x1y.pages.dev");
    assert.equal(p.analyticsId, "analytics-1");
    const files = s.calls.find((c) => c[0] === "files");
    assert.deepEqual(files[1].sort(), [
      "index.html",
      "robots.txt",
      "sitemap.xml",
    ]);
    assert(files[2].includes('/tracker.js"></script>'));
    assert(files[2].includes("https://" + p.published + "/"));
    assert.deepEqual(s.calls.find((c) => c[0] === "register")[1], {
      domain: p.published,
      pkg: app.pkg,
      name: "Tidy",
    });
    await s.api("publish/" + a.id, {});
    assert.equal(s.calls.filter((c) => c[2] === "create").length, 1);
    assert.equal(
      (await s.api("history/" + a.id)).data.filter(
        (v) => v.kind === "Published",
      ).length,
      2,
    );
  } finally {
    await s.close();
  }
});
test("publishing works without an online dashboard", async () => {
  delete process.env.LAUNCHBASE_URL;
  const s = await setup();
  try {
    const a = (await s.api("drafts", site())).data;
    const p = (await s.api("publish/" + a.id, {})).data;
    assert.match(p.published, /\.pages\.dev$/);
    assert.equal(p.analyticsId, "");
    assert(!s.calls.some((c) => c[0] === "register"));
    assert(!s.calls.find((c) => c[0] === "files")[2].includes("tracker.js"));
  } finally {
    process.env.LAUNCHBASE_URL = "https://dashboard.test";
    await s.close();
  }
});
test("a taken project name stops publishing before any upload", async () => {
  const calls = [];
  const s = await setup({
    wrangler: async (args) => {
      calls.push(args[1]);
      throw Error("A project with this name already exists");
    },
  });
  try {
    const a = (await s.api("drafts", site())).data;
    const r = await s.api("publish/" + a.id, {});
    assert.equal(r.status, 400);
    assert.deepEqual(calls, ["create"]);
    assert(!(await s.api("drafts/" + a.id)).data.published);
  } finally {
    await s.close();
  }
});
test("publishing stops when a form could not receive messages", async () => {
  const s = await setup();
  try {
    const a = site();
    a.design.pages[0].blocks.push(block("contact"));
    const saved = (await s.api("drafts", a)).data;
    const r = await s.api("publish/" + saved.id, {});
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Contact/);
    assert.equal(s.calls.length, 0);
    a.design.pages[0].blocks.at(-1).hidden = true;
    const hidden = (
      await s.api("drafts", { ...a, id: saved.id, revision: saved.revision })
    ).data;
    assert.equal((await s.api("publish/" + hidden.id, {})).status, 200);
  } finally {
    await s.close();
  }
});
test("AI errors reach the user and good designs are validated", async () => {
  let reply = async () => {
    throw Error("Sign in to claude on the home screen.");
  };
  const s = await setup({ generate: (...args) => reply(...args) });
  try {
    const body = {
      ...site(),
      mode: "design",
      slug: "",
      provider: "Claude",
      brief: "",
    };
    assert.match(
      (await s.api("generate", body)).data.error,
      /Sign in to claude/,
    );
    reply = async () => "not json";
    assert.match(
      (await s.api("generate", body)).data.error,
      /could not be read/,
    );
    assert.equal(
      (await s.api("generate", { ...body, provider: "Other" })).status,
      400,
    );
    reply = async () =>
      JSON.stringify({
        concept: "Paper",
        css: "h1{color:red}",
        blocks: [
          {
            type: "custom",
            name: "Open",
            html: '<h1>Tidy</h1><a href="https://play.google.com/store/apps/details?id=com.example.tidy">Get</a>',
          },
          { type: "custom", name: "End", html: "<p>Bye</p>" },
        ],
      });
    const r = await s.api("generate", body);
    assert.equal(r.status, 200);
    assert.equal(r.data.fresh, true);
  } finally {
    await s.close();
  }
});
test("a fresh AI design keeps working sections, owns its page style and blocks remote CSS", () => {
  const a = { ...site(), shots: ["https://play-lh.googleusercontent.com/a"] };
  const contact = block("contact");
  a.design.pages[0].blocks.push(contact);
  const out = applyDesign(
    a,
    a.design.pages[0],
    {
      fresh: true,
      lens: 3,
      concept: "Paper",
      reply: "Done",
      seo: "T",
      description: "D",
      css: '@import "https://evil.test/a.css";.x{background:url(https://evil.test/p.png)}h1{color:red}',
      blocks: [
        {
          type: "custom",
          name: "Open",
          html: '<h1>Hi</h1><img src="{{image0}}">',
        },
        { type: "keep", id: contact.id },
      ],
    },
    { sanitize: (s) => s, prompt: "", provider: "Claude" },
  );
  const page = out.design.pages[0];
  assert.deepEqual(
    page.blocks.map((b) => b.type),
    ["custom", "contact"],
  );
  assert.equal(page.blocks[1].id, contact.id);
  assert(page.blocks[0].html.includes(a.shots[0]));
  assert(
    page.freeform && !/evil/.test(page.css) && page.css.includes("color:red"),
  );
  assert.deepEqual(out.design.ideas, [{ lens: 3, concept: "Paper" }]);
  assert.equal(a.design.pages[0].freeform, undefined);
  const html = canvas(out, {});
  assert(
    html.includes("h1{color:red}") &&
      html.includes('<form data-kind="contact"'),
  );
});
test("an AI edit changes one page and preserves section scripts it did not touch", () => {
  const a = site();
  const custom = { ...block("custom"), html: "<p>A</p>", js: "run()" };
  a.design.pages[0].blocks = [block("hero", a), custom];
  const out = applyDesign(
    a,
    a.design.pages[0],
    {
      blocks: [
        { id: a.design.pages[0].blocks[0].id, type: "hero", title: "New" },
        { id: custom.id, type: "custom" },
      ],
      color: "#112233",
    },
    { sanitize: (s) => s, prompt: "p", provider: "Claude" },
  );
  assert.equal(out.design.pages[0].blocks[0].title, "New");
  assert.equal(out.design.pages[0].blocks[1].js, "run()");
  assert.equal(out.color, "#112233");
  assert.throws(
    () =>
      applyDesign(a, a.design.pages[0], { blocks: [] }, { sanitize: (s) => s }),
    /no usable/,
  );
});
test("a how-it-works video is made for a saved product and reports AI failures", async () => {
  const scene = { seconds: 3, caption: "Go", html: "<p>Go</p>" };
  let reply = JSON.stringify({ title: "How", scenes: [scene, scene, scene] });
  const made = [];
  const s = await setup({
    generate: async () => reply,
    mediaRoot: fs.mkdtempSync("/tmp/lb-media-"),
    render: async (board, dir, name) => (
      made.push(board.scenes.length),
      { seconds: 9 }
    ),
  });
  try {
    const a = (await s.api("drafts", site())).data;
    const r = await s.api("video/" + a.id, { provider: "Claude" });
    assert.equal(r.status, 200);
    assert.match(
      r.data.link,
      new RegExp("^/media/" + a.id + "/how-it-works-\\w+\\.mp4$"),
    );
    assert.deepEqual(made, [3]);
    reply = "sorry";
    assert.match(
      (await s.api("video/" + a.id, { provider: "Claude" })).data.error,
      /could not be read/,
    );
  } finally {
    await s.close();
  }
});
test("source export leaves out private walkthrough frames", async () => {
  const s = await setup();
  try {
    const a = (
      await s.api("drafts", {
        ...site(),
        walkthrough: ["data:image/png;base64,PRIVATE"],
      })
    ).data;
    const r = await fetch(s.base + "/api/source/" + a.id);
    const z = unzipSync(new Uint8Array(await r.arrayBuffer()));
    assert(z["index.html"]);
    assert(!Object.values(z).some((f) => strFromU8(f).includes("PRIVATE")));
  } finally {
    await s.close();
  }
});
test("the published address comes from Cloudflare's reply", () => {
  assert.equal(
    createdDomain("available at https://tidy-1-9ab.pages.dev/ once"),
    "tidy-1-9ab.pages.dev",
  );
  assert.throws(() => createdDomain("nothing"));
});
