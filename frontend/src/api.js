let csrf;
// Desktop builds and the development proxy use the page origin.
export function backendUrl(path) {
  return new URL(path, import.meta.env?.VITE_BACKEND_ORIGIN || location.origin);
}

export async function api(
  path,
  body,
  method = body === undefined ? "GET" : "POST",
  retrySession = true,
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
  if (r.status === 403 && (path === "/signup" || path === "/login")) {
    // A login in another tab or an expired session can invalidate the form token.
    if (retrySession) {
      const session = await api("/session");
      if (session.user)
        throw Error("Another tab is signed in. Reload to continue.");
      return api(path, body, method, false);
    }
    throw Error(
      "Drawn couldn't keep your session. Open the board in your browser and allow cookies for this site, then try again.",
    );
  }
  const raw = await r.text();
  let data;
  try {
    data = raw && JSON.parse(raw);
  } catch {
    throw Error("Cannot reach Drawn. Check that Spring Boot is running.");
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
