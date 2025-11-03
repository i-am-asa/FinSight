"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PositionsTable } from "@/components/dashboard/positions-table";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PortfolioSummary, InsightsResponse } from "@/lib/portfolio/types";
import { FinanceTermTooltip } from "@/components/ui/finance-term-tooltip";
import Link from "next/link";

export default function Home() {
  const [portfolioSummary, setPortfolioSummary] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [insightsPreview, setInsightsPreview] = useState<InsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);

  useEffect(() => {
    // Calculate portfolio summary from enriched positions
    const calculateSummary = async () => {
      try {
        setLoading(true);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
        
        const response = await fetch("/api/positions", {
          signal: controller.signal,
        });
        
        clearTimeout(timeoutId);
        
        if (response.ok) {
          const positions = await response.json();
          
          // Calculate summary from enriched positions
          let totalMarketValue = 0;
          let totalCostBasis = 0;
          let totalMarketValueForWeighting = 0;
          let weightedChangeSum = 0;

          positions.forEach((pos: any) => {
            const marketValue = pos.marketValue || pos.costBasisValue || 0;
            const costBasis = pos.costBasisValue || pos.avgCostPerShare * pos.sharesOwned;
            const dailyChangePct = pos.dailyChangePct || 0;

            totalMarketValue += marketValue;
            totalCostBasis += costBasis;
            
            // Calculate weighted daily change
            if (marketValue > 0) {
              totalMarketValueForWeighting += marketValue;
              weightedChangeSum += marketValue * dailyChangePct;
            }
          });

          const totalUnrealizedGain = totalMarketValue - totalCostBasis;
          const totalUnrealizedGainPct = totalCostBasis > 0 ? (totalUnrealizedGain / totalCostBasis) * 100 : 0;
          const dailyChangePct = totalMarketValueForWeighting > 0 ? weightedChangeSum / totalMarketValueForWeighting : 0;

          setPortfolioSummary({
            totalMarketValue,
            totalCostBasis,
            totalUnrealizedGain,
            totalUnrealizedGainPct,
            dailyChangePct,
          });
        } else {
          // Even if API fails, set loading to false so page renders
          console.error("Failed to fetch positions:", response.status);
        }
      } catch (error) {
        console.error("Error calculating portfolio summary:", error);
        // Set empty summary so page can render
        setPortfolioSummary({
          totalMarketValue: 0,
          totalCostBasis: 0,
          totalUnrealizedGain: 0,
          totalUnrealizedGainPct: 0,
          dailyChangePct: 0,
        });
      } finally {
        setLoading(false);
      }
    };

    calculateSummary();
    // Refresh every 30 seconds
    const interval = setInterval(calculateSummary, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // Fetch insights preview
    const fetchInsightsPreview = async () => {
      try {
        setInsightsLoading(true);
        const response = await fetch("/api/ai/insights");
        if (response.ok) {
          const data: InsightsResponse = await response.json();
          setInsightsPreview(data);
        }
        // Silently fail - don't show error on main page
      } catch (error) {
        console.error("Error fetching insights preview:", error);
        // Don't set error state, just hide the card
      } finally {
        setInsightsLoading(false);
      }
    };

    fetchInsightsPreview();
  }, []);

  const dailyChangePct = portfolioSummary?.dailyChangePct || 0;
  const isPositive = dailyChangePct >= 0;

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20 rounded-2xl shadow-lg">
          <CardHeader>
            <CardTitle className="text-3xl">Portfolio Overview</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-5xl font-bold text-muted-foreground">
                Loading...
              </div>
            ) : portfolioSummary !== null ? (
              <div className="flex items-baseline gap-3">
                <div className="text-5xl font-bold">
                  ${portfolioSummary.totalMarketValue.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
                {dailyChangePct !== 0 && (
                  <FinanceTermTooltip termKey="dailyChange" variant="text">
                    <Badge
                      variant="outline"
                      className={`rounded-full px-3 py-1 ${
                        isPositive
                          ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                          : "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20"
                      }`}
                    >
                      {isPositive ? "+" : ""}
                      {dailyChangePct.toFixed(2)}%
                    </Badge>
                  </FinanceTermTooltip>
                )}
              </div>
            ) : (
              <div className="text-5xl font-bold text-muted-foreground">
                $0.00
              </div>
            )}
            <p className="text-sm text-muted-foreground mt-3">
              <FinanceTermTooltip termKey="portfolioValue">
                Live total portfolio value
              </FinanceTermTooltip>{" "}
              based on current market prices
            </p>
            {portfolioSummary && portfolioSummary.totalUnrealizedGain !== 0 && (
              <p className={`text-sm mt-1 ${portfolioSummary.totalUnrealizedGain >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {portfolioSummary.totalUnrealizedGain >= 0 ? "+" : ""}
                ${portfolioSummary.totalUnrealizedGain.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} ({portfolioSummary.totalUnrealizedGainPct >= 0 ? "+" : ""}
                {portfolioSummary.totalUnrealizedGainPct.toFixed(2)}%){" "}
                <FinanceTermTooltip termKey="unrealizedGain" variant="underline">
                  unrealized
                </FinanceTermTooltip>
              </p>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {insightsPreview && insightsPreview.insights.length > 0 && !insightsLoading && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
        >
          <Card className="rounded-xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">AI Coach Highlights</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <ul className="space-y-2 text-sm text-muted-foreground">
                {insightsPreview.insights.slice(0, 2).map((insight, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="text-muted-foreground/60">•</span>
                    <span>{insight.title}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <Link href="/insights">
                  <Button variant="link" className="h-auto p-0 text-sm">
                    View full insights →
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        <PositionsTable />
      </motion.div>
    </div>
  );
}

