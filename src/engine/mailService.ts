/**
 * Client-side mail service — 100% browser, zero backend.
 *
 * Mode 1 (live): optional EmailJS REST API when {serviceId, templateId,
 * publicKey} are saved in Settings (localStorage "cognitoplan_emailjs").
 * Mode 2 (default): Demo Mail Preview — the composed email is stored and
 * surfaced in an in-app modal; login is never blocked.
 */
import type { PersistedState } from "../services/schema";
import { formatDisplay, diffDays, todayKey } from "./dates";
import { formatTime } from "./energy";

// ─── EmailJS config ─────────────────────────────────────────────────────────

export interface EmailJsConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

const EMAILJS_KEY = "cognitoplan_emailjs";

export function getEmailJsConfig(): EmailJsConfig | null {
  try {
    const raw = localStorage.getItem(EMAILJS_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<EmailJsConfig>;
    if (c.serviceId && c.templateId && c.publicKey) {
      return {
        serviceId: c.serviceId,
        templateId: c.templateId,
        publicKey: c.publicKey,
      };
    }
  } catch {
    // corrupted config → treat as unset
  }
  return null;
}

export function saveEmailJsConfig(c: EmailJsConfig | null) {
  try {
    if (c) localStorage.setItem(EMAILJS_KEY, JSON.stringify(c));
    else localStorage.removeItem(EMAILJS_KEY);
  } catch {
    // storage unavailable — live mode simply stays off
  }
}

// ─── Demo mail preview (pub/sub) ────────────────────────────────────────────

export interface DemoMail {
  id: string;
  to: string;
  subject: string;
  /** 6-digit OTP / reset code when the mail carries one. */
  code: string | null;
  body: string;
  sentAt: string;
  /** "demo" = preview only; "live" = actually sent via EmailJS. */
  delivered: "demo" | "live";
  /** Set when a live send was attempted but fell back to demo. */
  liveError?: string;
}

type DemoMailListener = (mail: DemoMail) => void;
const listeners = new Set<DemoMailListener>();

function mailId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `mail-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function subscribeDemoMail(cb: DemoMailListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emitDemoMail(mail: DemoMail) {
  for (const cb of listeners) {
    try {
      cb(mail);
    } catch {
      // a broken listener must not break mail flow
    }
  }
}

// ─── OTP codes (in-memory, 10-minute expiry) ────────────────────────────────

interface PendingCode {
  code: string;
  purpose: "verify" | "reset";
  expiresAt: number;
}
const pendingCodes = new Map<string, PendingCode>(); // key: `${purpose}:${email}`
const CODE_TTL = 10 * 60 * 1000;

function generateCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ─── Sending ────────────────────────────────────────────────────────────────

interface OutgoingMail {
  to: string;
  subject: string;
  message: string;
  code?: string | null;
}

export type SendResult =
  | { mode: "live" }
  | { mode: "demo"; mail: DemoMail };

async function sendViaEmailJs(
  cfg: EmailJsConfig,
  mail: OutgoingMail
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: cfg.serviceId,
        template_id: cfg.templateId,
        user_id: cfg.publicKey,
        template_params: {
          to_email: mail.to,
          subject: mail.subject,
          message: mail.message,
          code: mail.code ?? "",
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: `EmailJS HTTP ${res.status} ${text.slice(0, 120)}`.trim() };
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "network error",
    };
  }
}

/**
 * Send (or preview) an email. Never throws, never blocks the UI.
 * Live mode requires a complete EmailJS config; any failure → demo preview.
 */
export async function sendMail(mail: OutgoingMail): Promise<SendResult> {
  const cfg = getEmailJsConfig();
  if (cfg) {
    const res = await sendViaEmailJs(cfg, mail);
    if (res.ok) return { mode: "live" };
    // Fall through to demo preview with the error noted.
    const demo: DemoMail = {
      id: mailId(),
      to: mail.to,
      subject: mail.subject,
      code: mail.code ?? null,
      body: mail.message,
      sentAt: new Date().toISOString(),
      delivered: "demo",
      liveError: res.error,
    };
    emitDemoMail(demo);
    return { mode: "demo", mail: demo };
  }

  const demo: DemoMail = {
    id: mailId(),
    to: mail.to,
    subject: mail.subject,
    code: mail.code ?? null,
    body: mail.message,
    sentAt: new Date().toISOString(),
    delivered: "demo",
  };
  emitDemoMail(demo);
  return { mode: "demo", mail: demo };
}

// ─── Transactional emails ───────────────────────────────────────────────────

export async function sendVerificationCode(
  to: string,
  name: string
): Promise<{ code: string } & SendResult> {
  const code = generateCode();
  pendingCodes.set(`verify:${to.toLowerCase()}`, {
    code,
    purpose: "verify",
    expiresAt: Date.now() + CODE_TTL,
  });
  const result = await sendMail({
    to,
    subject: "Verify your CognitoPlan email",
    code,
    message:
      `Hi ${name || "there"},\n\n` +
      `Your CognitoPlan verification code is:\n\n  ${code}\n\n` +
      `Enter it on the sign-up screen to finish creating your account. ` +
      `The code expires in 10 minutes.\n\n` +
      `— CognitoPlan · runs entirely in your browser`,
  });
  return { code, ...result };
}

export async function sendWelcomeMail(to: string, name: string) {
  return sendMail({
    to,
    subject: "Welcome to CognitoPlan",
    message:
      `Hi ${name || "there"},\n\n` +
      `Your account is ready. CognitoPlan builds a cognitive-load-aware ` +
      `study schedule that runs 100% in your browser — no account server, ` +
      `no tracking.\n\n` +
      `Quick start:\n` +
      `  1. Add your topics with exam dates\n` +
      `  2. Tag each with Heavy / Medium / Light load\n` +
      `  3. Let the scheduler place sessions in your peak-energy windows\n\n` +
      `— CognitoPlan`,
  });
}

export async function sendResetCode(to: string): Promise<SendResult> {
  const code = generateCode();
  pendingCodes.set(`reset:${to.toLowerCase()}`, {
    code,
    purpose: "reset",
    expiresAt: Date.now() + CODE_TTL,
  });
  return sendMail({
    to,
    subject: "Reset your CognitoPlan password",
    code,
    message:
      `Your CognitoPlan password reset code is:\n\n  ${code}\n\n` +
      `Enter it with your new password on the sign-in screen. ` +
      `The code expires in 10 minutes. If you didn't request this, ` +
      `you can ignore this email.\n\n— CognitoPlan`,
  });
}

export function verifyEmailCode(
  to: string,
  purpose: "verify" | "reset",
  code: string
): boolean {
  const key = `${purpose}:${to.toLowerCase()}`;
  const pending = pendingCodes.get(key);
  if (!pending || pending.expiresAt < Date.now()) {
    pendingCodes.delete(key);
    return false;
  }
  const ok = pending.code === code.trim();
  if (ok) pendingCodes.delete(key);
  return ok;
}

// ─── Schedule summary email ─────────────────────────────────────────────────

/** Build the plain-text study plan + exam countdown shared by email & mailto. */
export function scheduleEmailContent(
  state: Pick<PersistedState, "topics" | "blocks">
): {
  subject: string;
  body: string;
} {
  const topicById = new Map(state.topics.map((t) => [t.id, t]));
  const today = todayKey();
  const upcoming = state.blocks
    .filter((b) => b.status !== "compressed" && b.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.slotIndex - b.slotIndex)
    .slice(0, 60);

  const nearestExam = state.topics
    .map((t) => t.examDate)
    .sort()[0];
  const daysLeft = nearestExam ? diffDays(today, nearestExam) : null;

  const lines: string[] = [];
  lines.push(`Your CognitoPlan study schedule`);
  lines.push(`Generated ${new Date().toLocaleString()}`);
  lines.push("");
  if (daysLeft !== null) {
    lines.push(
      `Exam countdown: ${daysLeft} day${daysLeft === 1 ? "" : "s"} until your nearest exam (${formatDisplay(nearestExam!)})`
    );
    lines.push("");
  }
  if (upcoming.length === 0) {
    lines.push("No upcoming sessions — add topics to generate your plan.");
  } else {
    let lastDate = "";
    for (const b of upcoming) {
      const topic = topicById.get(b.topicId);
      if (!topic) continue;
      if (b.date !== lastDate) {
        lastDate = b.date;
        lines.push(`${formatDisplay(b.date).toUpperCase()}`);
      }
      const status = b.status === "completed" ? " [done]" : "";
      lines.push(
        `  ${formatTime(b.startMin)}  ${topic.title} — ${topic.subject} · ${topic.load} load${status}`
      );
    }
  }
  lines.push("");
  lines.push("— CognitoPlan · cognitive-load-aware scheduling, in your browser");

  const subject = `My CognitoPlan schedule — ${upcoming.length} upcoming session${upcoming.length === 1 ? "" : "s"}`;
  return { subject, body: lines.join("\n") };
}

export async function sendScheduleMail(
  to: string,
  state: Pick<PersistedState, "topics" | "blocks">
): Promise<SendResult> {
  const { subject, body } = scheduleEmailContent(state);
  return sendMail({ to, subject, message: body });
}

/** mailto: fallback — opens the user's default mail app pre-filled. */
export function scheduleMailtoUrl(
  to: string,
  state: Pick<PersistedState, "topics" | "blocks">
): string {
  const { subject, body } = scheduleEmailContent(state);
  return (
    `mailto:${encodeURIComponent(to)}` +
    `?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(body)}`
  );
}
