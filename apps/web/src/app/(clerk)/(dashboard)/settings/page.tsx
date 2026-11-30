"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  Download,
  Gauge,
  MessageCircleHeart,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { UsageResponse } from "@griefbridge/shared";
import { Button } from "@/components/ui/button";
import { readApiError, useApi } from "@/lib/use-api";
import { useProfile } from "@/lib/use-profile";
import {
  canConfirmDelete,
  dataRecipients,
  DELETE_WORD,
  exportFileName,
  geminiTier,
  SHARED_ON_PURPOSE,
  WHAT_THE_AI_DOES_NOT_GET,
} from "@/lib/privacy";

export const dynamic = "force-dynamic";

interface Removed {
  documents: number;
  memories: number;
  tasks: number;
  drafts: number;
  conversations: number;
  files: number;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export default function SettingsPage() {
  const api = useApi();
  const { profile, loaded } = useProfile();
  const tier = geminiTier(process.env.NEXT_PUBLIC_GEMINI_TIER);

  const [usage, setUsage] = useState<UsageResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/usage");
        if (!response.ok) throw new Error(await readApiError(response));
        const data: UsageResponse = await response.json();
        if (!cancelled) setUsage(data);
      } catch (err) {
        // The numbers are a courtesy; the page works without them.
        console.error("Failed to load usage:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const [kept, setKept] = useState<{ enabled: boolean; savedCount: number } | null>(null);
  const [keptBusy, setKeptBusy] = useState(false);
  const [keptError, setKeptError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/conversations");
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        if (!cancelled) setKept({ enabled: !!data.enabled, savedCount: data.savedCount ?? 0 });
      } catch (err) {
        console.error("Failed to load conversation setting:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const changeKeeping = async (enabled: boolean) => {
    setKeptBusy(true);
    setKeptError(null);
    try {
      const response = await api("/api/conversations/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      setKept({ enabled: !!data.enabled, savedCount: data.savedCount ?? 0 });
    } catch (err) {
      console.error("Failed to change conversation setting:", err);
      setKeptError(err instanceof Error ? err.message : "We couldn't save that change just now.");
    } finally {
      setKeptBusy(false);
    }
  };

  const clearKept = async () => {
    setKeptBusy(true);
    setKeptError(null);
    try {
      const response = await api("/api/conversations", { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      setKept((prev) => (prev ? { ...prev, savedCount: 0 } : prev));
      setConfirmClear(false);
    } catch (err) {
      console.error("Failed to delete saved conversation:", err);
      setKeptError(err instanceof Error ? err.message : "We couldn't delete that just now.");
    } finally {
      setKeptBusy(false);
    }
  };

  const [downloading, setDownloading] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [removeOpen, setRemoveOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);

  const downloadEverything = async () => {
    setDownloading(true);
    setDownloadError(null);
    setDownloadMessage(null);
    try {
      const response = await api("/api/account/export");
      if (!response.ok) throw new Error(await readApiError(response));
      // The file needs the signed-in request, so it is fetched here and saved from memory.
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = exportFileName();
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadMessage("Your copy has been saved to your downloads.");
    } catch (err) {
      console.error("Failed to export:", err);
      setDownloadError(err instanceof Error ? err.message : "We couldn't prepare your copy just now.");
    } finally {
      setDownloading(false);
    }
  };

  const removeEverything = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      const response = await api("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: DELETE_WORD }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      setRemoved((await response.json()).removed);
      setRemoveOpen(false);
      setTyped("");
    } catch (err) {
      console.error("Failed to remove everything:", err);
      setRemoveError(err instanceof Error ? err.message : "We couldn't remove everything just now.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-serif text-3xl font-semibold flex items-center gap-3 mb-2">
          <SettingsIcon className="w-8 h-8 text-candle-400" />
          Settings
        </h1>
        <p className="text-muted-foreground">
          What you share here is yours. This page shows where it goes, and lets you take a copy or
          remove it, whenever you like.
        </p>
      </motion.div>

      {/* Details about who was lost */}
      <section className="glass-card rounded-2xl p-6">
        <h2 className="font-serif text-lg font-semibold mb-2">Who you&apos;re remembering</h2>
        <p className="text-sm text-muted-foreground">
          {!loaded
            ? "…"
            : profile?.lovedOneName
              ? `${profile.lovedOneName} is saved here. `
              : "No name is saved. That's completely fine. "}
          <Link
            href="/onboarding?edit=1"
            className="text-candle-400 hover:text-candle-300 underline-offset-2 hover:underline"
          >
            {profile ? "Change these details" : "Add details"}
          </Link>
        </p>
      </section>

      {/* Where the information goes */}
      <section className="glass-card rounded-2xl p-6">
        <h2 className="font-serif text-lg font-semibold mb-1 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-candle-400" />
          Where your information goes
        </h2>
        <p className="text-sm text-muted-foreground mb-5">
          To read your documents and reply to you, GriefBridge uses other services. Here is what
          each one receives.
        </p>
        <ul className="space-y-5">
          {dataRecipients(tier).map((recipient) => (
            <li key={recipient.id}>
              <h3 className="text-sm font-medium">{recipient.name}</h3>
              <ul className="mt-1.5 space-y-1 list-disc pl-5">
                {recipient.sees.map((line) => (
                  <li key={line} className="text-xs text-muted-foreground leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
              <p
                className={`text-xs mt-2 leading-relaxed ${
                  recipient.id === "gemini" && tier === "free" ? "text-orange-300" : "text-muted-foreground/80"
                }`}
              >
                {recipient.note}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-6 border-t border-border/30 pt-4 space-y-1.5">
          {WHAT_THE_AI_DOES_NOT_GET.map((line) => (
            <p key={line} className="text-xs text-muted-foreground leading-relaxed">
              {line}
            </p>
          ))}
          <p className="text-xs text-muted-foreground leading-relaxed">{SHARED_ON_PURPOSE}</p>
        </div>
      </section>

      {/* Keeping the conversation */}
      {kept && (
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-serif text-lg font-semibold mb-2 flex items-center gap-2">
            <MessageCircleHeart className="w-5 h-5 text-candle-400" />
            Keep my conversation
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            When this is on, your conversation with the Companion is saved so you can come back to
            it later. It&apos;s off unless you turn it on. While it&apos;s on, earlier messages are
            sent to Google Gemini again as the conversation continues, just like the messages on
            your screen are today. Turning it off stops saving, and what was already saved stays
            until you delete it here.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={() => changeKeeping(!kept.enabled)}
              disabled={keptBusy}
              aria-pressed={kept.enabled}
            >
              {kept.enabled ? "Stop keeping my conversation" : "Keep my conversation"}
            </Button>
            <span role="status" className="text-xs text-muted-foreground">
              {kept.enabled ? "On." : "Off."}{" "}
              {kept.savedCount > 0 ? `${plural(kept.savedCount, "message is", "messages are")} saved.` : "Nothing is saved."}
            </span>
          </div>
          {kept.savedCount > 0 &&
            (confirmClear ? (
              <div role="alertdialog" aria-label="Confirm deleting the saved conversation" className="mt-4 flex flex-wrap items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  Delete everything saved from the Companion? This can&apos;t be undone.
                </span>
                <Button
                  onClick={clearKept}
                  disabled={keptBusy}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  Yes, delete it
                </Button>
                <Button variant="ghost" onClick={() => setConfirmClear(false)} disabled={keptBusy}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                onClick={() => setConfirmClear(true)}
                className="mt-3 text-red-300 hover:bg-red-500/10"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete what&apos;s saved
              </Button>
            ))}
          {keptError && (
            <p role="alert" className="text-sm text-red-300 mt-3">
              {keptError}
            </p>
          )}
        </section>
      )}

      {/* Fair use */}
      {usage?.enabled && (
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-serif text-lg font-semibold mb-1 flex items-center gap-2">
            <Gauge className="w-5 h-5 text-candle-400" />
            Fair use
          </h2>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            GriefBridge runs on shared services, so each day has a generous allowance. Most people
            never come close, and it renews on its own. Here is what you have used in the last 24
            hours.
          </p>
          <ul className="space-y-1.5">
            {usage.usage.map((row) => (
              <li key={row.kind} className="text-xs text-muted-foreground flex justify-between gap-4">
                <span className="capitalize">{row.label}</span>
                <span>
                  {row.usedToday} of {row.perDay}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* A copy of everything */}
      <section className="glass-card rounded-2xl p-6">
        <h2 className="font-serif text-lg font-semibold mb-2">Take a copy with you</h2>
        <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
          Download a file with everything saved about you: your details, documents and what was
          read from them, tasks, drafts, and the notes and transcripts of your memories. Links to
          your original files are included, and they stop working after about an hour.
        </p>
        <Button onClick={downloadEverything} disabled={downloading} variant="outline">
          <Download className="w-4 h-4 mr-2" />
          {downloading ? "Preparing your copy…" : "Download everything"}
        </Button>
        {downloadMessage && (
          <p role="status" className="text-xs text-candle-300 mt-3">
            {downloadMessage}
          </p>
        )}
        {downloadError && (
          <p role="alert" className="text-sm text-red-300 mt-3">
            {downloadError}
          </p>
        )}
      </section>

      {/* Removing everything */}
      <section className="glass-card rounded-2xl p-6 border-red-500/20">
        <h2 className="font-serif text-lg font-semibold mb-2">Remove everything</h2>

        {removed ? (
          <div role="status" className="text-sm text-muted-foreground leading-relaxed">
            <p className="mb-2">
              Everything has been removed: {plural(removed.documents, "document", "documents")},{" "}
              {plural(removed.memories, "memory", "memories")}, {plural(removed.tasks, "task", "tasks")},{" "}
              {plural(removed.drafts, "draft", "drafts")}, {plural(removed.conversations ?? 0, "saved message", "saved messages")} and {plural(removed.files, "stored file", "stored files")}.
            </p>
            <p>
              Take all the time you need.{" "}
              <Link href="/dashboard" className="text-candle-400 hover:text-candle-300 hover:underline">
                Back to GriefBridge
              </Link>
              . To close your sign-in account as well, use Manage account in the profile menu.
            </p>
          </div>
        ) : !removeOpen ? (
          <>
            <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
              This removes every document, memory, task, draft, saved conversation and detail you&apos;ve saved, along
              with the stored files. It can&apos;t be undone, so you may want to download a copy first.
            </p>
            <Button
              variant="outline"
              onClick={() => setRemoveOpen(true)}
              className="border-red-500/30 text-red-300 hover:bg-red-500/10"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Remove everything…
            </Button>
          </>
        ) : (
          <div role="alertdialog" aria-label="Confirm removing everything" className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Once removed, this can&apos;t be brought back. If you&apos;re sure, type{" "}
              <span className="font-mono text-foreground">{DELETE_WORD}</span> below.
            </p>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-label={`Type ${DELETE_WORD} to confirm`}
              autoComplete="off"
              className="w-full max-w-xs bg-card border border-border rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400/40"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={removeEverything}
                disabled={!canConfirmDelete(typed) || removing}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {removing ? "Removing…" : "Remove everything for good"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setRemoveOpen(false);
                  setTyped("");
                  setRemoveError(null);
                }}
                disabled={removing}
              >
                Keep everything
              </Button>
            </div>
          </div>
        )}
        {removeError && (
          <p role="alert" className="text-sm text-red-300 mt-3">
            {removeError}
          </p>
        )}
      </section>
    </div>
  );
}
