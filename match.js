// Derive a palette locally. Images stay in the browser when matching a style.
async function sample(src) {
  if (!src) return null;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext("2d");
  ctx.drawImage(image, 0, 0, 48, 48);
  const { data } = ctx.getImageData(0, 0, 48, 48);
  const colors = new Map();
  let light = 0,
    n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, alpha] = data.subarray(i, i + 4);
    if (alpha < 200) continue;
    n++;
    light += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const k = [r, g, b].map((x) => Math.floor(x / 24)).join(",");
    const batch = colors.get(k) || [0, 0, 0, 0];
    batch[0] += r;
    batch[1] += g;
    batch[2] += b;
    batch[3]++;
    colors.set(k, batch);
  }
  return {
    dark: n ? light / n < 128 : false,
    wide: image.width > image.height,
    colors: [...colors.values()]
      .sort((a, b) => b[3] - a[3])
      .map(([r, g, b, n]) => [r / n, g / n, b / n]),
  };
}
export async function matchApp(a) {
  const [icon, screen] = await Promise.all(
    [a.icon, a.shots[0]].map((src) => sample(src).catch(() => null)),
  );
  if (!icon && !screen) return {};
  const palette = [...(icon?.colors || []), ...(screen?.colors || [])];
  const rgb = palette.find(
    (x) => Math.max(...x) - Math.min(...x) > 56 && Math.max(...x) > 95,
  );
  const lightness = (arr) =>
    arr
      .map((x) => Math.pow((x / 255 + 0.055) / 1.055, 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  if (rgb)
    while (lightness(rgb) > 0.18) for (let i = 0; i < 3; i++) rgb[i] *= 0.95;
  const color = rgb
    ? "#" + rgb.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")
    : a.color;
  return { dark: (screen || icon).dark, color, wide: screen?.wide };
}
