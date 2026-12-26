import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  localize,
  sourceType,
  readProduct,
  readable,
  bullets,
  readmeImages,
} from "./product.js";
import { storyboard, scenePage, renderVideo } from "./video.js";
import { bundle } from "./assets.js";
import { canvas } from "./canvas.js";
import { init } from "./design.js";
import { clean } from "./builder.js";

test("one box understands Play, GitHub, website and folder sources", () => {
  assert.deepEqual(
    sourceType("https://play.google.com/store/apps/details?id=com.a.b&hl=en"),
    { type: "play", value: "com.a.b" },
  );
  assert.deepEqual(sourceType("com.a.b"), { type: "play", value: "com.a.b" });
  assert.deepEqual(sourceType("github.com/me/tool.git"), {
    type: "github",
    value: "me/tool",
  });
  assert.deepEqual(sourceType("http://example.com/x"), {
    type: "website",
    value: "https://example.com/x",
  });
  assert.equal(sourceType("www.example.com").type, "website");
  assert.equal(sourceType("~/Code/x").type, "folder");
  assert.throws(() => sourceType("hello"), /Paste/);
  assert.throws(() => sourceType("https://play.google.com/store"), /no app/);
});
test("private network addresses cannot be imported as products", async () => {
  await assert.rejects(readProduct("https://127.0.0.1/"), /public/);
  await assert.rejects(readProduct("https://localhost.localdomain/"));
});
test("a plugin folder becomes a product with facts and pictures, without other files", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-product-"));
  try {
    fs.mkdirSync(dir + "/.claude-plugin");
    fs.writeFileSync(
      dir + "/.claude-plugin/plugin.json",
      JSON.stringify({
        name: "chk",
        displayName: "Check",
        version: "1.2.0",
        license: "MIT",
        description: "Check a document: are sources real?",
        repository: "https://github.com/me/chk",
        author: { name: "Me" },
      }),
    );
    fs.writeFileSync(
      dir + "/README.md",
      "# Check\n\n- Others only format the citation\n\n![b](https://img.shields.io/x)\n\n## Features\n\n- **Finds** invented references quickly\n- Reads [papers](https://x.test) for you\n",
    );
    fs.writeFileSync(dir + "/.env", "SECRET=hunter2");
    await sharp({
      create: { width: 800, height: 500, channels: 3, background: "red" },
    })
      .png()
      .toFile(dir + "/screenshot-1.png");
    await sharp({
      create: { width: 90, height: 90, channels: 3, background: "blue" },
    })
      .png()
      .toFile(dir + "/icon.png");
    const x = await readProduct(dir);
    assert.equal(x.kind, "Plugin");
    assert.equal(x.name, "Check");
    assert.equal(x.link, "https://github.com/me/chk");
    assert.equal(x.shots.length, 1);
    assert.match(x.icon, /^data:image\/webp/);
    assert.match(x.facts, /Version \| 1\.2\.0/);
    assert.deepEqual(x.features, [
      "Finds invented references quickly",
      "Reads papers for you",
    ]);
    assert(!JSON.stringify(x).includes("hunter2"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  await assert.rejects(readProduct("~"), /one product/);
});
test("Google Play pictures are copied into the website, and a failed copy keeps the original", async () => {
  const u = "https://play-lh.googleusercontent.com/ab";
  const out = await localize(
    { icon: u, shots: [u + "c"], html: `<img src="${u}">`, bad: u + "-gone" },
    async (url) => {
      if (url.endsWith("gone")) throw Error("404");
      return "data:" + url.length;
    },
  );
  assert.deepEqual(out, {
    icon: "data:" + u.length,
    shots: ["data:" + (u.length + 1)],
    html: `<img src="data:${u.length}">`,
    bad: u + "-gone",
  });
});
test("README text and pictures drop badges and markup", () => {
  assert.deepEqual(
    bullets(readable("- [The problem](#p)\n- Finds invented references")),
    ["Finds invented references"],
  );
  assert.equal(readable("**Hi** <b>you</b> [a](b)"), "Hi you a");
  assert.deepEqual(
    readmeImages(
      "![x](https://img.shields.io/a) ![y](docs/a.png)<img src='b.svg'>",
    ),
    ["docs/a.png", "b.svg"],
  );
  assert.equal(bullets("✓ One tap to log it\nplain").length, 1);
});
const product = () => {
  const a = {
    id: "p",
    name: "Check",
    kind: "Plugin",
    link: "https://github.com/me/chk",
    action: "Get it on GitHub",
    facts: "Version | 1.2.0\nLicense | <MIT>",
    source: "x",
    shots: ["data:image/webp;base64,AAAA"],
    icon: "data:image/webp;base64,BBBB",
    features: [],
    headline: "Check it",
    summary: "S",
  };
  return { ...a, design: init(a) };
};
test("a non-app product gets a store listing and its own link", () => {
  const html = canvas(product());
  assert(html.includes("<dt>Version</dt><dd>1.2.0</dd>"));
  assert(html.includes("&lt;MIT&gt;"));
  assert(html.includes('href="https://github.com/me/chk"'));
  assert(!html.includes("play.google.com/store"));
  assert(!html.includes("Add your first feature"));
  assert(html.includes('"@type":"SoftwareApplication"'));
  assert.equal(clean({ ...product(), link: "javascript:alert(1)" }).link, "");
});
test("published pages use files for pictures and video", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-media-"));
  try {
    fs.mkdirSync(dir + "/p");
    fs.writeFileSync(dir + "/p/how.mp4", "v");
    const a = product();
    a.design.pages[0].blocks.push({
      id: "v",
      type: "video",
      title: "How",
      link: "/media/p/how.mp4",
    });
    const out = bundle(
      { "index.html": canvas(a), "robots.txt": "x" },
      "https://a.pages.dev",
      dir,
    );
    assert(!out["index.html"].includes("base64"));
    assert(out["index.html"].includes('src="/assets/how.mp4"'));
    assert.match(
      out["index.html"],
      /og:image" content="https:\/\/a\.pages\.dev\/assets\/\w+\.webp"/,
    );
    assert.equal(String(out["assets/how.mp4"]), "v");
    a.design.pages[0].blocks.at(-1).link = "/media/p/gone.mp4";
    assert.throws(
      () => bundle({ "index.html": canvas(a) }, "", dir),
      /missing/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("video plans are cleaned, limited and rejected when too thin", () => {
  const s = {
    seconds: 99,
    caption: "Tap <b>",
    html: '<h1 onclick="x()">A</h1><script>1</script><img src="{{icon}}">',
  };
  const b = storyboard({ css: "</style><x>", scenes: [s, s, s] }, product());
  assert.equal(b.scenes[0].seconds, 9);
  assert(
    !/<script/.test(b.scenes[0].html) && b.scenes[0].html.includes("BBBB"),
  );
  assert(!b.css.includes("</style"));
  assert(scenePage(b, b.scenes[0]).includes("Tap &lt;b&gt;"));
  assert.throws(() => storyboard({ scenes: [s] }, product()), /too few/);
});
test("a plan renders to a playable video with moving frames", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-video-"));
  try {
    const scene = {
      seconds: 2.5,
      caption: "Go",
      html: '<div class="b"></div>',
    };
    const board = storyboard(
      {
        css: "@keyframes m{to{transform:translateX(900px)}}.b{width:200px;height:200px;background:red;animation:m 2s linear both}",
        scenes: [scene, scene, scene],
      },
      product(),
    );
    const { video, poster, seconds } = await renderVideo(board, dir, "t");
    assert.equal(seconds, 7.5);
    assert.equal(fs.readFileSync(video).subarray(4, 8).toString(), "ftyp");
    const { data, info } = await sharp(poster)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (x, y) => data[(y * info.width + x) * info.channels + 1];
    assert(
      at(50, 100) > 200 && at(1000, 100) < 60,
      "animation did not advance",
    );
    assert.deepEqual(fs.readdirSync(dir).sort(), ["t.jpg", "t.mp4"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
