"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Heart,
  FileText,
  BookOpen,
  CheckSquare,
  Settings,
  X,
} from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { CandleIcon } from "@/components/shared/candle-icon";
import { cn } from "@/lib/utils";

export const navItems = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/companion", icon: Heart, label: "Companion" },
  { href: "/estate", icon: FileText, label: "Estate" },
  { href: "/vault", icon: BookOpen, label: "Memory Vault" },
  { href: "/tasks", icon: CheckSquare, label: "Tasks" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

interface SidebarProps {
  /** On small screens the sidebar is a panel that slides in; on large screens it is always shown. */
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();

  // Close the panel after moving to another page, and with Escape.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {/* Dims the page behind the panel on small screens */}
      {open && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        id="main-navigation"
        className={cn(
          "fixed left-0 top-0 h-full w-64 bg-card/95 lg:bg-card/50 backdrop-blur-sm border-r border-border/50 flex flex-col z-50",
          "transition-transform duration-300 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Logo */}
        <div className="px-6 py-5 border-b border-border/30 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-3">
            <CandleIcon className="w-7 h-7 text-candle-400 animate-flicker" />
            <span className="font-serif text-xl gradient-text">GriefBridge</span>
          </Link>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="lg:hidden text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
                <div
                  className={cn(
                    "relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group",
                    active
                      ? "bg-candle-500/15 text-candle-300"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  {active && (
                    <motion.div
                      layoutId="active-nav"
                      className="absolute inset-0 rounded-xl bg-candle-500/10 border border-candle-400/20"
                      transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                    />
                  )}
                  <item.icon
                    className={cn("w-4 h-4 relative z-10", active ? "text-candle-400" : "")}
                  />
                  <span className="text-sm font-medium relative z-10">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* User */}
        <div className="px-4 py-5 border-t border-border/30 flex items-center gap-3">
          <UserButton afterSignOutUrl="/" />
          <span className="text-sm text-muted-foreground">Your account</span>
        </div>
      </aside>
    </>
  );
}
