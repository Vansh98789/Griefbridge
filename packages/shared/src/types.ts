// ============================================================
// GriefBridge Shared Types
// Used by both frontend (Next.js) and backend (FastAPI via OpenAPI)
// ============================================================

// ---- User & Session ----
export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  onboardingCompleted: boolean;
}

/** Who the user lost. Every field is optional: nobody has to share anything. */
export type Relationship =
  | "parent"
  | "spouse"
  | "child"
  | "sibling"
  | "grandparent"
  | "friend"
  | "other";

export interface Profile {
  lovedOneName: string | null;
  relationship: Relationship | null;
  /** ISO date, e.g. "2026-10-02". */
  dateOfPassing: string | null;
}

export type GriefStage =
  | "shock"
  | "denial"
  | "anger"
  | "bargaining"
  | "depression"
  | "acceptance"
  | "integration";

// ---- Companion (Panel 1) ----
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  emotionalContext?: EmotionalContext;
}

export interface EmotionalContext {
  detectedEmotion: "grief" | "anger" | "overwhelmed" | "calm" | "hopeful" | "neutral";
  distressLevel: number; // 0-10
  mode: "support" | "task" | "memory";
}

export interface ConversationSession {
  id: string;
  userId: string;
  messages: Message[];
  startedAt: string;
  endedAt?: string;
  summary?: string;
}

// ---- Estate Intelligence (Panel 2) ----
export interface EstateDocument {
  id: string;
  userId: string;
  fileName: string;
  fileType: DocumentType;
  fileUrl: string;
  uploadedAt: string;
  processed: boolean;
  extractedData?: ExtractedDocumentData;
}

export type DocumentType =
  | "will"
  | "insurance_policy"
  | "bank_statement"
  | "property_deed"
  | "tax_return"
  | "subscription"
  | "other";

export interface ExtractedDocumentData {
  documentType: DocumentType;
  keyEntities: KeyEntity[];
  importantDates: ImportantDate[];
  monetaryValues: MonetaryValue[];
  actionItems: ActionItem[];
  anomalies: Anomaly[];
  summary: string;
}

export interface KeyEntity {
  name: string;
  type: "person" | "organization" | "account" | "property" | "policy";
  value?: string;
  metadata?: Record<string, string>;
}

export interface ImportantDate {
  label: string;
  date: string;
  urgency: "critical" | "high" | "medium" | "low";
  daysUntil?: number;
}

export interface MonetaryValue {
  label: string;
  amount: number;
  currency: string;
  type: "asset" | "liability" | "insurance" | "account";
}

export interface ActionItem {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  priority: "critical" | "high" | "medium" | "low";
  timeline: "week1" | "month1" | "month3" | "month6" | "year1";
  completed: boolean;
  /** Calendar date, "YYYY-MM-DD", or null when the task has no date. */
  dueDate?: string | null;
  /** Where the date came from: stated in a document, suggested from the date of passing, or set by the user. */
  dueSource?: DueSource | null;
  /** True for tasks that mean contacting an institution, so a letter can be drafted. */
  canDraft?: boolean;
  legalContext?: string;
  sourceDocumentId?: string;
}

export type DueSource = "document" | "suggested" | "manual";

export type TaskCategory =
  | "financial"
  | "legal"
  | "government"
  | "subscriptions"
  | "social_media"
  | "insurance"
  | "property"
  | "medical"
  | "personal";

export interface Anomaly {
  type: "expiring_soon" | "missing_document" | "discrepancy" | "urgent_action";
  description: string;
  urgency: "critical" | "high" | "medium";
  relatedDocumentId?: string;
  suggestedAction: string;
  /** Saved on the server so a dismissed alert stays dismissed. */
  dismissed?: boolean;
}

export interface EstateKnowledgeGraph {
  userId: string;
  totalAssets: number;
  totalLiabilities: number;
  currency: string;
  entities: KeyEntity[];
  relationships: EntityRelationship[];
  tasksByTimeline: Record<string, ActionItem[]>;
  anomalies: Anomaly[];
  completionPercentage: number;
  lastUpdated: string;
}

export interface EntityRelationship {
  fromEntity: string;
  toEntity: string;
  relationshipType: string;
}

// ---- Memory Vault (Panel 3) ----
export interface MemoryItem {
  id: string;
  userId: string;
  type: "photo" | "voice_memo" | "video" | "text";
  /** A temporary link (valid for about an hour) to the stored original, or null if none was kept. */
  fileUrl?: string | null;
  content?: string; // for text memories
  caption?: string;
  uploadedAt: string;
  processed: boolean;
  embedding?: number[];
  tags?: string[];
}

export interface MemorialProfile {
  id: string;
  userId: string;
  deceasedName: string;
  styleProfile?: string; // AI-generated writing style description
  memoryCount: number;
  lastInteraction?: string;
}

export interface MemorialMessage {
  id: string;
  role: "user" | "memorial";
  content: string;
  timestamp: string;
  sourceMemories?: string[]; // IDs of memories used to generate response
}

// ---- Letter drafts ("Handle It For Me") ----
export interface DraftSource {
  /** A fact the letter uses, as it was found. */
  fact: string;
  /** Where it came from: a document's file name, "Your profile", or "The task checklist". */
  from: string;
}

export interface TaskDraft {
  taskId: string;
  subject: string;
  body: string;
  sources: DraftSource[];
  /** [PLACEHOLDERS] still in the text, such as [ACCOUNT NUMBER]. */
  placeholders: string[];
  /** How many numbers could not be matched to the user's documents and were marked for checking. */
  flaggedNumbers: number;
  documentId: string | null;
  updatedAt: string | null;
}

// ---- Notifications & dashboard ----
export interface AppNotification {
  /** Stable id used to dismiss it. Changes if the situation changes (e.g. a date moves). */
  key: string;
  kind: "task_soon" | "task_past" | "alert" | "expiry";
  /** "attention" is for things worth a look soon; "gentle" is for lower-key reminders. */
  severity: "attention" | "gentle";
  title: string;
  body: string;
  /** Where in the app to go to deal with it. */
  href: string;
}

export interface DashboardAlert {
  documentId: string;
  fileName: string;
  index: number;
  description: string;
  urgency: "critical" | "high" | "medium";
  suggestedAction: string;
}

export interface DashboardSummary {
  documents: number;
  memories: number;
  tasks: { total: number; completed: number; overdue: number; dueSoon: number };
  nextUp: ActionItem[];
  alerts: { count: number; top: DashboardAlert[] };
}

// ---- Fair use ----
export interface UsageRow {
  kind: "chat" | "estate_upload" | "vault_upload" | "draft";
  label: string;
  usedToday: number;
  perDay: number;
  perMinute: number;
}

export interface UsageResponse {
  enabled: boolean;
  usage: UsageRow[];
}

/** Result of counting one conversation message before the AI is called. */
export type UsageCheck =
  | { ok: true }
  | { ok: false; message: string; retryAfterSeconds: number };

// ---- Estate insights ----
export interface ExpiringDate {
  key: string;
  documentId: string;
  fileName: string;
  label: string;
  date: string;
  daysLeft: number;
  status: "soon" | "passed";
  message: string;
}

export interface EstateConnection {
  name: string;
  type: KeyEntity["type"];
  documents: { id: string; fileName: string }[];
  values: string[];
}

export interface PossibleDuplicate {
  key: string;
  documents: { id: string; fileName: string }[];
  reason: string;
}

export interface PossiblyMissing {
  key: string;
  title: string;
  body: string;
}

export interface EstateInsights {
  expiring: ExpiringDate[];
  connections: EstateConnection[];
  duplicates: PossibleDuplicate[];
  missing: PossiblyMissing[];
}

// ---- Saved conversation ----
/** What the API returns for the Companion conversation. Saving is off until the person turns it on. */
export interface SavedConversation {
  enabled: boolean;
  savedCount: number;
  messages: Message[];
}
// ---- API Response Types ----
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
