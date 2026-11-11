"use client";

import { motion } from "framer-motion";
import { Heart, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";
import type { Message } from "@griefbridge/shared";

interface CompanionMessageProps {
  message: Message;
}

export function CompanionMessage({ message }: CompanionMessageProps) {
  const isAssistant = message.role === "assistant";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn(
        "flex items-start gap-3",
        !isAssistant && "flex-row-reverse"
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1",
          isAssistant
            ? "bg-candle-500/20"
            : "bg-memorial-500/20"
        )}
      >
        {isAssistant ? (
          <Heart className="w-4 h-4 text-candle-400" />
        ) : (
          <User className="w-4 h-4 text-memorial-400" />
        )}
      </div>

      {/* Bubble */}
      <div
        className={cn(
          "max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
          isAssistant
            ? "glass-card rounded-tl-sm text-foreground"
            : "bg-memorial-500/20 border border-memorial-400/20 rounded-tr-sm"
        )}
      >
        {isAssistant ? (
          <ReactMarkdown
            components={{
              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
              strong: ({ children }) => (
                <strong className="text-candle-300 font-semibold">{children}</strong>
              ),
            }}
          >
            {message.content}
          </ReactMarkdown>
        ) : (
          <p>{message.content}</p>
        )}
        <p className="text-[10px] text-muted-foreground/40 mt-2">
          {new Date(message.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
    </motion.div>
  );
}
