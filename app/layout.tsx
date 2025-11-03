import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/topbar";
import { TooltipProvider } from "@/components/ui/tooltip";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "FinSight - AI Portfolio Coach",
  description: "Track your portfolio and get AI-driven insights",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <TooltipProvider delayDuration={200}>
          <div className="flex h-screen bg-background overflow-hidden">
            <Sidebar />
            <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
              <TopBar />
              <main className="flex-1 overflow-y-auto">
                <div className="p-6 lg:p-8">{children}</div>
              </main>
            </div>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}

