"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Heart,
  FileText,
  BookOpen,
  CheckSquare,
  Settings,
} from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { CandleIcon } from "@/components/shared/candle-icon";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/companion", icon: Heart, label: "Companion" },
  { href: "/estate", icon: FileText, label: "Estate" },
  { href: "/vault", icon: BookOpen, label: "Memory Vault" },
  { href: "/tasks", icon: CheckSquare, label: "Tasks" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-card/50 backdrop-blur-sm border-r border-border/50 flex flex-col z-40">
      {/* Logo */}
      <div className="px-6 py-5 border-b border-border/30">
        <Link href="/dashboard" className="flex items-center gap-3">
          <CandleIcon className="w-7 h-7 text-candle-400 animate-flicker" />
          <span className="font-serif text-xl gradient-text">GriefBridge</span>
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-4 py-6 space-y-1">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link key={item.href} href={item.href}>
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
                  className={cn(
                    "w-4 h-4 relative z-10",
                    active ? "text-candle-400" : ""
                  )}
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
  );
}
