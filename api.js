export async function api(path, body, method) {
  const r = await fetch("/api/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", "X-Portfolio": "local" },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && path !== "login")
    window.dispatchEvent(new Event("signin"));
  const x = await r.json();
  if (!r.ok) throw Error(x.error || "Request failed");
  return x;
}
