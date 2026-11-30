"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { Upload, Image as ImageIcon, Mic, Video, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MemoryGrid } from "@/components/vault/memory-grid";
import { MemorialChat } from "@/components/vault/memorial-chat";
import { MemoryViewer } from "@/components/vault/memory-viewer";
import { useApi, readApiError } from "@/lib/use-api";
import { useProfile } from "@/lib/use-profile";
import type { MemoryItem } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

export default function VaultPage() {
  const api = useApi();
  const { profile } = useProfile();
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewingIndex = viewingId ? memories.findIndex((m) => m.id === viewingId) : -1;

  // Links to the stored files expire after about an hour. The viewer asks for new ones if a
  // file stops loading.
  const refreshMemories = async () => {
    try {
      const response = await api("/api/vault/memories");
      if (!response.ok) return;
      const data = await response.json();
      setMemories([...(data.memories as MemoryItem[])].reverse());
    } catch (err) {
      console.error("Failed to refresh memory links:", err);
    }
  };

  const deleteMemory = async (id: string) => {
    try {
      const response = await api(`/api/vault/memories/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      console.error("Failed to delete memory:", err);
      setUploadError(err instanceof Error ? err.message : "Couldn't remove that memory.");
    }
  };

  // Throws on failure so the caption editor stays open and the text isn't lost.
  const saveCaption = async (id: string, caption: string) => {
    try {
      const response = await api(`/api/vault/memories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caption }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      setMemories((prev) => prev.map((m) => (m.id === id ? { ...m, ...data.memory } : m)));
    } catch (err) {
      console.error("Failed to save note:", err);
      setUploadError(err instanceof Error ? err.message : "Couldn't save that note.");
      throw err;
    }
  };

  // Load previously saved memories when the page opens
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/vault/memories");
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        // The API returns newest first; show oldest first like freshly uploaded ones
        if (!cancelled) setMemories([...(data.memories as MemoryItem[])].reverse());
      } catch (err) {
        console.error("Failed to load memories:", err);
        if (!cancelled) {
          setUploadError(
            err instanceof Error ? err.message : "Could not load your saved memories."
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"],
      "audio/*": [".mp3", ".wav", ".m4a", ".ogg"],
      "video/*": [".mp4", ".mov", ".webm"],
    },
    onDrop: async (acceptedFiles) => {
      setUploading(true);
      setUploadError(null);
      setNotices([]);
      for (const file of acceptedFiles) {
        try {
          const formData = new FormData();
          formData.append("file", file);

          const response = await api("/api/vault/upload", {
            method: "POST",
            body: formData,
          });

          if (response.ok) {
            const data = await response.json();
            setMemories((prev) => [...prev, data.memory]);
            if (Array.isArray(data.notices) && data.notices.length) {
              setNotices((prev) => [...prev, ...data.notices.map((n: string) => `${file.name}: ${n}`)]);
            }
          } else {
            setUploadError(`${file.name}: ${await readApiError(response)}`);
          }
        } catch (err) {
          console.error("Upload failed:", err);
          setUploadError(
            `${file.name}: ${err instanceof Error ? err.message : "Upload failed"}`
          );
        }
      }
      setUploading(false);
    },
  });

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-semibold flex items-center gap-3">
              <span className="text-3xl">📷</span>
              Memory Vault
            </h1>
            <p className="text-muted-foreground mt-1">
              Preserve their story. Upload memories, then talk to them.
            </p>
          </div>
          {memories.length >= 1 && (
            <Button
              onClick={() => setShowChat(true)}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              <MessageCircle className="w-4 h-4 mr-2" />
              Talk to Memorial
            </Button>
          )}
        </div>
      </motion.div>

      {/* How it works banner */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="glass-card rounded-xl p-5 mb-8 flex items-start gap-4"
      >
        <Sparkles className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium text-purple-300 mb-1">
            How the Memory Vault works
          </p>
          <p className="text-sm text-muted-foreground">
            Upload photos, voice memos, and videos. GriefBridge builds a memorial profile from
            what they left behind. When you{" "}
            <span className="text-purple-300">Talk to Memorial</span>, the AI draws on these
            memories to respond in their spirit — not to simulate them, but to help you feel close
            to what they meant to you.
          </p>
        </div>
      </motion.div>

      {/* Upload zone */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="mb-8"
      >
        <div
          {...getRootProps()}
          className={`
            border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200
            ${isDragActive
              ? "border-purple-400 bg-purple-500/10"
              : "border-border/50 hover:border-purple-400/50 hover:bg-purple-500/5"
            }
          `}
        >
          <input {...getInputProps()} />
          {uploading ? (
            <div className="flex flex-col items-center gap-3">
              <Sparkles className="w-8 h-8 text-purple-400 animate-pulse" />
              <p className="text-muted-foreground">Processing and embedding memories…</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="flex gap-3">
                <div className="p-3 rounded-xl bg-purple-500/10">
                  <ImageIcon className="w-5 h-5 text-purple-400" />
                </div>
                <div className="p-3 rounded-xl bg-purple-500/10">
                  <Mic className="w-5 h-5 text-purple-400" />
                </div>
                <div className="p-3 rounded-xl bg-purple-500/10">
                  <Video className="w-5 h-5 text-purple-400" />
                </div>
              </div>
              <div>
                <p className="text-lg font-medium mb-1">
                  {isDragActive ? "Drop memories here" : "Upload their memories"}
                </p>
                <p className="text-muted-foreground text-sm">
                  Photos, voice memos, videos — anything that captures who they were
                </p>
              </div>
            </div>
          )}
        </div>
        {uploadError && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {uploadError}
          </p>
        )}
        {notices.map((notice) => (
          <p key={notice} className="mt-2 text-sm text-candle-300">
            {notice}
          </p>
        ))}
      </motion.div>

      {/* Memory grid */}
      {memories.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-center py-16 text-muted-foreground"
        >
          <div className="text-5xl mb-4 opacity-50">📷</div>
          <p className="text-lg mb-2">The vault is empty</p>
          <p className="text-sm max-w-sm mx-auto">
            Upload a photo, voice recording, or video to start building their memorial.
            Every memory helps GriefBridge understand who they were.
          </p>
        </motion.div>
      ) : (
        <MemoryGrid
          memories={memories}
          onOpen={setViewingId}
          onDelete={deleteMemory}
          onCaptionSave={saveCaption}
        />
      )}

      {/* Larger view of one memory */}
      <AnimatePresence>
        {viewingIndex >= 0 && (
          <MemoryViewer
            memories={memories}
            index={viewingIndex}
            onIndexChange={(i) => setViewingId(memories[i]?.id ?? null)}
            onClose={() => setViewingId(null)}
            onRefreshLinks={refreshMemories}
          />
        )}
      </AnimatePresence>

      {/* Memorial chat modal */}
      <AnimatePresence>
        {showChat && (
          <MemorialChat
            memories={memories}
            lovedOneName={profile?.lovedOneName}
            onClose={() => setShowChat(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
