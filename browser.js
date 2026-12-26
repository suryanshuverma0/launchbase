// One hidden Chrome window for product screenshots and video frames.
import dns from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { chromium } from "playwright";
export async function withBrowser(fn) {
  const browser = await chromium.launch({ channel: "chrome" }).catch((e) => {
    console.error("Chrome failed:", e.message);
    throw Error("Google Chrome is needed for this step and could not start");
  });
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}
const known = new Map();
async function isPublic(host) {
  if (!known.has(host))
    known.set(
      host,
      dns.lookup(host.replace(/^\[|\]$/g, "")).then(
        ({ address }) => ipaddr.process(address).range() === "unicast",
        () => false,
      ),
    );
  return known.get(host);
}
export async function screenshot(url) {
  return withBrowser(async (browser) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    // A public page must not reach private addresses on this network.
    await context.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      return u.protocol === "https:" && (await isPublic(u.hostname))
        ? route.continue()
        : route.abort();
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 25000 });
    await page.waitForTimeout(900);
    const info = await page.evaluate(() => ({
      text: document.body.innerText,
      height: document.documentElement.scrollHeight,
      points: [...document.querySelectorAll("h2,h3")]
        .map((h) => h.innerText.replace(/\s+/g, " ").trim())
        .filter((s) => s.length > 7 && s.length < 90)
        .slice(0, 6),
    }));
    const images = [];
    const stops = Math.min(4, Math.ceil(info.height / 860));
    for (let i = 0; i < stops; i++) {
      await page.evaluate(
        (y) => scrollTo({ top: y, behavior: "instant" }),
        stops > 1 ? ((info.height - 860) * i) / (stops - 1) : 0,
      );
      await page.waitForTimeout(350);
      images.push(await page.screenshot({ type: "png" }));
    }
    return { text: info.text, points: info.points, images };
  });
}
