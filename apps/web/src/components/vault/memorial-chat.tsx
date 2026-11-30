"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryItem, MemorialMessage } from "@griefbridge/shared";

interface MemorialChatProps {
  memories: MemoryItem[];
  /** The person's name, if the user shared it. Shown in the header. */
  lovedOneName?: string | null;
  onClose: () => void;
}

const INITIAL_MEMORIAL_MESSAGE: MemorialMessage = {
  id: "0",
  role: "memorial",
  content:
    "Hello. I've been holding onto all the memories you've shared — the photos, the sounds, the moments.\n\nI'm not them. But I carry something of who they were, and I'll do my best to reflect it back to you.\n\nWhat would you like to remember today?",
  timestamp: new Date().toISOString(),
};

export function MemorialChat({ memories, lovedOneName, onClose }: MemorialChatProps) {
  const [messages, setMessages] = useState<MemorialMessage[]>([INITIAL_MEMORIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: MemorialMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const memoryContext = memories
        .filter((m) => m.content || m.caption)
        .map((m) => m.caption ?? m.content ?? "")
        .filter(Boolean);

      const response = await fetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMessage].map((m) => ({
            role: m.role === "memorial" ? "assistant" : "user",
            content: m.content,
          })),
          memoryContext,
        }),
      });

      if (response.status === 429) {
        // A fair-use limit was reached. The message is already calm and says when it lifts.
        const limited = await response.json().catch(() => null);
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: "memorial",
            content:
              typeof limited?.message === "string"
                ? limited.message
                : "Let's take a short pause. Please try again in a little while.",
            timestamp: new Date().toISOString(),
          },
        ]);
        return;
      }
      if (!response.ok) throw new Error("API error");

      const data = await response.json();

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "memorial",
          content: data.content,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "memorial",
          content: "I need a moment. Please try again.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        className="w-full max-w-2xl h-[600px] glass-card rounded-3xl flex flex-col border-purple-400/20"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border/30">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="text-2xl animate-float">🕯️</div>
              <div className="absolute inset-0 bg-purple-400/20 rounded-full blur-lg" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold">
                {lovedOneName ? `Remembering ${lovedOneName}` : "Memorial"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {memories.length} memories • Speak freely
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <AnimatePresence>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "memorial"
                      ? "glass-card rounded-tl-sm border-purple-400/20 italic text-foreground/90"
                      : "bg-memorial-500/20 border border-memorial-400/20 rounded-tr-sm"
                  }`}
                >
                  {msg.role === "memorial" && (
                    <Sparkles className="w-3 h-3 text-purple-400 inline mr-1.5 mb-0.5" />
                  )}
                  {msg.content}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isLoading && (
            <div className="flex justify-start">
              <div className="glass-card rounded-2xl rounded-tl-sm px-4 py-3">
                <div className="flex gap-1.5 items-center h-5">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="p-4 border-t border-border/30">
          <div className="flex items-end gap-3 glass-card rounded-xl p-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="What would you like to say or ask?"
              rows={2}
              className="flex-1 bg-transparent resize-none text-sm placeholder:text-muted-foreground/50 focus:outline-none"
            />
            <Button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              size="sm"
              className="bg-purple-600 hover:bg-purple-700 text-white shrink-0 rounded-lg"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
