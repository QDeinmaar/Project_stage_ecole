import { notifications } from "@mantine/notifications";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:8000";

export const api = axios.create({ baseURL: `${API_URL}/api`, withCredentials: true });

// The access token lives only in memory; the refresh token is an httpOnly cookie.
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;
let onSessionExpired: () => void = () => {};
export const setSessionExpiredHandler = (fn: () => void) => {
  onSessionExpired = fn;
};

export async function refreshAccess(): Promise<string | null> {
  refreshing ??= api
    .post("/auth/refresh/")
    .then((r) => {
      setAccessToken(r.data.access);
      return r.data.access as string;
    })
    .catch(() => {
      setAccessToken(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
  const isAuthCall = original?.url?.startsWith("/auth/");
  if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
    original._retry = true;
    const token = await refreshAccess();
    if (token) return api(original);
    onSessionExpired();
  }
  return Promise.reject(error);
});

/** Human-readable message from any API error (DRF field errors, service errors, network). */
export function errorMessage(err: unknown): string {
  const e = err as AxiosError<any>;
  if (!e?.response) return "Serveur injoignable. Vérifiez que l'API est démarrée.";
  const data = e.response.data;
  if (!data || typeof data !== "object") return `Erreur ${e.response.status}`;
  const parts: string[] = [];
  if (data.detail) parts.push(String(data.detail));
  if (Array.isArray(data.errors) && data.errors.length) parts.push(data.errors.join(" · "));
  for (const [k, v] of Object.entries(data)) {
    if (k === "detail" || k === "errors") continue;
    parts.push(`${k === "non_field_errors" ? "" : k + " : "}${Array.isArray(v) ? v.join(", ") : String(v)}`);
  }
  return parts.join("\n") || `Erreur ${e.response.status}`;
}

/** Field errors from a DRF 400 response, for Mantine forms. */
export function fieldErrors(err: unknown): Record<string, string> {
  const data = (err as AxiosError<any>)?.response?.data;
  if (!data || typeof data !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v) && typeof v[0] === "string") out[k] = v.join(", ");
  return out;
}

/** Open an authenticated file (PDF/XLSX) in a new tab or download it. */
export async function openFile(url: string, filename?: string) {
  let blob: Blob;
  try {
    blob = (await api.get(url, { responseType: "blob" })).data;
  } catch (e) {
    const err = e as AxiosError;
    let message = errorMessage(e);
    if (err.response?.data instanceof Blob) {
      // Error bodies arrive as blobs here: decode the JSON detail if there is one.
      try {
        message = JSON.parse(await err.response.data.text()).detail ?? message;
      } catch {
        message = `Erreur ${err.response.status}`;
      }
    }
    notifications.show({ color: "red", title: "Fichier indisponible", message });
    return;
  }
  const blobUrl = URL.createObjectURL(blob);
  if (filename) {
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    a.click();
  } else {
    window.open(blobUrl, "_blank");
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
