"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { Upload, FileText, Loader2, AlertTriangle, CheckCircle, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentCard } from "@/components/estate/document-card";
import { AnomalyAlert } from "@/components/estate/anomaly-alert";
import { KnowledgeGraphSummary } from "@/components/estate/knowledge-graph-summary";
import { EstateInsightsPanel } from "@/components/estate/estate-insights";
import { localDateString } from "@/lib/dates";
import { useApi, readApiError } from "@/lib/use-api";
import type { EstateDocument, EstateInsights } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

export default function EstatePage() {
  const api = useApi();
  const [documents, setDocuments] = useState<EstateDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showGraph, setShowGraph] = useState(false);
  const [insights, setInsights] = useState<EstateInsights | null>(null);

  // The insights are worked out from all documents, so they are asked for again after any change.
  const loadInsights = useCallback(async () => {
    try {
      const response = await api(`/api/estate/insights?today=${localDateString()}`);
      if (!response.ok) throw new Error(await readApiError(response));
      setInsights(await response.json());
    } catch (err) {
      // A courtesy panel: the page works without it.
      console.error("Failed to load insights:", err);
    }
  }, [api]);

  // Close a suggestion right away and save it in the background. If saving fails, ask again so
  // the page shows what is really saved.
  const dismissInsight = async (key: string) => {
    setInsights((prev) =>
      prev && {
        ...prev,
        missing: prev.missing.filter((item) => item.key !== key),
        duplicates: prev.duplicates.filter((item) => item.key !== key),
      }
    );
    try {
      const response = await api("/api/notifications/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys: [`insight:${key}`] }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
    } catch (err) {
      console.error("Failed to save insight dismissal:", err);
      setUploadError("Couldn't save that change. Please try again.");
      loadInsights();
    }
  };

  // Alerts come straight from the documents, so they stay in step with what is saved.
  const alerts = documents.flatMap((doc) =>
    (doc.extractedData?.anomalies ?? [])
      .map((anomaly, index) => ({ documentId: doc.id, index, anomaly }))
      .filter((alert) => !alert.anomaly.dismissed)
  );

  const markAlertDismissed = (documentId: string, index: number, dismissed: boolean) =>
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id !== documentId || !doc.extractedData
          ? doc
          : {
              ...doc,
              extractedData: {
                ...doc.extractedData,
                anomalies: doc.extractedData.anomalies.map((a, i) =>
                  i === index ? { ...a, dismissed } : a
                ),
              },
            }
      )
    );

  // Hide the alert right away, save it in the background, and bring it back if saving fails.
  const dismissAlert = async (documentId: string, index: number) => {
    markAlertDismissed(documentId, index, true);
    try {
      const response = await api(`/api/estate/documents/${documentId}/anomalies/${index}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dismissed: true }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
    } catch (err) {
      console.error("Failed to save alert dismissal:", err);
      markAlertDismissed(documentId, index, false);
      setUploadError("Couldn't save that change. Please try again.");
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      const response = await api(`/api/estate/documents/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      setDocuments((prev) => prev.filter((doc) => doc.id !== id));
      loadInsights();
    } catch (err) {
      console.error("Failed to delete document:", err);
      setUploadError(err instanceof Error ? err.message : "Couldn't remove that document.");
    }
  };

  // Load previously uploaded documents (and their alerts) when the page opens
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/estate/documents");
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        if (cancelled) return;
        const loaded: EstateDocument[] = data.documents;
        // The API returns newest first; show oldest first like freshly uploaded ones
        setDocuments([...loaded].reverse());
      } catch (err) {
        console.error("Failed to load documents:", err);
        if (!cancelled) {
          setUploadError(
            err instanceof Error ? err.message : "Could not load your saved documents."
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "application/pdf": [".pdf"],
      "image/*": [".png", ".jpg", ".jpeg", ".webp"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    },
    onDrop: async (acceptedFiles) => {
      setUploading(true);
      setUploadError(null);
      for (const file of acceptedFiles) {
        try {
          const formData = new FormData();
          formData.append("file", file);

          const response = await api("/api/estate/upload", {
            method: "POST",
            body: formData,
          });

          if (response.ok) {
            const data = await response.json();
            setDocuments((prev) => [...prev, data.document]);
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
      loadInsights();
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
              <FileText className="w-8 h-8 text-memorial-400" />
              Estate Intelligence
            </h1>
            <p className="text-muted-foreground mt-1">
              Upload any document. AI extracts, classifies, and builds your estate roadmap.
            </p>
          </div>
          {documents.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setShowGraph(!showGraph)}
              className="border-memorial-400/30 text-memorial-300"
            >
              <TrendingUp className="w-4 h-4 mr-2" />
              {showGraph ? "Hide" : "Show"} Estate Overview
            </Button>
          )}
        </div>
      </motion.div>

      {/* Anomaly alerts */}
      <AnimatePresence>
        {alerts.map((alert) => (
          <AnomalyAlert
            key={`${alert.documentId}-${alert.index}`}
            anomaly={alert.anomaly}
            onDismiss={() => dismissAlert(alert.documentId, alert.index)}
          />
        ))}
      </AnimatePresence>

      {/* Worth a gentle look */}
      {insights && documents.length > 0 && (
        <EstateInsightsPanel insights={insights} onDismiss={dismissInsight} />
      )}

      {/* Knowledge graph summary */}
      <AnimatePresence>
        {showGraph && documents.length > 0 && (
          <KnowledgeGraphSummary documents={documents} />
        )}
      </AnimatePresence>

      {/* Upload zone */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="mb-8"
      >
        <div
          {...getRootProps()}
          className={`
            border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200
            ${isDragActive
              ? "border-memorial-400 bg-memorial-500/10"
              : "border-border/50 hover:border-memorial-400/50 hover:bg-memorial-500/5"
            }
          `}
        >
          <input {...getInputProps()} />
          {uploading ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 text-memorial-400 animate-spin" />
              <p className="text-muted-foreground">Analyzing documents with AI…</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="p-4 rounded-2xl bg-memorial-500/10">
                <Upload className="w-8 h-8 text-memorial-400" />
              </div>
              <div>
                <p className="text-lg font-medium mb-1">
                  {isDragActive ? "Drop documents here" : "Upload estate documents"}
                </p>
                <p className="text-muted-foreground text-sm">
                  Drag & drop or click — Wills, insurance policies, bank statements, deeds
                </p>
                <p className="text-muted-foreground/60 text-xs mt-2">
                  PDF, DOCX, PNG, JPG, WEBP supported (scanned pages are read too)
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
      </motion.div>

      {/* Documents grid */}
      {documents.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-center py-16 text-muted-foreground"
        >
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="text-lg mb-2">No documents yet</p>
          <p className="text-sm">
            Upload a will, insurance policy, or bank statement to get started.
            <br />
            GriefBridge will extract key information and build your action checklist.
          </p>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatePresence>
            {documents.map((doc) => (
              <DocumentCard key={doc.id} document={doc} onDelete={deleteDocument} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
