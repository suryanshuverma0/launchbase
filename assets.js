import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
// Move embedded pictures and local videos into cacheable files so pages stay small.
export function bundle(files, site, media) {
  const out = {};
  const keep = (type, data) => {
    const body = Buffer.from(data, "base64");
    const name =
      "assets/" +
      createHash("sha256").update(body).digest("hex").slice(0, 16) +
      "." +
      type.replace("jpeg", "jpg");
    out[name] = body;
    return "/" + name;
  };
  const data = /data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)/g;
  for (const [name, text] of Object.entries(files)) {
    out[name] = !name.endsWith(".html")
      ? text
      : text
          .replace(
            /(content="|"image":")data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)/g,
            (_, before, type, body) => before + site + keep(type, body),
          )
          .replace(data, (_, type, body) => keep(type, body))
          .replace(
            /\/media\/([\w-]+)\/([\w-]+\.(?:mp4|jpg))/g,
            (_, id, file) => {
              const from = path.join(media, id, file);
              if (!fs.existsSync(from))
                throw Error(
                  "The how-it-works video is missing. Make it again.",
                );
              out["assets/" + file] = fs.readFileSync(from);
              return "/assets/" + file;
            },
          );
  }
  return out;
}
