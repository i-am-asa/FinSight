"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Plus, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface AddPositionDialogProps {
  onPositionAdded: () => void;
}

export function AddPositionDialog({ onPositionAdded }: AddPositionDialogProps) {
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsedData, setParsedData] = useState<any>(null);
  const [tickerSearch, setTickerSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedTicker, setSelectedTicker] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleParse = async () => {
    if (!inputText.trim()) return;

    setParsing(true);
    try {
      const response = await fetch("/api/ai/parse-input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText }),
      });

      if (!response.ok) throw new Error("Failed to parse");

      const data = await response.json();
      setParsedData(data);

      // Search for ticker
      if (data.nameGuess || data.tickerSymbol) {
        try {
          // If AI extracted a ticker symbol, use it directly first
          let searchQuery = data.tickerSymbol || data.nameGuess;
          
          const searchResponse = await fetch(`/api/market/search?q=${encodeURIComponent(searchQuery)}`);
          if (searchResponse.ok) {
            const results = await searchResponse.json();
            setSearchResults(results);
            if (results.length > 0) {
              setSelectedTicker(results[0]);
            } else {
              // If no results, create a fallback ticker
              const fallbackTicker = {
                ticker: data.tickerSymbol || data.nameGuess.toUpperCase().replace(/\s+/g, ''),
                name: data.nameGuess || data.tickerSymbol || '',
              };
              setSelectedTicker(fallbackTicker);
            }
          } else {
            // If search fails, use fallback ticker
            const fallbackTicker = {
              ticker: data.tickerSymbol || data.nameGuess.toUpperCase().replace(/\s+/g, ''),
              name: data.nameGuess || data.tickerSymbol || '',
            };
            setSelectedTicker(fallbackTicker);
          }
        } catch (searchError) {
          // If search fails, use fallback ticker
          console.warn("Ticker search failed, using fallback:", searchError);
          const fallbackTicker = {
            ticker: data.tickerSymbol || data.nameGuess.toUpperCase().replace(/\s+/g, ''),
            name: data.nameGuess || data.tickerSymbol || '',
          };
          setSelectedTicker(fallbackTicker);
        }
      }
    } catch (error) {
      console.error("Parse error:", error);
      alert("Failed to parse input. Please try again.");
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedTicker || !parsedData) {
      alert("Please parse your input first");
      return;
    }

    setSubmitting(true);
    try {
      let metadata = null;
      
      // Try to get metadata for the selected ticker (optional)
      try {
        const quoteResponse = await fetch(`/api/market/quote/${selectedTicker.ticker}`);
        if (quoteResponse.ok) {
          metadata = await quoteResponse.json();
        }
      } catch (error) {
        // If quote lookup fails, continue with fallback data
        console.warn("Quote lookup failed, using fallback data:", error);
      }

      const positionData = {
        ticker: selectedTicker.ticker,
        displayName: metadata?.metadata?.name || selectedTicker.name || parsedData.nameGuess || parsedData.tickerSymbol || selectedTicker.ticker,
        sharesOwned: parsedData?.shares || 0,
        avgCostPerShare: parsedData?.avgCost || 0,
        sector: metadata?.metadata?.sector || selectedTicker.sector || null,
        assetType: metadata?.metadata?.assetType || selectedTicker.assetType || null,
        accountType: parsedData?.accountType || "taxable",
        intentTag: parsedData?.intent || null,
      };

      const response = await fetch("/api/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(positionData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to create position");
      }

      setOpen(false);
      setInputText("");
      setParsedData(null);
      setSelectedTicker(null);
      setSearchResults([]);
      onPositionAdded();
    } catch (error: any) {
      console.error("Submit error:", error);
      alert(`Failed to add position: ${error.message || "Please try again."}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          Add Position
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Add Position</DialogTitle>
          <DialogDescription>
            Enter details naturally, like &quot;2.3 shares nvidia at 180 avg cost&quot;
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Natural Language Input</label>
            <div className="flex gap-2">
              <Input
                placeholder="e.g., 2.3 shares nvidia at 180 avg cost"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !parsing) {
                    handleParse();
                  }
                }}
              />
              <Button onClick={handleParse} disabled={parsing || !inputText.trim()}>
                {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Parse"}
              </Button>
            </div>
          </div>

          <AnimatePresence>
            {parsedData && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-4 rounded-lg border p-4 bg-muted/50"
              >
                <div className="text-sm font-medium">Parsed Data</div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Shares:</span>{" "}
                    {parsedData.shares}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Avg Cost:</span>{" "}
                    ${parsedData.avgCost}
                  </div>
                </div>

                {selectedTicker && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Ticker</label>
                    <div className="rounded-md border p-2 text-sm bg-background">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold">{selectedTicker.ticker}</div>
                          <div className="text-xs text-muted-foreground">
                            {selectedTicker.name}
                          </div>
                        </div>
                        {searchResults.length > 0 ? (
                          <span className="text-xs text-green-600">✅ Verified</span>
                        ) : (
                          <span className="text-xs text-yellow-600">⚠️ Unverified</span>
                        )}
                      </div>
                      {searchResults.length === 0 && (
                        <div className="text-xs text-yellow-600 mt-2">
                          Could not verify ticker symbol. Using parsed name. You can still add this position.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {searchResults.length > 1 && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Select Ticker</label>
                    <div className="space-y-1">
                      {searchResults.map((result) => (
                        <button
                          key={result.ticker}
                          onClick={() => setSelectedTicker(result)}
                          className={`w-full text-left rounded-md border p-2 text-sm transition-colors ${
                            selectedTicker?.ticker === result.ticker
                              ? "border-primary bg-primary/10"
                              : "hover:bg-accent"
                          }`}
                        >
                          <div className="font-semibold">{result.ticker}</div>
                          <div className="text-xs text-muted-foreground">
                            {result.name}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!parsedData || submitting}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Adding...
              </>
            ) : (
              "Add Position"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

