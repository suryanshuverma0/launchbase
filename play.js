import { GoogleAuth } from "google-auth-library";
export function readReport(bytes, pkg) {
  const raw = Buffer.from(bytes);
  const text = raw
    .toString(raw[1] === 0 || raw[0] === 255 ? "utf16le" : "utf8")
    .replace(/^\uFEFF/, "");
  const [head, ...lines] = text.trim().split(/\r?\n/);
  // Country reports contain ISO country codes, package names, dates and integer fields.
  const columns = (s) => s.split(",").map((x) => x.replaceAll('"', "").trim());
  const keys = columns(head),
    i = keys.indexOf("Daily Device Installs"),
    j = keys.indexOf("Daily Device Uninstalls");
  if (i < 0 || j < 0) throw Error("Unexpected install report columns");
  const days = {};
  for (const line of lines) {
    const row = columns(line),
      date = row[keys.indexOf("Date")];
    if (
      row[keys.indexOf("Package Name")] !== pkg ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    )
      continue;
    const entry = (days[date] ??= { installs: 0, uninstalls: 0 });
    entry.installs += Number(row[i]) || 0;
    entry.uninstalls += Number(row[j]) || 0;
  }
  return days;
}
export async function playReport(pkg, credentials) {
  const bucket = process.env.PLAY_REPORT_BUCKET;
  if (!/^pubsite_prod_rev_\d+$/.test(bucket || ""))
    throw Error(
      "Configure PLAY_REPORT_BUCKET in .env to load Play Console reports.",
    );
  const auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/devstorage.read_only"],
  });
  const client = await auth.getClient();
  const now = new Date(),
    month = now.toISOString().slice(0, 7).replace("-", "");
  const name = "stats/installs/installs_" + pkg + "_" + month + "_country.csv";
  const { data } = await client.request({
    url:
      "https://storage.googleapis.com/storage/v1/b/" +
      bucket +
      "/o/" +
      encodeURIComponent(name) +
      "?alt=media",
    responseType: "arraybuffer",
  });
  return readReport(data, pkg);
}
