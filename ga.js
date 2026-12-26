import { GoogleAuth } from "google-auth-library";
export async function gaReport(a, credentials) {
  const auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/analytics.readonly"],
  });
  const client = await auth.getClient();
  const { data } = await client.request({
    url:
      "https://analyticsdata.googleapis.com/v1beta/properties/" +
      a.property +
      ":runReport",
    method: "POST",
    data: {
      dateRanges: [{ startDate: "29daysAgo", endDate: "today" }],
      metrics: ["activeUsers", "newUsers", "screenPageViews", "eventCount"].map(
        (name) => ({ name }),
      ),
    },
  });
  return data.rows?.[0]?.metricValues.map((x) => x.value) || [0, 0, 0, 0];
}
