"use client";

import { motion } from "framer-motion";
import { Image as ImageIcon, Mic, Video, FileText, CheckCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MemoryItem } from "@griefbridge/shared";

interface MemoryGridProps {
  memories: MemoryItem[];
}

const typeConfig = {
  photo: { icon: ImageIcon, color: "text-blue-400", bg: "bg-blue-500/10" },
  voice_memo: { icon: Mic, color: "text-green-400", bg: "bg-green-500/10" },
  video: { icon: Video, color: "text-purple-400", bg: "bg-purple-500/10" },
  text: { icon: FileText, color: "text-candle-400", bg: "bg-candle-500/10" },
};

export function MemoryGrid({ memories }: MemoryGridProps) {
  return (
    <div>
      <p className="text-sm text-muted-foreground mb-4">
        {memories.length} {memories.length === 1 ? "memory" : "memories"} preserved
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {memories.map((memory, i) => {
          const config = typeConfig[memory.type];
          return (
            <motion.div
              key={memory.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-4 hover:border-purple-400/30 transition-colors group cursor-pointer"
            >
              {/* Preview */}
              {memory.type === "photo" && memory.fileUrl ? (
                <div className="aspect-square rounded-lg overflow-hidden mb-3 bg-muted">
                  <img
                    src={memory.fileUrl}
                    alt={memory.caption ?? "Memory"}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              ) : (
                <div
                  className={cn(
                    "aspect-square rounded-lg flex items-center justify-center mb-3",
                    config.bg
                  )}
                >
                  <config.icon className={cn("w-8 h-8", config.color)} />
                </div>
              )}

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium truncate">
                    {memory.caption ?? memory.type.replace("_", " ")}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {new Date(memory.uploadedAt).toLocaleDateString()}
                  </p>
                </div>
                {memory.processed ? (
                  <CheckCircle className="w-3.5 h-3.5 text-green-400 shrink-0" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin shrink-0" />
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
