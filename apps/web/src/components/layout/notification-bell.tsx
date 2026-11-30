"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { localDateString } from "@/lib/dates";
import { readApiError, useApi } from "@/lib/use-api";
import type { AppNotification } from "@griefbridge/shared";

/**
 * The bell in the top bar. It lists tasks that are coming up or past their date, and important
 * alerts from documents. Wording is deliberately calm, and anything can be dismissed.
 */
export function NotificationBell() {
  const api = useApi();
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const response = await api(`/api/notifications?today=${localDateString()}`);
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      setNotes(data.notifications);
      setFailed(false);
    } catch (err) {
      console.error("Failed to load notifications:", err);
      setFailed(true);
    }
  }, [api]);

  // Load on arrival and whenever the tab comes back into view.
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  // Close with Escape or a click outside the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  // Hide right away, save in the background, and reload if saving fails.
  const dismiss = async (keys: string[]) => {
    setNotes((prev) => prev.filter((n) => !keys.includes(n.key)));
    try {
      const response = await api("/api/notifications/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys: keys.slice(0, 50) }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
    } catch (err) {
      console.error("Failed to dismiss notifications:", err);
      load();
    }
  };

  const count = notes.length;
  const label = count > 0 ? `Notifications, ${count} to look at` : "Notifications";

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        className="relative"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
      >
        <Bell className="w-4 h-4" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-candle-500 text-[10px] leading-4 font-medium text-white text-center">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto glass-card rounded-xl p-2 z-50 shadow-lg"
        >
          <div className="flex items-center justify-between px-2 py-1.5">
            <h3 className="font-serif text-sm font-semibold">A gentle look</h3>
            {count > 1 && (
              <button
                type="button"
                onClick={() => dismiss(notes.map((n) => n.key))}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Dismiss all
              </button>
            )}
          </div>

          {failed && count === 0 && (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Couldn&apos;t check just now. It will try again when you come back to this tab.
            </p>
          )}
          {!failed && count === 0 && (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Nothing needs your attention right now. Take all the time you need.
            </p>
          )}

          <ul>
            {notes.map((note) => (
              <li key={note.key} className="flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-muted/30">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 w-2 h-2 rounded-full shrink-0",
                    note.severity === "attention" ? "bg-candle-400" : "bg-muted-foreground/50"
                  )}
                />
                <Link href={note.href} onClick={() => setOpen(false)} className="flex-1 min-w-0">
                  <p className="text-sm leading-snug">{note.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{note.body}</p>
                </Link>
                <button
                  type="button"
                  onClick={() => dismiss([note.key])}
                  aria-label={`Dismiss: ${note.title}`}
                  className="text-muted-foreground/60 hover:text-foreground shrink-0 mt-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
