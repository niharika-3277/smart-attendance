import axios from "axios";

const API_ROOT = (process.env.REACT_APP_API_BASE || "http://127.0.0.1:8000").replace(/\/+$/, "");

const KEY = {
  access: "access_token",
  refresh: "refresh_token",
  user: "user",
  role: "role",
};

const ROLES = ["admin", "student"];

export const SESSION_EVENT = "attendance:session-changed";

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function remove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

function notifySessionChanged() {
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function getSession() {
  const access = read(KEY.access);
  const refresh = read(KEY.refresh);
  const role = read(KEY.role);

  let user = null;
  try {
    user = JSON.parse(read(KEY.user) || "null");
  } catch {
    user = null;
  }

  return {
    access,
    refresh,
    role,
    user,
    isAuthenticated: Boolean(access && refresh && ROLES.includes(role)),
  };
}

export function saveSession({ access, refresh, role, user }) {
  write(KEY.access, access);
  write(KEY.refresh, refresh);
  write(KEY.role, role);
  write(KEY.user, JSON.stringify(user || null));
  notifySessionChanged();
}

export function updateSessionUser(patch) {
  const { user } = getSession();
  write(KEY.user, JSON.stringify({ ...(user || {}), ...patch }));
  notifySessionChanged();
}

export function clearSession() {
  Object.values(KEY).forEach(remove);
  notifySessionChanged();
}

export function homePathFor(role) {
  return role === "admin" ? "/AdminDashboard" : "/StudentDashboard";
}

function forceLogout() {
  clearSession();
  if (window.location.pathname !== "/") {
    window.location.replace("/");
  }
}

const api = axios.create({
  baseURL: `${API_ROOT}/api/`,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = read(KEY.access);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

function refreshAccessToken() {
  if (!refreshPromise) {
    const refresh = read(KEY.refresh);
    if (!refresh) {
      return Promise.reject(new Error("No refresh token"));
    }
    refreshPromise = axios
      .post(`${API_ROOT}/api/token/refresh/`, { refresh })
      .then((response) => {
        write(KEY.access, response.data.access);
        if (response.data.refresh) {
          write(KEY.refresh, response.data.refresh);
        }
        return response.data.access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const AUTH_CALLS = /send-otp|verify-otp|token\/refresh/;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status !== 401 || !original || original._retry || AUTH_CALLS.test(original.url || "")) {
      return Promise.reject(error);
    }

    if (!read(KEY.refresh)) {
      if (read(KEY.access)) forceLogout();
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      const access = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${access}`;
      return api(original);
    } catch (refreshError) {
      forceLogout();
      return Promise.reject(refreshError);
    }
  }
);

function flatten(value) {
  if (Array.isArray(value)) {
    return value.map(flatten).filter(Boolean).join(" ");
  }
  if (value && typeof value === "object") {
    return Object.values(value).map(flatten).filter(Boolean).join(" ");
  }
  return value == null ? "" : String(value);
}

export function getFieldErrors(error) {
  const errors = error?.response?.data?.errors;
  if (!errors || typeof errors !== "object" || Array.isArray(errors)) {
    return {};
  }
  return Object.fromEntries(Object.entries(errors).map(([key, value]) => [key, flatten(value)]));
}

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error?.response) {
    return error?.request
      ? "Cannot reach the server. Check your connection and try again."
      : fallback;
  }

  const { status, data } = error.response;

  if (status === 429) {
    return "Too many attempts. Please wait a minute and try again.";
  }

  if (data && typeof data === "object") {
    if (typeof data.error === "string") return data.error;
    if (typeof data.detail === "string") return data.detail;
    const message = flatten(data.errors ?? data);
    if (message) return message;
  }

  if (status >= 500) {
    return "Server error. Please try again later.";
  }
  return fallback;
}

export default api;