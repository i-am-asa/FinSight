"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sparkles, Menu, X } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { CoachPanel } from "@/components/coach/CoachPanel";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface TopBarProps {
  totalValue?: number;
  dailyPL?: number;
}

const navigation = [
  { name: "Portfolio", href: "/", icon: "📊" },
  { name: "Insights", href: "/insights", icon: "✨" },
  { name: "Scenarios", href: "/scenarios", icon: "🧮" },
  { name: "Settings", href: "/settings", icon: "⚙️" },
];

export function TopBar({ totalValue, dailyPL }: TopBarProps) {
  const [coachOpen, setCoachOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      {/* Mobile menu bar - only visible on mobile, hidden on desktop */}
      <div className="flex sticky top-0 z-40 items-center gap-x-6 bg-card border-b border-border px-4 py-4 shadow-sm sm:px-6 lg:hidden">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Menu className="h-6 w-6" />
          )}
        </Button>
        <h1 className="text-xl font-bold">FinSight</h1>
      </div>

      {/* Desktop top bar */}
      <div className="hidden lg:flex sticky top-0 z-30 h-16 shrink-0 items-center gap-x-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 shadow-sm sm:gap-x-6 sm:px-6 lg:px-8">
        <div className="flex flex-1 gap-x-4 self-stretch lg:gap-x-6">
          <div className="flex flex-1 items-center gap-x-4">
            <div className="flex-1">
              {totalValue !== undefined && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className="text-sm text-muted-foreground">Total Portfolio Value</div>
                  <div className="text-2xl font-bold">${totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </motion.div>
              )}
            </div>
            {dailyPL !== undefined && (
              <div className="flex items-center gap-x-2">
                <span className={cn(
                  "text-sm font-semibold",
                  dailyPL >= 0 ? "text-green-500" : "text-red-500"
                )}>
                  {dailyPL >= 0 ? "+" : ""}${dailyPL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-x-4 lg:gap-x-6">
            <div className="hidden sm:block">
              <div className="relative">
                <Input
                  placeholder="Ask your coach..."
                  className="w-64 pr-10 cursor-pointer"
                  onClick={() => setCoachOpen(true)}
                  readOnly
                />
                <Sparkles className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            <Button variant="outline" size="sm" disabled>
              Sign In
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 z-50 bg-background/80 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div 
            className="fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 shrink-0 items-center justify-between px-6">
              <h1 className="text-2xl font-bold">FinSight</h1>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-6 w-6" />
              </Button>
            </div>
            <nav className="flex flex-1 flex-col px-6 pb-4">
              <ul role="list" className="flex flex-1 flex-col gap-y-7">
                <li>
                  <ul role="list" className="-mx-2 space-y-1">
                    {navigation.map((item) => {
                      const isActive = pathname === item.href;
                      return (
                        <li key={item.name}>
                          <Link
                            href={item.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className={cn(
                              "group flex gap-x-3 rounded-md p-3 text-sm leading-6 font-semibold transition-colors",
                              isActive
                                ? "bg-primary/10 text-primary"
                                : "text-muted-foreground hover:text-foreground hover:bg-accent"
                            )}
                          >
                            <span className="text-lg">{item.icon}</span>
                            {item.name}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      )}

      <CoachPanel open={coachOpen} onOpenChange={setCoachOpen} />
    </>
  );
}

