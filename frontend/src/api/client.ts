import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody, User } from './types';

// The access token lives only in memory (never localStorage), so injected scripts can't read it from storage.
let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

// Called when a refresh fails: the session is over, the app must show the login page.
let onSessionExpired: () => void = () => {};
export const setOnSessionExpired = (fn: () => void) => {
  onSessionExpired = fn;
};

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`,
  withCredentials: true, // send the httpOnly refresh cookie to /api/auth/*
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One refresh at a time. Refresh tokens rotate, so two parallel refreshes with the same cookie
// would make the second one fail and log the user out. Everyone shares the in-flight request instead
// (5 requests failing together, or React StrictMode running the startup effect twice).
let refreshing: Promise<{ accessToken: string; user: User }> | null = null;

export function refreshSession(): Promise<{ accessToken: string; user: User }> {
  refreshing ??= axios
    .post<{ accessToken: string; user: User }>(`${import.meta.env.VITE_API_URL ?? ''}/api/auth/refresh`, null, {
      withCredentials: true,
    })
    .then(({ data }) => {
      setAccessToken(data.accessToken);
      return data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

// Silent refresh: on a 401 from a normal route, get a new access token and retry the request once.
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const isAuthRoute = original?.url?.startsWith('/auth/');

    if (error.response?.status !== 401 || !original || original._retried || isAuthRoute) {
      throw error;
    }
    original._retried = true;

    try {
      const { accessToken: token } = await refreshSession();
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch {
      setAccessToken(null);
      onSessionExpired();
      throw error;
    }
  },
);

// Turns any thrown error into something the UI can show
export function apiError(err: unknown): ApiErrorBody {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    if (err.response?.data?.message) return err.response.data;
    if (!err.response) return { message: 'Cannot reach the server. Is the API running?' };
  }
  return { message: 'Something went wrong' };
}
