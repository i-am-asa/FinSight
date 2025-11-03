"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import { InsightsResponse, Insight } from "@/lib/portfolio/types";
import { FinanceTermTooltip } from "@/components/ui/finance-term-tooltip";
import { getFinanceTerm } from "@/lib/utils/finance-terms";

// Helper function to wrap finance terms in tooltips
function wrapFinanceTerms(text: string): React.ReactNode[] {
  // Simple approach: check for common finance terms and wrap them
  const termMappings: Array<{ phrase: string; key: string }> = [
    { phrase: 'portfolio value', key: 'portfolioValue' },
    { phrase: 'market value', key: 'marketValue' },
    { phrase: 'cost basis', key: 'costBasis' },
    { phrase: 'unrealized gain', key: 'unrealizedGain' },
    { phrase: 'sector', key: 'sector' },
    { phrase: 'asset type', key: 'assetType' },
  ];

  let result: React.ReactNode[] = [];
  let remainingText = text;
  let keyIndex = 0;

  // Find and replace finance terms
  while (remainingText.length > 0) {
    let found = false;
    let earliestMatch = { index: Infinity, length: 0, key: '', phrase: '' };

    // Find the earliest matching term
    for (const mapping of termMappings) {
      const index = remainingText.toLowerCase().indexOf(mapping.phrase.toLowerCase());
      if (index !== -1 && index < earliestMatch.index) {
        earliestMatch = { index, length: mapping.phrase.length, key: mapping.key, phrase: mapping.phrase };
        found = true;
      }
    }

    if (found && earliestMatch.index !== Infinity) {
      // Add text before the match
      if (earliestMatch.index > 0) {
        result.push(remainingText.substring(0, earliestMatch.index));
      }
      
      // Add the matched term with tooltip
      const matchedText = remainingText.substring(earliestMatch.index, earliestMatch.index + earliestMatch.length);
      const term = getFinanceTerm(earliestMatch.key);
      if (term) {
        result.push(
          <FinanceTermTooltip key={`term-${keyIndex++}`} termKey={earliestMatch.key} variant="underline">
            {matchedText}
          </FinanceTermTooltip>
        );
      } else {
        result.push(matchedText);
      }
      
      // Continue with remaining text
      remainingText = remainingText.substring(earliestMatch.index + earliestMatch.length);
    } else {
      // No more matches, add remaining text
      result.push(remainingText);
      break;
    }
  }

  return result.length > 0 ? result : [text];
}

function getInsightEmoji(title: string): string {
  const lowerTitle = title.toLowerCase();
  if (lowerTitle.includes('warning') || lowerTitle.includes('risk') || lowerTitle.includes('concentration')) {
    return '⚠️';
  }
  if (lowerTitle.includes('balance') || lowerTitle.includes('diversification')) {
    return '📊';
  }
  if (lowerTitle.includes('income') || lowerTitle.includes('dividend')) {
    return '💰';
  }
  return '📈';
}

export default function InsightsPage() {
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchInsights = async (refresh: boolean = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const url = refresh ? '/api/ai/insights?refresh=true' : '/api/ai/insights';
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error('Failed to fetch insights');
      }

      const data: InsightsResponse = await response.json();
      setInsights(data);
    } catch (err) {
      console.error('Error fetching insights:', err);
      setError('Insights are currently unavailable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, []);

  const formatTimestamp = (timestamp?: string) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">Your Coach&apos;s Take Today</h1>
          <p className="text-muted-foreground">Based on your live portfolio and preferences</p>
        </div>
        <Card className="rounded-xl">
          <CardContent className="p-6">
            <div className="text-center text-muted-foreground">Loading insights...</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">Your Coach&apos;s Take Today</h1>
          <p className="text-muted-foreground">Based on your live portfolio and preferences</p>
        </div>
        <Card className="rounded-xl">
          <CardContent className="p-6">
            <div className="text-center text-muted-foreground">{error}</div>
            <div className="mt-4 text-center">
              <Button onClick={() => fetchInsights(true)} variant="outline">
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!insights || insights.insights.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">Your Coach&apos;s Take Today</h1>
          <p className="text-muted-foreground">Based on your live portfolio and preferences</p>
        </div>
        <Card className="rounded-xl">
          <CardContent className="p-6">
            <div className="text-center text-muted-foreground">No insights available at this time.</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">Your Coach&apos;s Take Today</h1>
          <p className="text-muted-foreground">Based on your live portfolio and preferences</p>
          {insights.generatedAt && (
            <p className="text-sm text-muted-foreground">
              Generated at {formatTimestamp(insights.generatedAt)}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchInsights(true)}
          disabled={refreshing}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh insights
        </Button>
      </div>

      <div className="space-y-4">
        {insights.insights.map((insight: Insight, index: number) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
          >
            <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span>{getInsightEmoji(insight.title)}</span>
                  <span>{insight.title}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground leading-relaxed">
                  {wrapFinanceTerms(insight.body)}
                </p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {insights.model && (
        <div className="text-sm text-muted-foreground text-center pt-4">
          Generated by {insights.model}
        </div>
      )}
    </div>
  );
}
