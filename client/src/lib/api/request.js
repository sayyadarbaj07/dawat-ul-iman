export const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "https://dawat-ul-iman.onrender.com/api");

const RETRY_DELAYS_MS = [1500, 3000, 5000];
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

export async function request(path, options = {}, retries = RETRY_DELAYS_MS.length, attempt = 0) {
  const token = localStorage.getItem("dawat_token");
  const method = (options.method || "GET").toUpperCase();
  const canRetry = (method === "GET" || method === "HEAD") && retries > 0 && !options.signal?.aborted;
  
  const headers = {
    ...(options.headers || {}),
  };
  
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers,
      ...options,
    });
  } catch (err) {
    if (canRetry) {
      const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
      await new Promise((res) => setTimeout(res, delay));
      return request(path, options, retries - 1, attempt + 1);
    }
    const error = new Error(err.message === "Failed to fetch" ? "Server se connect nahi ho saka. Kripya check karein ki backend server chal raha hai." : err.message);
    throw error;
  }

  if (TRANSIENT_STATUSES.has(response.status) && canRetry) {
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
    await new Promise((res) => setTimeout(res, delay));
    return request(path, options, retries - 1, attempt + 1);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Only log out on genuine 401 authentication responses; never on 502/503/504 or network errors
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      localStorage.removeItem("dawat_token");
      localStorage.removeItem("dawat_user");
      window.dispatchEvent(new Event("dawat:auth-expired"));
    }
    const errorMsg = data?.error || data?.message || "Request failed";
    const error = new Error(errorMsg);
    error.response = { data };
    error.status = response.status;
    throw error;
  }

  return data;
}
