"use client";

import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { NotificationBell } from "@/components/layout/notification-bell";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/companion": "The Companion",
  "/estate": "Estate Intelligence",
  "/vault": "Memory Vault",
  "/tasks": "Estate Checklist",
  "/settings": "Settings",
};

interface TopBarProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
}

export function TopBar({ menuOpen, onOpenMenu }: TopBarProps) {
  const pathname = usePathname();
  const title = pageTitles[pathname] ?? "GriefBridge";

  return (
    <header className="h-16 border-b border-border/30 flex items-center justify-between px-4 sm:px-6 bg-background/50 backdrop-blur-sm sticky top-0 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMenu}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h2 className="font-serif text-lg text-foreground/80 truncate">{title}</h2>
      </div>
      <div className="flex items-center gap-3">
        <NotificationBell />
      </div>
    </header>
  );
}
