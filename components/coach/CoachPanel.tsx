"use client";

import { useState, useEffect, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConversationEntry, AskResponse } from "@/lib/portfolio/types";
import { Send, Loader2 } from "lucide-react";
import { ForecastBlock } from "./ForecastBlock";

interface CoachPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CoachPanel({ open, onOpenChange }: CoachPanelProps) {
  const [messages, setMessages] = useState<ConversationEntry[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingHistory, setFetchingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (open) {
      fetchHistory();
    } else {
      // Clear messages when panel closes
      setMessages([]);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchHistory = async () => {
    try {
      setFetchingHistory(true);
      const response = await fetch("/api/ai/history");
      if (response.ok) {
        const data: ConversationEntry[] = await response.json();
        setMessages(data);
      } else {
        console.error("Failed to fetch history");
      }
    } catch (err) {
      console.error("Error fetching history:", err);
    } finally {
      setFetchingHistory(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || loading) return;

    const question = inputValue.trim();
    setInputValue("");
    setLoading(true);
    setError(null);

    // Add user message optimistically
    const userMessage: ConversationEntry = {
      id: `temp-${Date.now()}`,
      userId: "",
      question,
      answer: "",
      modelUsed: "",
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [userMessage, ...prev]);

    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed to get answer (${response.status})`);
      }

      const data: AskResponse = await response.json();

      // Update the temp message with the answer and debugCalc
      setMessages((prev) => {
        return prev.map((m) =>
          m.id === userMessage.id
            ? {
                ...m,
                answer: data.answer,
                modelUsed: data.model,
                createdAt: data.timestamp,
                debugCalc: data.debugCalc,
              }
            : m
        );
      });

      // Refresh history to get the saved entry (this will also get the real ID)
      await fetchHistory();
    } catch (err) {
      console.error("Error submitting question:", err);
      const errorMessage = err instanceof Error ? err.message : "Failed to get answer. Please try again.";
      setError(errorMessage);
      // Remove temp message on error
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
    } finally {
      setLoading(false);
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Ask Your Coach</SheetTitle>
          <SheetDescription>
            Ask questions about your portfolio and get AI-powered insights.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col h-[calc(100vh-120px)] mt-6">
          {/* Messages area */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-2">
            {fetchingHistory && messages.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm text-center px-4">
                <div>
                  <p>Hey 👋 I&apos;m FinSight. Want to see your portfolio summary or try a &apos;what-if&apos; scenario?</p>
                </div>
              </div>
            ) : (
              <>
                {/* Reverse messages for chronological display (oldest first) */}
                {[...messages].reverse().map((message) => (
                  <div key={message.id} className="space-y-3">
                    {/* User question */}
                    <div className="flex justify-end">
                      <div className="bg-primary/10 rounded-lg p-3 max-w-[80%]">
                        <p className="text-sm font-medium text-primary mb-1">You</p>
                        <p className="text-sm">{message.question}</p>
                      </div>
                    </div>

                    {/* Coach answer or loading */}
                    {message.answer ? (
                      <div className="flex justify-start">
                        <div className="bg-muted rounded-lg p-3 max-w-[80%]">
                          <p className="text-sm font-medium mb-1">Coach</p>
                          <ForecastBlock
                            answer={message.answer}
                            debugCalc={message.debugCalc}
                            timestamp={message.createdAt}
                          />
                        </div>
                      </div>
                    ) : message.id.startsWith("temp-") && loading ? (
                      <div className="flex justify-start">
                        <div className="bg-muted rounded-lg p-3">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}

            {error && (
              <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-lg">
                {error}
              </div>
            )}
          </div>

          {/* Input area */}
          <form onSubmit={handleSubmit} className="border-t pt-4 mt-4">
            <div className="flex gap-2">
              <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask a question about your portfolio..."
                disabled={loading}
                className="flex-1"
              />
              <Button type="submit" disabled={loading || !inputValue.trim()}>
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </form>

          {/* Fixed disclaimer footer */}
          <div className="text-xs text-muted-foreground text-center p-2 border-t">
            ⚠️ AI Market Assistant — Educational insights only, not guaranteed or personalized advice.
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

