"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";
import { displayRupees, goldKarats, investmentCategories, investmentGoldKarat, investmentMetal, investmentValue, type GoldKarat, type Investment, type InvestmentCategory, type MetalQuotes } from "@/lib/investments";
import { EpfPassbookImport } from "./epf-passbook-import";
import { MetalRates } from "./metal-rates";

const categories = Object.entries(investmentCategories).map(([value, label]) => ({ value: value as InvestmentCategory, label }));
const karats = goldKarats.map((value) => ({ value, label: value }));
const moneyField = (minor: number | null | undefined) => minor == null ? "" : (minor / 100).toFixed(2);
type Action = { kind: "add"; id: string } | { kind: "edit" | "remove"; investment: Investment };

export function InvestmentsView({ holdings }: { holdings: Investment[] }) {
  const router = useRouter();
  const workspaceFetch = useWorkspaceFetch();
  const cancel = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [category, setCategory] = useState<InvestmentCategory>("epf");
  const [karat, setKarat] = useState<GoldKarat | null>("24K");
  const [manualValue, setManualValue] = useState("");
  const [quotes, setQuotes] = useState<MetalQuotes | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = saving || refreshing;
  const metal = investmentMetal(category);
  const editing = action && action.kind !== "add" ? action.investment : undefined;
  const valued = holdings.map((investment) => ({ investment, value: investmentValue(investment, quotes) }));
  const invested = holdings.reduce((sum, item) => sum + item.investedMinor, 0);
  const marketValue = valued.reduce((sum, item) => sum + (item.value ?? 0), 0);
  const missing = valued.filter(({ value }) => value === null).length;

  function open(next: Action) {
    setAction(next);
    setCategory(next.kind === "add" ? "epf" : next.investment.category);
    setKarat(next.kind !== "add" && investmentMetal(next.investment.category) === "gold" ? investmentGoldKarat(next.investment) : "24K");
    setManualValue(next.kind === "add" ? "" : moneyField(next.investment.manualValueMinor));
    setError("");
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    if (action.kind !== "remove" && metal === "gold" && !karat) {
      setError("Choose the gold karat.");
      return;
    }
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const id = action.kind === "add" ? action.id : action.investment.id;
    const version = editing?.version;
    const body = action.kind === "remove" ? { id, version } : {
      id, version, category, name: form.get("name"), invested: form.get("invested"),
      ...(metal === "gold" ? { grams: form.get("grams"), goldKarat: karat }
        : metal === "silver" ? { grams: form.get("grams"), purity: form.get("purity") }
          : { value: form.get("value") }),
    };
    try {
      const response = await workspaceFetch("/api/investments", {
        method: action.kind === "add" ? "POST" : action.kind === "edit" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t save this investment. Try again.");
        if (response.status === 409) refresh(() => router.refresh());
        return;
      }
      setAction(null);
      setNotice(action.kind === "remove" ? "Investment removed." : "Investment saved.");
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t update this investment. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Investments</h1>
          <p className="text-sm text-muted-foreground">Track holdings and their value in this workspace.</p>
        </div>
        <Button type="button" disabled={busy} onClick={() => open({ kind: "add", id: crypto.randomUUID() })}><PlusIcon aria-hidden="true" /> Add investment</Button>
      </div>
      {holdings.length > 0 && (
        <section aria-label="Portfolio summary" className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Total invested", value: displayRupees(invested) },
            { label: missing ? "Value of priced holdings" : "Current value", value: missing === holdings.length ? "Unavailable" : displayRupees(marketValue) },
            { label: "Gain or loss", value: missing ? "Unavailable" : displayRupees(marketValue - invested) },
          ].map(({ label, value }) => (
            <Card key={label} className="gap-2">
              <CardHeader><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
              <CardContent><p className="break-words text-xl font-semibold tabular-nums">{value}</p></CardContent>
            </Card>
          ))}
        </section>
      )}
      <MetalRates quotes={quotes} onQuotes={setQuotes} />
      <Card>
        <CardHeader><CardTitle>Holdings</CardTitle></CardHeader>
        <CardContent>
          {valued.length ? (
            <ul aria-label="Investment holdings" className="divide-y">
              {valued.map(({ investment, value }) => {
                const metal = investmentMetal(investment.category);
                const grade = investmentGoldKarat(investment);
                return (
                  <li key={investment.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="break-words font-medium">{investment.name}</p>
                      <p className="text-xs text-muted-foreground">{investmentCategories[investment.category]}{metal && ` · ${investment.grams} g · ${grade ?? `${investment.purity}% pure`}`}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums">{value === null ? "Quote unavailable" : displayRupees(value)}</p>
                      <p className="text-xs text-muted-foreground">Invested {displayRupees(investment.investedMinor)}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`Edit ${investment.name}`} onClick={() => open({ kind: "edit", investment })}><PencilIcon /></Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`Remove ${investment.name}`} onClick={() => open({ kind: "remove", investment })}><Trash2Icon /></Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No investments yet.</p>}
          <p role="status" className="sr-only">{notice}</p>
        </CardContent>
      </Card>
      <Dialog open={action !== null} onOpenChange={(show) => { if (!show && !saving) setAction(null); }}>
        {action && (
          <DialogContent initialFocus={action.kind === "remove" ? cancel : undefined} showCloseButton={!saving} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{action.kind === "add" ? "Add investment" : action.kind === "edit" ? "Edit investment" : "Remove investment?"}</DialogTitle>
              <DialogDescription>{action.kind === "remove" ? editing?.name : "Enter the amount invested and the details used to estimate its current value."}</DialogDescription>
            </DialogHeader>
            <form method="post" onSubmit={submit} className="grid gap-4">
              {action.kind !== "remove" && (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor="investment-name">Investment name</Label>
                    <Input id="investment-name" name="name" required maxLength={100} defaultValue={editing?.name} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label id="investment-category-label" htmlFor="investment-category">Investment type</Label>
                    <Select items={categories} value={category} onValueChange={(value) => { if (value) setCategory(value); }} disabled={saving}>
                      <SelectTrigger id="investment-category" aria-labelledby="investment-category-label" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>{categories.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="investment-cost">Amount invested (₹)</Label>
                    <Input id="investment-cost" name="invested" inputMode="decimal" required maxLength={15} defaultValue={moneyField(editing?.investedMinor)} />
                  </div>
                  {metal ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor="investment-grams">Weight (g)</Label>
                        <Input id="investment-grams" name="grams" inputMode="decimal" required maxLength={12} defaultValue={editing?.grams ?? ""} />
                      </div>
                      {metal === "gold" ? (
                        <div className="grid gap-1.5">
                          <Label id="investment-karat-label" htmlFor="investment-karat">Gold karat</Label>
                          <Select items={karats} value={karat} onValueChange={setKarat} disabled={saving}>
                            <SelectTrigger id="investment-karat" aria-labelledby="investment-karat-label" className="w-full"><SelectValue placeholder="Choose a karat" /></SelectTrigger>
                            <SelectContent alignItemWithTrigger={false}>{karats.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      ) : <div className="grid gap-1.5">
                        <Label htmlFor="investment-purity">Purity (%)</Label>
                        <Input id="investment-purity" name="purity" inputMode="decimal" required maxLength={6} defaultValue={editing && investmentMetal(editing.category) === "silver" ? editing.purity ?? "100" : "100"} />
                      </div>}
                    </div>
                  ) : (
                    <div className="grid gap-1.5">
                      <Label htmlFor="investment-value">Current value (₹)</Label>
                      <Input id="investment-value" name="value" inputMode="decimal" required maxLength={15} value={manualValue} onChange={(event) => setManualValue(event.currentTarget.value)} />
                    </div>
                  )}
                  {category === "epf" && <EpfPassbookImport disabled={busy} onUseBalance={(minor) => setManualValue(moneyField(minor))} />}
                </>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button ref={cancel} type="button" variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit" variant={action.kind === "remove" ? "destructive" : "default"} disabled={busy}>
                  {action.kind === "remove" ? "Remove investment" : "Save investment"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
