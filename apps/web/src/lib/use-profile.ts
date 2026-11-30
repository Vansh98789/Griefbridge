"use client";

import { useCallback, useEffect, useState } from "react";
import type { Profile } from "@griefbridge/shared";
import { readApiError, useApi } from "@/lib/use-api";

/** Loads the signed-in user's profile and lets a page save changes to it. */
export function useProfile() {
  const api = useApi();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/profile");
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        if (!cancelled) setProfile(data.profile ?? null);
      } catch (err) {
        // The profile is a nicety; the app works without it.
        console.error("Failed to load profile:", err);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  /** Saves the profile. Throws with a readable message if it fails. */
  const save = useCallback(
    async (next: Profile) => {
      const response = await api("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      setProfile(data.profile);
      return data.profile as Profile;
    },
    [api]
  );

  return { profile, loaded, save };
}

/** Today's date as YYYY-MM-DD in the user's own timezone (for a date input's max). */
export function localDateString(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
