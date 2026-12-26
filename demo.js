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
      const source = [
        "Google",
        "Direct",
        "Google",
        "Reddit",
        "Instagram",
        "Direct",
        "Bing",
        "YouTube",
      ][rnd(8)];
      const visitorInfo = [
        ["Mobile", "Desktop", "Mobile", "Tablet"][rnd(4)],
        ["Chrome", "Firefox", "Chrome", "Safari"][rnd(4)],
        ["NP", "IN", "US", "NP", "GB"][rnd(5)],
        source,
        "",
        ["", "Launch", "", "Social", ""][rnd(5)],
      ].join("|");
      function push(action, path, source, at) {
        events.push({
          app,
          visitor,
          session,
          ts: new Date(t + at).toISOString(),
          action,
          path,
          source,
        });
      }
      // Opens a page, reads part of it for a while and maybe clicks a button.
      function open(path, page, stay, depth, click) {
        const send = (action, at, d, kind = action, label = "", to = "") =>
          push(
            action,
            path,
            ["j3", page, at, at, at >> 2, d, kind, label, to].join("|"),
            at,
          );
        push("view", path, "v3|" + page + "|" + visitorInfo, 0);
        if (depth >= 50) send("scroll50", stay >> 2, 50);
        if (depth >= 90) send("scroll90", stay >> 1, 90);
        if (click) send(click[0], stay - 900, depth, ...click.slice(1));
        send("link", stay, depth, "leave");
        t += stay + 400;
      }
      open("/", "a", 4000 + rnd(38000), 20 + rnd(80));
      if (rnd(3))
        open(
          ["/features", "/about", "/pricing", "/guide", "/features"][rnd(5)],
          "b",
          6000 + rnd(50000),
          30 + rnd(70),
          !rnd(4)
            ? [
                ["play", "play", "Get the app", "Google Play"],
                ["link", "cta", "View on GitHub", "GitHub"],
                ["link", "goal", "Sign up"],
              ][app]
            : !rnd(4) && ["link", "click", "Learn more"],
        );
    }
  return {
    apps,
    events: events.sort((a, b) => a.ts.localeCompare(b.ts)),
    demo: true,
  };
}
