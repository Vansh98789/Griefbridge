"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CompanionMessage } from "@/components/companion/companion-message";
import { EmotionalStateIndicator } from "@/components/companion/emotional-state-indicator";
import Link from "next/link";
import { readApiError, useApi } from "@/lib/use-api";
import { exchangePayload, lastEmotion, savedToMessages } from "@/lib/saved-conversation";
import type { Message, EmotionalContext, SavedConversation } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

const INITIAL_MESSAGE: Message = {
  id: "0",
  role: "assistant",
  content:
    "Hello. I'm glad you're here.\n\nThis space is yours — there's no right way to use it, and no timeline you need to follow. You can tell me anything: how you're feeling, what you're worried about, or just what today has been like.\n\nI'm here to listen, and when you're ready, I can also help you figure out what practical steps need to happen. But only when you're ready.\n\nWhat's on your mind?",
  timestamp: new Date().toISOString(),
  emotionalContext: {
    detectedEmotion: "calm",
    distressLevel: 0,
    mode: "support",
  },
};

export default function CompanionPage() {
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentEmotion, setCurrentEmotion] = useState<EmotionalContext>(
    INITIAL_MESSAGE.emotionalContext!
  );
  const api = useApi();
  // Saving is off until the person turns it on in Settings. The server enforces that too.
  const [saving, setSaving] = useState<boolean | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Bring back the saved conversation, if the person chose to keep it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/conversations");
        if (!response.ok) throw new Error(await readApiError(response));
        const saved: SavedConversation = await response.json();
        if (cancelled) return;
        setSaving(saved.enabled);
        const restored = savedToMessages(saved);
        if (restored.length) {
          // Keep the greeting first, and anything already typed after the restored messages.
          setMessages((prev) => [prev[0], ...restored, ...prev.slice(1)]);
          const emotion = lastEmotion(restored);
          if (emotion) setCurrentEmotion(emotion);
        }
      } catch (err) {
        // Saved conversations are optional: the Companion works without them.
        console.error("Failed to load saved conversation:", err);
        if (!cancelled) setSaving(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  // Keep the latest exchange when saving is on. A failure here never interrupts the conversation.
  const saveExchange = async (user: Message, reply: Message) => {
    if (!saving) return;
    try {
      const response = await api("/api/conversations/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(exchangePayload(user, reply)),
      });
      if (!response.ok) throw new Error(await readApiError(response));
    } catch (err) {
      console.error("Failed to save conversation:", err);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMessage].map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (response.status === 429) {
        // A fair-use limit was reached. The message is already calm and says when it lifts.
        const limited = await response.json().catch(() => null);
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: "assistant",
            content:
              typeof limited?.message === "string"
                ? limited.message
                : "Let's take a short pause. Please try again in a little while. I'm still here.",
            timestamp: new Date().toISOString(),
            emotionalContext: { detectedEmotion: "calm", distressLevel: 0, mode: "support" },
          },
        ]);
        return;
      }
      if (!response.ok) throw new Error("API error");

      const data = await response.json();

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.content,
        timestamp: new Date().toISOString(),
        emotionalContext: data.emotionalContext,
      };

      setMessages((prev) => [...prev, assistantMessage]);
      void saveExchange(userMessage, assistantMessage);
      if (data.emotionalContext) {
        setCurrentEmotion(data.emotionalContext);
      }
    } catch {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content:
          "I'm having trouble connecting right now. Please check your connection and try again. I'm still here.",
        timestamp: new Date().toISOString(),
        emotionalContext: { detectedEmotion: "calm", distressLevel: 0, mode: "support" },
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="max-w-3xl mx-auto h-[calc(100vh-7rem)] flex flex-col">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-3 mb-6"
      >
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="text-3xl animate-flicker">🕯️</div>
            <div className="absolute inset-0 bg-candle-400/20 rounded-full blur-xl animate-pulse-soft" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold">The Companion</h1>
            <p className="text-muted-foreground text-sm">Your AI grief companion</p>
            {saving !== null && (
              <p className="text-xs text-muted-foreground/60 mt-0.5">
                {saving
                  ? "This conversation is being kept for you. "
                  : "This conversation isn't being kept. "}
                <Link
                  href="/settings"
                  className="text-candle-400 hover:text-candle-300 underline-offset-2 hover:underline"
                >
                  Change this in Settings
                </Link>
              </p>
            )}
          </div>
        </div>
        <EmotionalStateIndicator context={currentEmotion} />
      </motion.div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-2">
        <AnimatePresence>
          {messages.map((message) => (
            <CompanionMessage key={message.id} message={message} />
          ))}
        </AnimatePresence>

        {/* Typing indicator */}
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-3"
          >
            <div className="w-8 h-8 rounded-full bg-candle-500/20 flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 text-candle-400" />
            </div>
            <div className="glass-card rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex gap-1.5 items-center h-5">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          </motion.div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-4 glass-card rounded-2xl p-4"
      >
        <div className="flex items-end gap-3">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="What's on your mind? There's no wrong answer here…"
            rows={2}
            className="flex-1 bg-transparent resize-none text-sm placeholder:text-muted-foreground/50 focus:outline-none leading-relaxed"
          />
          <Button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            size="sm"
            className="bg-candle-500 hover:bg-candle-600 text-white shrink-0 rounded-xl"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground/40 mt-2">
          Press Enter to send, Shift+Enter for new line
        </p>
      </motion.div>
    </div>
  );
}
