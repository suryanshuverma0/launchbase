import { day } from "./metrics";
export function example() {
  const apps = ["Orchid", "Waveform", "Papertrail"].map((name, i) => ({
    id: String(i),
    name,
    domain: name.toLowerCase() + ".example",
    category: ["Android app", "Product", "Website"][i],
  }));
  let events = [],
    seed = 81;
  function rnd(n) {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((seed / 2147483647) * n);
  }
  for (let i = 0; i < 180; i++)
    for (
      let j = 0,
        n =
          10 +
          rnd(23) +
          Math.floor(22 * Math.abs(Math.sin(i / 5))) +
          (i < 30 ? 12 : 0);
      j < n;
      j++
    ) {
      const app = String(rnd(3)),
        visitor = String(rnd(950)),
        session = i + "-" + j;
      let t =
        Math.floor(Date.now() / day) * day -
        i * day +
        rnd(Math.max(1, i ? day - 90000 : (Date.now() % day) - 90000));
      const source =
        "v2|" +
        [
          "Google",
          "Direct",
          "Google",
          "Reddit",
          "Instagram",
          "Direct",
          "Bing",
          "YouTube",
        ][rnd(8)] +
        "|" +
        ["Mobile", "Desktop", "Mobile", "Tablet"][rnd(4)] +
        "|" +
        ["Chrome", "Firefox", "Chrome", "Safari"][rnd(4)] +
        "|" +
        ["", "Launch", "", "Social", ""][rnd(5)];
      function push(action, path = "/", ref = source) {
        events.push({
          app,
          visitor,
          session,
          ts: new Date((t += 3000)).toISOString(),
          action,
          path,
          source: ref,
        });
      }
      push("view");
      if (rnd(4)) push("scroll50");
      if (rnd(2)) push("scroll90");
      const path = ["/features", "/about", "/pricing", "/guide", "/features"][
        rnd(5)
      ];
      if (rnd(3)) {
        push("view", path);
        if (!rnd(4)) push("click", path, "click|Learn more");
        if (!rnd(5))
          app === "0" ? push("play", path) : push("link", path, "goal|Sign up");
      }
    }
  return {
    apps,
    events: events.sort((a, b) => a.ts.localeCompare(b.ts)),
    demo: true,
  };
}
