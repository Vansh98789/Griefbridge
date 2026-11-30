"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Image as ImageIcon, Mic, Video, FileText, CheckCircle, Loader2, Pencil, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { memoryTitle } from "@/lib/memories";
import { DeleteButton } from "@/components/shared/delete-button";
import type { MemoryItem } from "@griefbridge/shared";

interface MemoryGridProps {
  memories: MemoryItem[];
  /** Open a memory in the larger viewer. */
  onOpen?: (id: string) => void;
  onDelete?: (id: string) => void | Promise<void>;
  /** Saves a new caption. Should throw if saving fails so the editor stays open. */
  onCaptionSave?: (id: string, caption: string) => void | Promise<void>;
}

const typeConfig = {
  photo: { icon: ImageIcon, color: "text-blue-400", bg: "bg-blue-500/10" },
  voice_memo: { icon: Mic, color: "text-green-400", bg: "bg-green-500/10" },
  video: { icon: Video, color: "text-purple-400", bg: "bg-purple-500/10" },
  text: { icon: FileText, color: "text-candle-400", bg: "bg-candle-500/10" },
};

function CaptionEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (caption: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const trimmed = value.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onSave(trimmed);
    } catch {
      setSaving(false); // keep the editor open so the text isn't lost
    }
  };

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <input
        autoFocus
        value={value}
        maxLength={300}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") onCancel();
        }}
        placeholder="Who, where, what was happening…"
        aria-label="Note about this memory"
        className="w-full bg-transparent border-b border-purple-400/30 text-xs py-1 focus:outline-none focus:border-purple-400"
      />
      <div className="flex gap-3 text-[11px]">
        <button
          type="button"
          onClick={save}
          disabled={saving || !value.trim()}
          className="text-purple-300 hover:text-purple-200 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className="text-muted-foreground hover:text-foreground">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function MemoryGrid({ memories, onOpen, onDelete, onCaptionSave }: MemoryGridProps) {
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <div>
      <p className="text-sm text-muted-foreground mb-4">
        {memories.length} {memories.length === 1 ? "memory" : "memories"} preserved
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {memories.map((memory, i) => {
          const config = typeConfig[memory.type] ?? typeConfig.text;
          return (
            <motion.div
              key={memory.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-4 hover:border-purple-400/30 transition-colors group"
            >
              {/* Preview: opens the larger viewer */}
              <button
                type="button"
                onClick={() => onOpen?.(memory.id)}
                disabled={!onOpen}
                aria-label={`Open ${memoryTitle(memory)}`}
                className="block w-full text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 disabled:cursor-default"
              >
                {memory.type === "photo" && memory.fileUrl ? (
                  <div className="aspect-square rounded-lg overflow-hidden mb-3 bg-muted">
                    <img
                      src={memory.fileUrl}
                      alt={memory.content ?? memory.caption ?? "Memory"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ) : (
                  <div
                    className={cn(
                      "relative aspect-square rounded-lg flex items-center justify-center mb-3",
                      config.bg
                    )}
                  >
                    <config.icon className={cn("w-8 h-8", config.color)} />
                    {(memory.type === "voice_memo" || memory.type === "video") && (
                      <span className="absolute bottom-2 right-2 rounded-full bg-background/70 p-1.5">
                        <Play className={cn("w-3 h-3", config.color)} />
                      </span>
                    )}
                  </div>
                )}
              </button>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {editingId === memory.id && onCaptionSave ? (
                    <CaptionEditor
                      initial={memory.caption ?? ""}
                      onCancel={() => setEditingId(null)}
                      onSave={async (caption) => {
                        await onCaptionSave(memory.id, caption);
                        setEditingId(null);
                      }}
                    />
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-medium truncate">
                          {memory.caption ?? memory.type.replace("_", " ")}
                        </p>
                        {onCaptionSave && (
                          <button
                            type="button"
                            onClick={() => setEditingId(memory.id)}
                            aria-label="Add or edit a note"
                            className="text-muted-foreground/60 hover:text-purple-300 shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {memory.content && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                          {memory.content}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {new Date(memory.uploadedAt).toLocaleDateString()}
                      </p>
                    </>
                  )}
                </div>
                {memory.processed ? (
                  <CheckCircle className="w-3.5 h-3.5 text-green-400 shrink-0" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin shrink-0" />
                )}
              </div>

              {onDelete && (
                <div className="flex justify-end mt-3">
                  <DeleteButton label="this memory" onConfirm={() => onDelete(memory.id)} />
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
