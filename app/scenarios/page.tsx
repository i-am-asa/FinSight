"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AskResponse, ScenarioOverrides } from "@/lib/portfolio/types";
import { Loader2 } from "lucide-react";

export default function ScenariosPage() {
  const [tickerInput, setTickerInput] = useState("");
  const [dropPctInput, setDropPctInput] = useState("");
  const [dcaInput, setDcaInput] = useState("");
  const [scenarioResult, setScenarioResult] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setScenarioResult(null);

    // Build scenarioOverrides object
    const scenarioOverrides: ScenarioOverrides = {};

    // Add ticker shock if provided
    if (tickerInput.trim() && dropPctInput.trim()) {
      const ticker = tickerInput.toUpperCase().trim();
      const dropPct = parseFloat(dropPctInput);
      if (!isNaN(dropPct)) {
        scenarioOverrides[ticker] = {
          priceDropPct: dropPct,
        };
      }
    }

    // Add DCA if provided
    if (dcaInput.trim()) {
      const dca = parseFloat(dcaInput);
      if (!isNaN(dca) && dca > 0) {
        scenarioOverrides.cashMonthlyDCA = dca;
      }
    }

    // Validate at least one override is provided
    if (Object.keys(scenarioOverrides).length === 0) {
      setError("Please provide at least one scenario parameter (ticker shock or monthly DCA).");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: "What happens to my portfolio under this scenario?",
          scenarioOverrides,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to run scenario");
      }

      const data: AskResponse = await response.json();
      setScenarioResult(data);
    } catch (err) {
      console.error("Error running scenario:", err);
      setError("Failed to run scenario. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Scenarios / What-If</h1>
        <p className="text-muted-foreground">
          Test hypothetical changes to your portfolio and see how they would affect your positions.
        </p>
      </div>

      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle>Run Scenario</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ticker">Ticker Symbol</Label>
                <Input
                  id="ticker"
                  placeholder="e.g., NVDA"
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value)}
                  disabled={loading}
                  className="uppercase"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dropPct">Price Change (%)</Label>
                <Input
                  id="dropPct"
                  type="number"
                  step="0.1"
                  placeholder="e.g., -10"
                  value={dropPctInput}
                  onChange={(e) => setDropPctInput(e.target.value)}
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Negative for drops, positive for gains
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="dca">Monthly DCA ($/month)</Label>
              <Input
                id="dca"
                type="number"
                step="0.01"
                placeholder="e.g., 200"
                value={dcaInput}
                onChange={(e) => setDcaInput(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Simulate adding a fixed amount monthly going forward
              </p>
            </div>

            {error && (
              <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Running scenario...
                </>
              ) : (
                "Run Scenario"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {scenarioResult && (
        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle>Coach&apos;s View of This Scenario</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="prose prose-sm max-w-none">
              <p className="whitespace-pre-wrap text-muted-foreground">
                {scenarioResult.answer}
              </p>
            </div>
            <div className="flex items-center justify-between pt-4 border-t text-sm text-muted-foreground">
              <span>Generated by {scenarioResult.model}</span>
              <span>{formatTimestamp(scenarioResult.timestamp)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
