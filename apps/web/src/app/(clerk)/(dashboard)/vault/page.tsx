"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { Upload, Image as ImageIcon, Mic, Video, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MemoryGrid } from "@/components/vault/memory-grid";
import { MemorialChat } from "@/components/vault/memorial-chat";
import type { MemoryItem } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

export default function VaultPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [showChat, setShowChat] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"],
      "audio/*": [".mp3", ".wav", ".m4a", ".ogg"],
      "video/*": [".mp4", ".mov", ".webm"],
    },
    onDrop: async (acceptedFiles) => {
      setUploading(true);
      for (const file of acceptedFiles) {
        try {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/api/vault/upload`,
            { method: "POST", body: formData }
          );

          if (response.ok) {
            const data = await response.json();
            setMemories((prev) => [...prev, data.memory]);
          }
        } catch (err) {
          console.error("Upload failed:", err);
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
        <div className="flex items-center justify-between">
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
        <MemoryGrid memories={memories} />
      )}

      {/* Memorial chat modal */}
      <AnimatePresence>
        {showChat && (
          <MemorialChat
            memories={memories}
            onClose={() => setShowChat(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
