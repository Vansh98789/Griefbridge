"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { X, FileText, Copy, Printer, Mail, RefreshCw, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/shared/delete-button";
import {
  buildMailto,
  CHECK_NUMBER,
  findPlaceholders,
  mailtoMayBeTooLong,
  printLetter,
} from "@/lib/letters";
import { readApiError, useApi } from "@/lib/use-api";
import type { ActionItem, EstateDocument, TaskDraft } from "@griefbridge/shared";

interface LetterDrafterProps {
  task: ActionItem;
  onClose: () => void;
  /** Marks the task complete (the page saves it). Only offered while the task is open. */
  onMarkComplete: () => void | Promise<void>;
}

/**
 * "Handle it for me": a first draft of a letter or email for one task. The user can edit it,
 * copy it, save it as a PDF, or open it in their email program. Nothing is sent from here.
 */
export function LetterDrafter({ task, onClose, onMarkComplete }: LetterDrafterProps) {
  const api = useApi();
  const base = `/api/estate/tasks/${task.id}/draft`;

  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [documents, setDocuments] = useState<EstateDocument[]>([]);
  const [documentId, setDocumentId] = useState(task.sourceDocumentId ?? "");
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [completed, setCompleted] = useState(task.completed);

  const dirty = draft !== null && (subject !== draft.subject || body !== draft.body);
  // Worked out from what is on screen, so it stays right as the user fills things in.
  const placeholders = useMemo(() => findPlaceholders(`${subject}\n${body}`), [subject, body]);
  const flaggedNumbers = useMemo(
    () => (`${subject}\n${body}`.split(CHECK_NUMBER).length - 1),
    [subject, body]
  );

  const show = (next: TaskDraft) => {
    setDraft(next);
    setSubject(next.subject);
    setBody(next.body);
  };

  // Load the saved draft (if any) and the user's documents.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [draftResponse, docsResponse] = await Promise.all([
          api(base),
          api("/api/estate/documents"),
        ]);
        if (!draftResponse.ok) throw new Error(await readApiError(draftResponse));
        const draftData = await draftResponse.json();
        if (!cancelled && draftData.draft) show(draftData.draft);
        if (docsResponse.ok && !cancelled) setDocuments((await docsResponse.json()).documents);
      } catch (err) {
        console.error("Failed to load the draft:", err);
        if (!cancelled) setError(err instanceof Error ? err.message : "Couldn't open this just now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, base]);

  const requestClose = () => {
    if (dirty) setConfirmingClose(true);
    else onClose();
  };

  // Close with Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const write = async (replace: boolean) => {
    setWriting(true);
    setError(null);
    setNotice(null);
    setConfirmingNew(false);
    try {
      const response = await api(`${base}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replace, ...(documentId ? { documentId } : {}) }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      show((await response.json()).draft);
    } catch (err) {
      console.error("Failed to write the draft:", err);
      setError(err instanceof Error ? err.message : "We couldn't write the draft just now.");
    } finally {
      setWriting(false);
    }
  };

  /** Saves edits. Returns true if they were saved. */
  const save = async (): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const response = await api(base, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      show((await response.json()).draft);
      setNotice("Saved.");
      return true;
    } catch (err) {
      console.error("Failed to save the draft:", err);
      setError(err instanceof Error ? err.message : "Couldn't save your changes.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setNotice("Copied. You can paste it into an email or a document.");
    } catch {
      setError("Couldn't copy automatically. You can select the text and copy it yourself.");
    }
  };

  const savePdf = () => {
    setError(null);
    try {
      printLetter(subject, body);
      setNotice("In the window that opens, choose “Save as PDF” as the printer.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open the print window.");
    }
  };

  const deleteDraft = async () => {
    try {
      const response = await api(base, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      setDraft(null);
      setSubject("");
      setBody("");
      setNotice(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove the draft.");
    }
  };

  const markComplete = async () => {
    await onMarkComplete();
    setCompleted(true);
    setNotice("Marked complete. Well done for getting through that.");
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Draft for ${task.title}`}
    >
      <motion.div
        initial={{ scale: 0.97, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto glass-card rounded-3xl border-candle-400/20"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-border/30">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
              <FileText className="w-5 h-5 text-candle-400 shrink-0" />
              Handle it for me
            </h3>
            <p className="text-xs text-muted-foreground mt-1 truncate">{task.title}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={requestClose} aria-label="Close">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-5">
          {loading && <p className="text-sm text-muted-foreground">Opening…</p>}

          {/* No draft yet */}
          {!loading && !draft && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                I can write a first draft of the letter or email for this. It only uses details found
                in your documents. Anything I don&apos;t know is left as a clearly marked
                [PLACEHOLDER] for you to fill in, and nothing is ever sent from here. You&apos;re
                always in charge of what goes out.
              </p>
              {documents.length > 0 && (
                <div>
                  <label htmlFor="draft-document" className="block text-xs text-muted-foreground mb-1.5">
                    Use details from
                  </label>
                  <select
                    id="draft-document"
                    value={documentId}
                    onChange={(e) => setDocumentId(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-candle-400/50"
                  >
                    <option value="">No document (I&apos;ll fill the details in)</option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.fileName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <Button
                onClick={() => write(false)}
                disabled={writing}
                className="bg-candle-500 hover:bg-candle-600 text-white"
              >
                {writing ? "Writing a draft…" : "Write a first draft"}
              </Button>
            </div>
          )}

          {/* The draft */}
          {!loading && draft && (
            <>
              <div>
                <label htmlFor="draft-subject" className="block text-xs text-muted-foreground mb-1.5">
                  Subject
                </label>
                <input
                  id="draft-subject"
                  value={subject}
                  maxLength={200}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-candle-400/50"
                />
              </div>
              <div>
                <label htmlFor="draft-body" className="block text-xs text-muted-foreground mb-1.5">
                  Letter
                </label>
                <textarea
                  id="draft-body"
                  value={body}
                  rows={14}
                  maxLength={6000}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-candle-400/50 resize-y"
                />
              </div>

              {placeholders.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">
                    Still to fill in before you send it
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {placeholders.map((p) => (
                      <span
                        key={p}
                        className="text-[11px] bg-candle-500/10 text-candle-300 border border-candle-400/20 rounded-full px-2.5 py-0.5"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {flaggedNumbers > 0 && (
                <p className="text-xs text-orange-300 leading-relaxed">
                  {flaggedNumbers === 1
                    ? "One number in this draft couldn't be matched to your documents, so it's marked for you to check."
                    : `${flaggedNumbers} numbers in this draft couldn't be matched to your documents, so they're marked for you to check.`}{" "}
                  Please look at them against the originals.
                </p>
              )}

              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1.5">
                  Where these details came from
                </p>
                {draft.sources.length === 0 ? (
                  <p className="text-xs text-muted-foreground/80">
                    No details from your documents were used, so everything specific is a placeholder.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {draft.sources.map((s) => (
                      <li key={`${s.from}:${s.fact}`} className="text-xs text-muted-foreground">
                        {s.fact} <span className="text-muted-foreground/60">— {s.from}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={copy}>
                  <Copy className="w-3.5 h-3.5 mr-1.5" /> Copy
                </Button>
                <Button size="sm" variant="outline" onClick={savePdf}>
                  <Printer className="w-3.5 h-3.5 mr-1.5" /> Save as PDF
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={buildMailto(subject, body)}>
                    <Mail className="w-3.5 h-3.5 mr-1.5" /> Open in email
                  </a>
                </Button>
                <Button
                  size="sm"
                  onClick={save}
                  disabled={!dirty || saving}
                  className="bg-candle-500 hover:bg-candle-600 text-white ml-auto"
                >
                  {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
                </Button>
              </div>
              {mailtoMayBeTooLong(subject, body) && (
                <p className="text-[11px] text-muted-foreground/80">
                  This letter is long, so your email program may cut it off. If it does, use Copy instead.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/30 pt-4">
                {!completed ? (
                  <Button size="sm" variant="ghost" onClick={markComplete} className="text-green-400">
                    <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> I&apos;ve sent it. Mark this task complete
                  </Button>
                ) : (
                  <span className="text-xs text-green-400">This task is complete.</span>
                )}

                {confirmingNew ? (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-muted-foreground">Replace this draft? Your edits will be lost.</span>
                    <button type="button" onClick={() => write(true)} disabled={writing} className="text-candle-300 hover:text-candle-200 font-medium">
                      Yes, write a new one
                    </button>
                    <button type="button" onClick={() => setConfirmingNew(false)} className="text-muted-foreground hover:text-foreground">
                      Keep this one
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setConfirmingNew(true)}
                      disabled={writing}
                      className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3 h-3 ${writing ? "animate-spin" : ""}`} />
                      {writing ? "Writing…" : "Write a new draft"}
                    </button>
                    <DeleteButton label="this draft" onConfirm={deleteDraft} />
                  </div>
                )}
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          {notice && !error && (
            <p role="status" className="text-xs text-candle-300">
              {notice}
            </p>
          )}

          {confirmingClose && (
            <div role="alertdialog" className="glass-card rounded-xl p-4 text-sm">
              <p className="text-muted-foreground mb-3">You have changes that aren&apos;t saved yet.</p>
              <div className="flex gap-4 text-xs">
                <button
                  type="button"
                  onClick={async () => {
                    if (await save()) onClose();
                    else setConfirmingClose(false);
                  }}
                  className="text-candle-300 hover:text-candle-200 font-medium"
                >
                  Save and close
                </button>
                <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground">
                  Close without saving
                </button>
                <button type="button" onClick={() => setConfirmingClose(false)} className="text-muted-foreground hover:text-foreground">
                  Keep editing
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
