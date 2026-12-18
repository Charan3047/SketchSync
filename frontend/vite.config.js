import { defineConfig, loadEnv } from "vite";

export function publicBackendOrigin(env) {
  const value = env.VITE_BACKEND_ORIGIN?.trim() || env.BACKEND_ORIGIN?.trim();
  if (!value) return "";

  // Railway also displays the domain without its HTTPS scheme.
  const url = new URL(value.includes("://") ? value : "https://" + value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Use a public backend origin without credentials or a path.",
    );
  }
  return url.origin;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), [
    "VITE_BACKEND_ORIGIN",
    "BACKEND_ORIGIN",
  ]);
  return {
    // Only the public origin should be bundled, never other backend settings.
    define: {
      "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
        publicBackendOrigin(env),
      ),
    },
    server: {
      host: "127.0.0.1",
      proxy: {
        "/api": "http://127.0.0.1:8080",
        "/live": { target: "ws://127.0.0.1:8080", ws: true },
      },
    },
  };
});
