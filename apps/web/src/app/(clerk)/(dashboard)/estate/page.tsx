"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { Upload, FileText, Loader2, AlertTriangle, CheckCircle, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentCard } from "@/components/estate/document-card";
import { AnomalyAlert } from "@/components/estate/anomaly-alert";
import { KnowledgeGraphSummary } from "@/components/estate/knowledge-graph-summary";
import type { EstateDocument, Anomaly } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

export default function EstatePage() {
  const [documents, setDocuments] = useState<EstateDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [showGraph, setShowGraph] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "application/pdf": [".pdf"],
      "image/*": [".png", ".jpg", ".jpeg"],
      "application/msword": [".doc"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    },
    onDrop: async (acceptedFiles) => {
      setUploading(true);
      for (const file of acceptedFiles) {
        try {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/api/estate/upload`,
            { method: "POST", body: formData }
          );

          if (response.ok) {
            const data = await response.json();
            setDocuments((prev) => [...prev, data.document]);
            if (data.document.extractedData?.anomalies?.length) {
              setAnomalies((prev) => [
                ...prev,
                ...data.document.extractedData.anomalies,
              ]);
            }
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
        {anomalies.map((anomaly, i) => (
          <AnomalyAlert key={i} anomaly={anomaly} />
        ))}
      </AnimatePresence>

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
                  PDF, DOCX, PNG, JPG supported
                </p>
              </div>
            </div>
          )}
        </div>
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
              <DocumentCard key={doc.id} document={doc} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
