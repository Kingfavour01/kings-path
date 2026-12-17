"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StateView } from "@/lib/view";

export interface ActResult {
  ok: boolean;
  result?: Record<string, unknown>;
  error?: { code: string; message: string };
  replayed?: boolean;
}

type Tone = "info" | "ok" | "warn" | "error";
interface Toast {
  id: string;
  message: string;
  tone: Tone;
}

interface AppCtxValue {
  view: StateView | null;
  loading: boolean;
  loadError: string | null;
  busy: boolean;
  act: (path: string, body?: Record<string, unknown>, actionId?: string) => Promise<ActResult>;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  notify: (message: string, tone?: Tone) => void;
  chime: (kind: "xp" | "omen" | "level" | "deny") => void;
}

const AppCtx = createContext<AppCtxValue | null>(null);

export function useApp(): AppCtxValue {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

function newKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [view, setView] = useState<StateView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const viewRef = useRef<StateView | null>(null);
  viewRef.current = view;

  const notify = useCallback((message: string, tone: Tone = "info") => {
    const id = newKey();
    setToasts((t) => [...t.slice(-3), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4800);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 401) {
        setView(null);
        router.replace("/login");
        return;
      }
      let data: { ok?: boolean; view?: StateView } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data?.ok || !data.view) {
        const message = "The server could not open your ledger. Your saved progress is safe. Please try again.";
        setLoadError(message);
        notify(message, "error");
        return;
      }
      setView(data.view);
    } catch {
      const message = "Could not reach the server. Check your connection and try again. Your saved progress is safe.";
      setLoadError(message);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }, [notify, router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (view) document.documentElement.dataset.anim = view.profile.animationIntensity;
  }, [view]);

  const act = useCallback(
    async (path: string, body: Record<string, unknown> = {}, actionId?: string): Promise<ActResult> => {
      setBusy((b) => b + 1);
      try {
        const res = await fetch(path, {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": actionId || newKey() },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          router.replace("/login");
          return { ok: false, error: { code: "UNAUTHORIZED", message: "Please sign in again." } };
        }
        let data: { ok?: boolean; view?: StateView; result?: Record<string, unknown>; replayed?: boolean; error?: { code: string; message: string } } | null = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }
        if (!res.ok || !data?.ok) {
          const err = data?.error ?? { code: "NETWORK", message: "The server did not answer properly. Please try again." };
          notify(err.message, "error");
          return { ok: false, error: err };
        }
        if (data.view) setView(data.view);
        return { ok: true, result: data.result ?? {}, replayed: data.replayed };
      } catch {
        notify("Network error. Nothing was saved. Check your connection and try again.", "error");
        return { ok: false, error: { code: "NETWORK", message: "Network error" } };
      } finally {
        setBusy((b) => Math.max(0, b - 1));
      }
    },
    [notify, router],
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore; cookie is cleared server-side when reachable
    }
    router.replace("/");
  }, [router]);

  const chime = useCallback((kind: "xp" | "omen" | "level" | "deny") => {
    if (!viewRef.current?.profile.soundEnabled) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const notes: Record<string, number[]> = {
        xp: [392, 523.25],
        omen: [196, 293.66, 392],
        level: [392, 493.88, 587.33, 783.99],
        deny: [146.83],
      };
      (notes[kind] || notes.xp).forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "deny" ? "sawtooth" : "triangle";
        osc.frequency.value = freq;
        const t = now + i * 0.09;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
      setTimeout(() => ctx.close().catch(() => {}), 1200);
    } catch {
      // sound is a nicety; ignore autoplay errors
    }
  }, []);

  const value = useMemo<AppCtxValue>(
    () => ({ view, loading, loadError, busy: busy > 0, act, refresh, logout, notify, chime }),
    [view, loading, loadError, busy, act, refresh, logout, notify, chime],
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[100] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 md:bottom-6" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`fade-in rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${
              t.tone === "error"
                ? "border-danger/50 bg-danger-bg/95 text-danger-text"
                : t.tone === "ok"
                  ? "border-ok/40 bg-[#12210f]/95 text-[#c7ecc7]"
                  : t.tone === "warn"
                    ? "border-gold/40 bg-[#251d0f]/95 text-[#f0d9a8]"
                    : "border-line bg-panel2/95 text-ink"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppCtx.Provider>
  );
}
