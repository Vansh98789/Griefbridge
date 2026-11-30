"use client";

import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/notification-bell";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/companion": "The Companion",
  "/estate": "Estate Intelligence",
  "/vault": "Memory Vault",
  "/tasks": "Estate Checklist",
  "/settings": "Settings",
};

export function TopBar() {
  const pathname = usePathname();
  const title = pageTitles[pathname] ?? "GriefBridge";

  return (
    <header className="h-16 border-b border-border/30 flex items-center justify-between px-6 bg-background/50 backdrop-blur-sm">
      <h2 className="font-serif text-lg text-foreground/80">{title}</h2>
      <div className="flex items-center gap-3">
        <NotificationBell />
      </div>
    </header>
  );
}
