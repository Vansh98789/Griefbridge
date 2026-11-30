import type { MemoryItem } from "@griefbridge/shared";

/** What the viewer should put on screen for a memory's file. */
export type MediaKind = "image" | "audio" | "video" | "none";

type MemoryLike = Pick<MemoryItem, "type" | "fileUrl">;

/**
 * "none" means there is no file to show: either no storage is set up, or the memory was saved
 * before files were kept. The memory's details can still be shown.
 */
export function mediaKind(memory: MemoryLike): MediaKind {
  if (!memory.fileUrl) return "none";
  if (memory.type === "photo") return "image";
  if (memory.type === "voice_memo") return "audio";
  if (memory.type === "video") return "video";
  return "none";
}

/** Moves through a list and wraps around at both ends. */
export function neighbourIndex(length: number, index: number, delta: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

export function typeLabel(type: MemoryItem["type"]): string {
  switch (type) {
    case "photo":
      return "Photo";
    case "voice_memo":
      return "Voice memo";
    case "video":
      return "Video";
    default:
      return "Note";
  }
}

export interface MemoryText {
  label: string;
  text: string;
}

/**
 * The written part of a memory, with an honest label. Descriptions and transcripts are written
 * automatically, so they can be wrong, and the label says so.
 */
export function memoryText(memory: Pick<MemoryItem, "type" | "content">): MemoryText | null {
  const text = memory.content?.trim();
  if (!text) return null;
  switch (memory.type) {
    case "photo":
      return { label: "Description (written automatically, so it may not be exact)", text };
    case "voice_memo":
    case "video":
      return { label: "Transcript (written automatically, so it may contain mistakes)", text };
    default:
      return { label: "Note", text };
  }
}

/** The title shown for a memory: its note or file name, or what kind of memory it is. */
export function memoryTitle(memory: Pick<MemoryItem, "type" | "caption">): string {
  return memory.caption?.trim() || typeLabel(memory.type);
}

/** What to tell the user when a file cannot be shown even after refreshing its link. */
export function unplayableMessage(kind: MediaKind): string {
  switch (kind) {
    case "video":
      return "This video can't be played in your browser. Some formats, like .mov, only play in certain browsers. You can open the original instead.";
    case "audio":
      return "This recording can't be played here. You can open the original instead.";
    case "image":
      return "This photo couldn't be loaded. You can try opening the original instead.";
    default:
      return "";
  }
}
