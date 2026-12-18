/**
 * Browser-only account store — credentials live in localStorage, never sent
 * anywhere except the optional EmailJS delivery path. This is a local demo
 * auth layer: it gates the UI and proves the OTP flows, not real security.
 */

const ACCOUNT_KEY = "cognitoplan_account";
const SESSION_KEY = "cognitoplan_session";
export const GUEST_SESSION = "guest";

export interface Account {
  name: string;
  email: string;
  passHash: string;
  createdAt: string;
}

// ─── Password hashing (SHA-256; simple fallback for non-secure contexts) ────

async function sha256(text: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text)
    );
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // FNV-1a fallback — demo-grade only.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export async function hashPassword(pw: string): Promise<string> {
  return sha256(`cognitoplan:${pw}`);
}

// ─── Account persistence ────────────────────────────────────────────────────

export function getAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

function saveAccount(a: Account | null) {
  try {
    if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // storage unavailable
  }
}

// ─── Session ────────────────────────────────────────────────────────────────

export function getSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function setSession(email: string | null) {
  try {
    if (email) localStorage.setItem(SESSION_KEY, email);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  emitAuth();
}

// ─── Reactive session (for App gating) ─────────────────────────────────────

type AuthListener = () => void;
const authListeners = new Set<AuthListener>();
function emitAuth() {
  for (const cb of authListeners) cb();
}
export function subscribeAuth(cb: AuthListener): () => void {
  authListeners.add(cb);
  // Also reflect changes made in other tabs.
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    authListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

// ─── Auth operations ────────────────────────────────────────────────────────

export type AuthResult = { ok: true } | { ok: false; error: string };

export async function signUp(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required." };
  if (!isValidEmail(email)) return { ok: false, error: "Enter a valid email." };
  if (input.password.length < 6)
    return { ok: false, error: "Password must be at least 6 characters." };
  if (getAccount())
    return { ok: false, error: "An account already exists on this device." };

  const account: Account = {
    name,
    email,
    passHash: await hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  saveAccount(account);
  setSession(email);
  return { ok: true };
}

export async function signIn(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const account = getAccount();
  if (!account)
    return { ok: false, error: "No account found — create one first." };
  const email = input.email.trim().toLowerCase();
  if (email !== account.email.toLowerCase())
    return { ok: false, error: "Email doesn't match this device's account." };
  const hash = await hashPassword(input.password);
  if (hash !== account.passHash)
    return { ok: false, error: "Incorrect password." };
  setSession(email);
  return { ok: true };
}

export function signOut() {
  setSession(null);
}

export function continueAsGuest() {
  setSession(GUEST_SESSION);
}

export async function resetPassword(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<AuthResult> {
  const account = getAccount();
  if (!account)
    return { ok: false, error: "No account found on this device." };
  if (input.newPassword.length < 6)
    return { ok: false, error: "Password must be at least 6 characters." };
  if (account.email.toLowerCase() !== input.email.trim().toLowerCase())
    return { ok: false, error: "Email doesn't match this device's account." };

  // Caller verifies the OTP via mailService.verifyEmailCode first.
  account.passHash = await hashPassword(input.newPassword);
  saveAccount(account);
  return { ok: true };
}
