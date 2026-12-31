import { ApiErrorResponse } from "@sdp/shared";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001/api/v1";

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (typeof window !== "undefined") {
    if (token) {
      localStorage.setItem("sdp_access_token", token);
    } else {
      localStorage.removeItem("sdp_access_token");
    }
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof window !== "undefined") {
    accessToken = localStorage.getItem("sdp_access_token");
  }
  return accessToken;
}

interface RequestOptions extends RequestInit {
  retryOn401?: boolean;
}

async function refreshAccessToken(): Promise<string | null> {
  try {
    const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (refreshRes.ok) {
      const refreshData = await refreshRes.json();
      const newToken = refreshData.data?.accessToken;
      if (newToken) {
        setAccessToken(newToken);
        return newToken;
      }
    }
  } catch {
    // Refresh failed
  }
  setAccessToken(null);
  return null;
}

function resolveUrl(endpoint: string): string {
  return endpoint.startsWith("http")
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
}

async function fetchWithAuth(
  endpoint: string,
  options: RequestOptions = {},
  isFormData = false
): Promise<Response> {
  const { retryOn401 = true, headers = {}, ...rest } = options;
  const url = resolveUrl(endpoint);
  const token = getAccessToken();

  const requestHeaders: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers as Record<string, string>),
  };

  const response = await fetch(url, {
    credentials: "include",
    headers: requestHeaders,
    ...rest,
  });

  if (response.status === 401 && retryOn401 && !endpoint.includes("/auth/refresh")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return fetchWithAuth(endpoint, { ...options, retryOn401: false }, isFormData);
    }
  }

  return response;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const response = await fetchWithAuth(endpoint, options, false);

  if (response.status === 204) {
    return {} as T;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorResponse = data as ApiErrorResponse;
    const error = new Error(
      errorResponse.error?.message || `Request failed with status ${response.status}`
    ) as Error & { code?: string; details?: unknown; status: number };
    error.code = errorResponse.error?.code || "UNKNOWN_ERROR";
    error.details = errorResponse.error?.details;
    error.status = response.status;
    throw error;
  }

  return data as T;
}

export async function apiUpload<T>(
  endpoint: string,
  formData: FormData
): Promise<T> {
  const response = await fetchWithAuth(
    endpoint,
    { method: "POST", body: formData },
    true
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorResponse = data as ApiErrorResponse;
    const error = new Error(
      errorResponse.error?.message || `Upload failed with status ${response.status}`
    ) as Error & { code?: string; details?: unknown; status: number };
    error.code = errorResponse.error?.code || "UNKNOWN_ERROR";
    error.details = errorResponse.error?.details;
    error.status = response.status;
    throw error;
  }

  return data as T;
}

export async function apiDownload(endpoint: string, filename: string): Promise<void> {
  const response = await fetchWithAuth(endpoint, { method: "GET" }, true);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const errorResponse = data as ApiErrorResponse;
    throw new Error(
      errorResponse.error?.message || `Download failed with status ${response.status}`
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
