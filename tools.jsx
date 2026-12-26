import React, { useState } from "react";
import { Sparkles, Download, Film } from "lucide-react";
import { api } from "./main";
function loadImage(url) {
  return new Promise((resolve) => {
    let im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}
export function Studio({ a, go, notify }) {
  const [engine, selectEngine] = useState("ChatGPT (Codex)"),
    [writing, write] = useState(false);
  async function storyboard() {
    write(true);
    try {
      const result = await api("generate", {
        ...a,
        provider: engine,
        brief:
          "Analyze the app listing and write a video storyboard. Use a short opening hook for the headline, then three distinct scenes as features with at most six words each. Focus on real app functionality.",
      });
      edit(
        [
          result.headline,
          ...result.features,
          a.pkg ? "Get it on Google Play" : a.name,
        ].join("\n"),
      );
    } catch (e) {
      notify(e.message);
    } finally {
      write(false);
    }
  }
  const [url, set] = useState(""),
    [progress, show] = useState(null),
    [copy, edit] = useState(
      [
        a?.headline,
        ...(a?.features || []),
        a?.pkg ? "Get it on Google Play" : a?.name,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  if (!a)
    return (
      <section>
        <button onClick={() => go(4)}>Add an app to start</button>
      </section>
    );
  async function make() {
    show(0);
    try {
      const images = (await Promise.all(a.shots.map(loadImage))).filter(
        Boolean,
      );
      const lines = copy.split("\n").filter(Boolean).slice(0, 8);
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext("2d"),
        stream = canvas.captureStream(30),
        rec = new MediaRecorder(stream, { mimeType: "video/webm" }),
        chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        set(URL.createObjectURL(new Blob(chunks, { type: "video/webm" })));
        show(null);
      };
      const start = performance.now();
      rec.start();
      function frame(now) {
        const step = (now - start) / 2800,
          i = Math.floor(step),
          t = step - i;
        if (i >= lines.length) {
          rec.stop();
          return;
        }
        show(Math.floor((step / lines.length) * 100));
        const g = ctx.createLinearGradient(0, 0, 680, 1200);
        g.addColorStop(0, a.color);
        g.addColorStop(1, "#11122c");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 720, 1280);
        ctx.fillStyle = "#ffffff12";
        ctx.beginPath();
        ctx.arc(600 - 180 * t, 900, 420, 0, 7);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = "white";
        ctx.font = "bold 34px sans-serif";
        ctx.fillText(a.name, 360, 112, 610);
        ctx.save();
        ctx.globalAlpha = Math.min(1, 8 * t, 10 * (1 - t));
        ctx.translate(0, 50 * (1 - t) ** 5);
        const img = images[i % images.length];
        ctx.font = "bold 58px sans-serif";
        let rows = [""];
        for (const word of lines[i].split(" ")) {
          if (ctx.measureText(rows.at(-1) + word).width > 620) rows.push("");
          rows[rows.length - 1] += word + " ";
        }
        rows
          .slice(0, 5)
          .forEach((l, k) =>
            ctx.fillText(l.trim(), 360, (img ? 225 : 600) + 70 * k, 620),
          );
        if (img) {
          const h = Math.max(420, 900 - rows.length * 60),
            scale =
              Math.min(555 / img.width, h / img.height) * (0.94 + 0.06 * t),
            w = img.width * scale;
          ctx.drawImage(
            img,
            (720 - w) / 2,
            1210 - img.height * scale,
            w,
            img.height * scale,
          );
        }
        ctx.restore();
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    } catch (e) {
      show(null);
      notify("Video export needs WebM support. Use Chrome.");
    }
  }
  return (
    <div className="builder">
      <section className="form">
        <h2>{a.name} promo</h2>
        <p>Portrait video • 720 × 1280 • silent WebM</p>
        <label>
          Optional AI storyboard from app details
          <select value={engine} onChange={(e) => selectEngine(e.target.value)}>
            <option>ChatGPT (Codex)</option>
            <option>Claude</option>
          </select>
        </label>
        <button disabled={writing || progress !== null} onClick={storyboard}>
          <Sparkles />
          {writing ? "Analyzing…" : "Analyze and write scenes"}
        </button>
        <label>
          Scenes from your app • one per line
          <textarea
            style={{ height: 220 }}
            value={copy}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <small>
          Up to eight scenes, 2.8 seconds each. Keep this tab visible during
          export.{" "}
          {a.shots.length
            ? "Using available screenshots."
            : "Add screenshots in the builder for product shots."}
        </small>
        <button
          className="primary"
          disabled={!copy.trim() || progress !== null}
          onClick={make}
        >
          <Film />
          {progress === null ? "Generate video" : progress + "%"}
        </button>
        {url && (
          <a download={a.name + ".webm"} href={url} className="btn">
            <Download />
            Download video
          </a>
        )}
      </section>
      <section className="video">
        {url ? (
          <video controls src={url} />
        ) : (
          <div
            style={{
              background: "linear-gradient(140deg," + a.color + ",#11122c)",
            }}
          >
            <small>{a.name}</small>
            {copy.split("\n")[0]}
          </div>
        )}
      </section>
    </div>
  );
}
