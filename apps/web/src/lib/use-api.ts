"use client";

import { useCallback, useRef } from "react";
import { useAuth } from "@clerk/nextjs";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * Returns a fetch wrapper for the FastAPI backend that attaches the user's
 * Clerk session token. The backend verifies it and derives the user id from it.
 *
 * The returned function never changes between renders, so it is safe to use
 * inside useEffect without re-triggering the effect.
 */
export function useApi() {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  return useCallback(
    async (path: string, init: RequestInit = {}): Promise<Response> => {
      const token = await getTokenRef.current();
      if (!token) throw new Error("You are signed out. Please sign in again.");
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${token}`);
      return fetch(`${API_URL}${path}`, { ...init, headers });
    },
    []
  );
}

/** Reads FastAPI's `{ detail }` error message, falling back to the HTTP status. */
export async function readApiError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
  } catch {
    // body was not JSON
  }
  return `Request failed (${response.status})`;
}
