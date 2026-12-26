export function upload(route: string, csv: string, name = "uji.csv", headers: Record<string, string> = {}) {
  const form = new FormData();
  form.append("file", new File([csv], name, { type: "text/csv" }));
  return new Request(`http://localhost${route}`, { method: "POST", body: form, headers });
}

export function jsonRequest(route: string, method: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost${route}`, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...headers },
  });
}
