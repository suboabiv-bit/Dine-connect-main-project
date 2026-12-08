const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

export const API_BASE_URL = (
  configuredApiUrl ||
  "https://dine-connect-main-project-production.up.railway.app"
).replace(/\/+$/, "");

export const apiFetch = (input, init = {}) =>
  globalThis.fetch(input, { ...init, credentials: "include" });
