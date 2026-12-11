import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "hashthecash_bearer_token";
const USER_KEY = "hashthecash_user_profile";

export type StoredUser = {
  name: string;
  email: string;
};

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:3000";

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (!token) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
  } else {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  }
}

export async function getStoredUser(): Promise<StoredUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as StoredUser;
    } catch {
      // ignore parse error
    }
  }
  const token = await getToken();
  if (!token) return null;
  const res = await fetch(`${API_URL}/api/auth/get-session`, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (data?.user?.email) {
    const profile: StoredUser = {
      name: data.user.name || "User",
      email: data.user.email,
    };
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(profile));
    return profile;
  }
  return null;
}

async function persistAuthResponse(res: Response, data: any) {
  const bearer = res.headers.get("set-auth-token");
  const token = bearer ?? data?.token ?? null;
  if (!token) {
    throw new Error("Server did not return a bearer token. Check bearer() plugin.");
  }
  await setToken(token);
  if (data?.user?.email) {
    await SecureStore.setItemAsync(
      USER_KEY,
      JSON.stringify({
        name: data.user.name || "User",
        email: data.user.email,
      })
    );
  }
}

export async function signInEmail(email: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: API_URL,
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(data?.message ?? "Invalid email or password.");
  }

  await persistAuthResponse(res, data);
  return data;
}

export async function signUpEmail(name: string, email: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: API_URL,
    },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(data?.message ?? "Could not create account.");
  }

  await persistAuthResponse(res, data);
  return data;
}

export async function signOutMobile() {
  const token = await getToken();
  if (token) {
    await fetch(`${API_URL}/api/auth/sign-out`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }
  await setToken(null);
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    await setToken(null);
    throw new Error("UNAUTHORIZED");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(data?.error)
      ? data.error.join(", ")
      : data?.error ?? data?.message ?? "Request failed";
    throw new Error(msg);
  }
  return data as T;
}