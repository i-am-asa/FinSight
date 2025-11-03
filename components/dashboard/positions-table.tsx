"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Trash2, Edit } from "lucide-react";
import { AddPositionDialog } from "@/components/forms/add-position-dialog";
import { getCompanyLogoUrlWithFallback } from "@/lib/utils/logo";
import { FinanceTermTooltip } from "@/components/ui/finance-term-tooltip";

interface Position {
  id: string;
  ticker: string;
  displayName: string;
  sharesOwned: number;
  avgCostPerShare: number;
  sector?: string | null;
  sectorRaw?: string | null;
  sectorFinSight?: string | null;
  assetType?: string | null;
  accountType?: string | null;
  intentTag?: string | null;
  // Market metrics (added by enrichment)
  currentPrice?: number;
  marketValue?: number;
  costBasisValue?: number;
  unrealizedGain?: number;
  unrealizedGainPct?: number;
  dailyChange?: number;
  dailyChangePct?: number;
}

export function PositionsTable() {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPositions = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/positions");
      if (response.ok) {
        const data = await response.json();
        setPositions(data);
      } else {
        console.error("Failed to fetch positions:", response.status);
      }
    } catch (error) {
      console.error("Error fetching positions:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPositions();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this position?")) return;

    try {
      const response = await fetch(`/api/positions/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        fetchPositions();
      } else {
        alert("Failed to delete position");
      }
    } catch (error) {
      console.error("Error deleting position:", error);
      alert("Failed to delete position");
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center text-muted-foreground">Loading...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-xl">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle>Positions</CardTitle>
        <AddPositionDialog onPositionAdded={fetchPositions} />
      </CardHeader>
      <CardContent>
        {positions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No positions yet. Add your first position to get started.
          </div>
        ) : (
          <div className="rounded-lg overflow-x-auto">
            <Table className="min-w-full">
              <TableHeader>
                <TableRow className="hover:bg-transparent border-b">
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap">Ticker</TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap min-w-[150px]">Name</TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="shares" variant="text">
                      Shares
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="avgCost" variant="text">
                      Avg Cost
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="costBasis" variant="text">
                      Cost Basis
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="currentPrice" variant="text">
                      Current Price
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="marketValue" variant="text">
                      Market Value
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap text-right">
                    <FinanceTermTooltip termKey="gainLoss" variant="text">
                      Gain/Loss
                    </FinanceTermTooltip>
                  </TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap">Sector</TableHead>
                  <TableHead className="text-xs text-muted-foreground font-normal whitespace-nowrap">Type</TableHead>
                  <TableHead className="text-right text-xs text-muted-foreground font-normal whitespace-nowrap">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((position) => {
                  const costBasisValue = position.costBasisValue || position.avgCostPerShare * position.sharesOwned;
                  const marketValue = position.marketValue || costBasisValue;
                  const unrealizedGain = position.unrealizedGain ?? (marketValue - costBasisValue);
                  const unrealizedGainPct = position.unrealizedGainPct ?? (costBasisValue > 0 ? (unrealizedGain / costBasisValue) * 100 : 0);
                  const dailyChangePct = position.dailyChangePct || 0;
                  const logoUrl = getCompanyLogoUrlWithFallback(position.ticker, position.displayName);
                  const isGainPositive = unrealizedGain >= 0;
                  const isDailyChangePositive = dailyChangePct >= 0;

                  return (
                    <TableRow
                      key={position.id}
                      className="border-b transition-colors hover:bg-muted/30 cursor-pointer"
                    >
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="relative w-8 h-8 rounded-full overflow-hidden flex-shrink-0 bg-muted">
                            <img
                              src={logoUrl}
                              alt={position.ticker}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                // Fallback to placeholder if image fails to load
                                const target = e.target as HTMLImageElement;
                                target.src = getCompanyLogoUrlWithFallback(position.ticker, position.displayName);
                              }}
                            />
                          </div>
                          <span className="font-semibold">{position.ticker}</span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap min-w-[150px]">{position.displayName}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{position.sharesOwned.toFixed(4)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">${position.avgCostPerShare.toFixed(2)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">${costBasisValue.toFixed(2)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {position.currentPrice !== undefined ? (
                          <div className="flex items-center justify-end gap-2">
                            <span>${position.currentPrice.toFixed(2)}</span>
                            {dailyChangePct !== 0 && (
                              <FinanceTermTooltip termKey="dailyChange" variant="text">
                                <Badge
                                  variant="outline"
                                  className={`text-xs rounded-full px-2 py-0 ${
                                    isDailyChangePositive
                                      ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                      : "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20"
                                  }`}
                                >
                                  {isDailyChangePositive ? "+" : ""}
                                  {dailyChangePct.toFixed(2)}%
                                </Badge>
                              </FinanceTermTooltip>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">N/A</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {position.marketValue !== undefined ? (
                          `$${marketValue.toFixed(2)}`
                        ) : (
                          <span className="text-muted-foreground">N/A</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {position.currentPrice !== undefined ? (
                          <div className="flex flex-col items-end gap-1">
                            <span className={`font-medium ${isGainPositive ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                              {isGainPositive ? "+" : ""}${unrealizedGain.toFixed(2)}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-xs rounded-full px-2 py-0 w-fit ${
                                isGainPositive
                                  ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                  : "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20"
                              }`}
                            >
                              {isGainPositive ? "+" : ""}
                              {unrealizedGainPct.toFixed(2)}%
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">N/A</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {position.sectorFinSight ? (
                          <Badge variant="secondary">{position.sectorFinSight}</Badge>
                        ) : position.sectorRaw ? (
                          <Badge variant="outline">{position.sectorRaw}</Badge>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {position.assetType ? (
                          <Badge variant="outline">{position.assetType}</Badge>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="opacity-50 hover:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              // TODO: Implement edit
                              alert("Edit coming soon");
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="opacity-50 hover:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(position.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

