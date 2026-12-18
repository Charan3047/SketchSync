let csrf;
// Desktop builds and the development proxy use the page origin.
export function backendUrl(path) {
  return new URL(path, import.meta.env?.VITE_BACKEND_ORIGIN || location.origin);
}

export async function api(
  path,
  body,
  method = body === undefined ? "GET" : "POST",
) {
  const r = await fetch(backendUrl("/api" + path), {
    method,
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-TOKEN": csrf } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await r.text();
  let data;
  try {
    data = raw && JSON.parse(raw);
  } catch {
    throw Error("Cannot reach SketchSync. Check that Spring Boot is running.");
  }
  if (!r.ok)
    throw Error(
      data?.error ||
        "Request failed. Sign in again if your session has expired.",
    );
  if (data?.csrf) csrf = data.csrf;
  return data;
}
export function go(id) {
  location.assign(id ? "/?board=" + encodeURIComponent(id) : "/");
}
