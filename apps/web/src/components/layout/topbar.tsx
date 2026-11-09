"use client";

import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/companion": "The Companion",
  "/estate": "Estate Intelligence",
  "/vault": "Memory Vault",
  "/tasks": "Estate Checklist",
};

export function TopBar() {
  const pathname = usePathname();
  const title = pageTitles[pathname] ?? "GriefBridge";

  return (
    <header className="h-16 border-b border-border/30 flex items-center justify-between px-6 bg-background/50 backdrop-blur-sm">
      <h2 className="font-serif text-lg text-foreground/80">{title}</h2>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="w-4 h-4" />
        </Button>
      </div>
    </header>
  );
}
