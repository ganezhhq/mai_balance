"use client";

import { RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayDate } from "@/lib/format";
import { displayRupees, ibjaRatesUrl, quoteRefreshMs, type MetalQuotes } from "@/lib/investments";

export function MetalRates({ quotes, onQuotes }: { quotes: MetalQuotes | null; onQuotes: (quotes: MetalQuotes | null) => void }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const response = await fetch("/api/investments/quotes", { signal: controller.signal });
      if (!response.ok) throw new Error("Quote request failed");
      onQuotes(await response.json());
      setError(false);
    } catch {
      if (!controller.signal.aborted) {
        setError(true);
        onQuotes(null);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [onQuotes]);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, quoteRefreshMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [refresh]);

  return (
    <Card>
      <CardHeader className="flex items-center justify-between gap-2">
        <CardTitle>IBJA gold and silver rates</CardTitle>
        <Button type="button" size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>
          <RefreshCwIcon aria-hidden="true" /> {loading ? "Checking…" : "Refresh prices"}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([["gold", "24K gold · 999"], ["gold22", "22K gold · 916"], ["gold18", "18K gold · 750"], ["silver", "Silver · 999"]] as const).map(([metal, label]) => {
            const quote = quotes?.[metal];
            return (
              <div key={metal} className="rounded-lg border px-3 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {quote ? <>{displayRupees(Math.round(quote.inrPerGram * 100))}<span className="text-xs font-normal text-muted-foreground"> / g</span></> : loading ? "Checking…" : "Unavailable"}
                  {quote && <span className="block text-xs font-normal text-muted-foreground"><time dateTime={quote.publishedDate}>{displayDate(quote.publishedDate)}</time> · {quote.session}{quotes?.cached && " · Last available"}</span>}
                </dd>
              </div>
            );
          })}
        </dl>
        {error && <p role="status" className="text-sm text-muted-foreground">Metal prices are temporarily unavailable.</p>}
        <p className="text-xs text-muted-foreground">
          Gold uses the selected karat’s published rate. Silver is adjusted for purity. Rates exclude GST and making charges.
          {" "}<a href={ibjaRatesUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">View IBJA rates</a>
        </p>
      </CardContent>
    </Card>
  );
}
