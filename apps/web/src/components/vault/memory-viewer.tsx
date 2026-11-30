"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  mediaKind,
  memoryText,
  memoryTitle,
  neighbourIndex,
  typeLabel,
  unplayableMessage,
} from "@/lib/memories";
import type { MemoryItem } from "@griefbridge/shared";

interface MemoryViewerProps {
  memories: MemoryItem[];
  /** Position of the memory being shown. */
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /**
   * Fetches fresh links. Links expire after about an hour, so a file that fails to load is
   * retried once with a new link before the viewer gives up.
   */
  onRefreshLinks: () => void | Promise<void>;
}

/**
 * A larger view of one memory: the photo, or a player for a voice memo or video, with its
 * written details. Arrow keys (or the buttons) move between memories; Escape closes.
 */
export function MemoryViewer({
  memories,
  index,
  onIndexChange,
  onClose,
  onRefreshLinks,
}: MemoryViewerProps) {
  const memory = memories[index];
  const dialogRef = useRef<HTMLDivElement>(null);
  const refreshedFor = useRef<Set<string>>(new Set());
  const [failedId, setFailedId] = useState<string | null>(null);

  const total = memories.length;
  const kind = memory ? mediaKind(memory) : "none";
  const failed = memory !== undefined && failedId === memory.id;

  // Take focus when opened, and give it back to what opened the viewer when closed.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  // Keyboard: Escape closes; arrows move. Arrows are left alone while a player has focus, since
  // they seek within a recording.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.target instanceof HTMLMediaElement || total < 2) return;
      if (e.key === "ArrowLeft") onIndexChange(neighbourIndex(total, index, -1));
      if (e.key === "ArrowRight") onIndexChange(neighbourIndex(total, index, 1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, total, onClose, onIndexChange]);

  if (!memory) return null;

  // First failure: the link has probably expired, so ask for fresh ones. Second: say so kindly.
  const handleMediaError = async () => {
    if (!refreshedFor.current.has(memory.id)) {
      refreshedFor.current.add(memory.id);
      await onRefreshLinks();
    } else {
      setFailedId(memory.id);
    }
  };

  const text = memoryText(memory);
  const title = memoryTitle(memory);
  const altText = memory.content?.trim() || title;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-background/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ scale: 0.97, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto glass-card rounded-3xl border-purple-400/20 focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-border/30">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-semibold truncate">{title}</h3>
            <p className="text-xs text-muted-foreground mt-1">
              {typeLabel(memory.type)} · {new Date(memory.uploadedAt).toLocaleDateString()}
              {total > 1 && ` · ${index + 1} of ${total}`}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-5">
          {/* The file itself */}
          {kind === "image" && !failed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={memory.fileUrl ?? memory.id}
              src={memory.fileUrl ?? ""}
              alt={altText}
              onError={handleMediaError}
              className="max-h-[60vh] w-auto max-w-full mx-auto rounded-xl object-contain"
            />
          )}
          {kind === "audio" && !failed && (
            <audio
              key={memory.fileUrl ?? memory.id}
              src={memory.fileUrl ?? undefined}
              controls
              preload="metadata"
              onError={handleMediaError}
              className="w-full"
              aria-label={`Recording: ${title}`}
            />
          )}
          {kind === "video" && !failed && (
            <video
              key={memory.fileUrl ?? memory.id}
              src={memory.fileUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              onError={handleMediaError}
              className="max-h-[60vh] w-full rounded-xl bg-black"
              aria-label={`Video: ${title}`}
            />
          )}

          {failed && (
            <p className="text-sm text-muted-foreground leading-relaxed">{unplayableMessage(kind)}</p>
          )}
          {kind === "none" && (
            <p className="text-sm text-muted-foreground leading-relaxed">
              The original file wasn&apos;t kept, so only the details are shown here.
            </p>
          )}

          {memory.fileUrl && (
            <a
              href={memory.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-purple-300 hover:text-purple-200"
            >
              <ExternalLink className="w-3 h-3" />
              Open the original
            </a>
          )}

          {/* What was written about it */}
          {text && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5">{text.label}</p>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{text.text}</p>
            </div>
          )}
        </div>

        {/* Moving between memories */}
        {total > 1 && (
          <div className="flex items-center justify-between border-t border-border/30 p-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onIndexChange(neighbourIndex(total, index, -1))}
              aria-label="Previous memory"
            >
              <ChevronLeft className="w-4 h-4 mr-1" /> Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onIndexChange(neighbourIndex(total, index, 1))}
              aria-label="Next memory"
            >
              Next <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
