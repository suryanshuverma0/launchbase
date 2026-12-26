import { GoogleAuth } from "google-auth-library";
export function registerSearch(app, get, options) {
  app.get("/api/search/:id", async (req, res) => {
    res.json(await searchReport(await get(req.params.id)));
  });
}
export async function searchReport(a, credentials) {
  const domain = a.domain || a.published;
  const data = { domain };
  if (domain && (credentials || process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    try {
      const auth = new GoogleAuth({
        credentials,
        scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
      });
      const client = await auth.getClient();
      const root = "https://" + domain + "/";
      const sites =
        (
          await client.request({
            url: "https://www.googleapis.com/webmasters/v3/sites",
          })
        ).data.siteEntry || [];
      const property =
        sites.find((s) => s.siteUrl === root) ||
        sites.find(
          (s) =>
            s.siteUrl.startsWith("sc-domain:") &&
            (domain === s.siteUrl.slice(10) ||
              domain.endsWith("." + s.siteUrl.slice(10))),
        );
      if (!property) throw Error("No matching property");
      const date = (n) =>
        new Date(Date.now() - n * 86400000).toLocaleDateString("sv-SE", {
          timeZone: "America/Los_Angeles",
        });
      const r = await client.request({
        method: "POST",
        url:
          "https://www.googleapis.com/webmasters/v3/sites/" +
          encodeURIComponent(property.siteUrl) +
          "/searchAnalytics/query",
        data: {
          startDate: date(28),
          endDate: date(1),
          dimensions: ["query"],
          rowLimit: 25,
          dimensionFilterGroups: [
            {
              filters: [
                {
                  dimension: "page",
                  operator: "includingRegex",
                  expression: "^https://" + domain.replaceAll(".", "[.]") + "/",
                },
              ],
            },
          ],
        },
      });
      data.queries = r.data.rows || [];
    } catch {
      data.error =
        "Check Search Console property access and the Search Console API.";
    }
  }
  return data;
}
