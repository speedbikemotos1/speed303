import Dashboard from "@/pages/Dashboard";
import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { FileText, Plus, Trash2, Search, CheckCircle2, Eye, ChevronRight, AlertCircle, Printer, X, History } from "lucide-react";
import type { DeliveryNoteLine } from "@shared/schema";
import logoImg from "@assets/LOGOBranding_1771926826080.png";
import { formatNum3, COMPANY, buildPrintHtml } from "@/lib/printUtils";

// ─── Types ────────────────────────────────────────────────────────────────────
type ProductFamily = { id: number; name: string };
type Product = { id: number; reference: string; designation: string; familyId: number | null; defaultPrice: number; tvaPct: number; availableQty: number; familyName: string | null };
type ProductSerial = { id: number; productId: number; serialNumber: string; purchasePrice: number; status: string };
type LivraisonLine = { id: number; ref: string; designation: string; serialNumber: string; prix: number; purchasePrice?: number; tvaPct: number; remise: number; prixTtc: number; montantHt: number; montantTva: number; montantTtc: number; productSerialId?: number };
type Livraison = { id: number; bonNumber: string; date: string; commercial: string; clientName: string; idClient: string; status: string; factureNumber?: string; lines?: LivraisonLine[]; totalHt?: number; totalTtc?: number };
type Client = { id: number; nomPrenom: string; uniqueNumber?: string; numeroTelephone?: string };

type OldBonGroup = {
  kind: "old";
  bonNumber: string;
  date: string;
  commercial: string;
  client: string;
  idClient: string;
  factureNumber: string;
  lines: DeliveryNoteLine[];
  totalHt: number;
  totalTva: number;
  totalTtc: number;
};
type NewBonItem = { kind: "new" } & Livraison;
type UnifiedBL = OldBonGroup | NewBonItem;

const fmt = (n: number) => formatNum3(n);

function calcLine(prix: number, tva: number, remise: number) {
  const ht = prix * (1 - remise / 100);
  const tvaAmt = ht * (tva / 100);
  return { ht, tva: tvaAmt, ttc: ht + tvaAmt };
}

// ─── Group old BLs by bonNumber ───────────────────────────────────────────────
function groupByBon(lines: DeliveryNoteLine[]): OldBonGroup[] {
  const map = new Map<string, OldBonGroup>();
  for (const line of lines) {
    if (!map.has(line.bonNumber)) {
      map.set(line.bonNumber, { kind: "old", bonNumber: line.bonNumber, date: line.date, commercial: line.commercial, client: line.client, idClient: line.idClient, factureNumber: line.factureNumber, lines: [], totalHt: 0, totalTva: 0, totalTtc: 0 });
    }
    const g = map.get(line.bonNumber)!;
    g.lines.push(line);
    g.totalHt += line.montantHt;
    g.totalTva += line.montantTva;
    g.totalTtc += line.montantTtc;
  }
  return Array.from(map.values());
}

// ─── Print: Old BL (history) ─────────────────────────────────────────────────
function buildOldBLPrintHtml(bon: OldBonGroup, logoSrc: string): string {
  const linesHtml = bon.lines.map(line => {
    const snRow = line.serialNumber
      ? `<tr><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;font-style:italic;font-size:9px;color:#555;">${line.serialNumber}</td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td></tr>`
      : "";
    return `<tr>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.ref}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;">${line.designation.trim()}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${Number(line.qte).toFixed(2)}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.tva.replace('%', '')}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:right;">${fmt(line.prix)}</td>
    </tr>${snRow}`;
  }).join("");
  return buildPrintHtml(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
      <img src="${logoSrc}" alt="Logo" style="width:70px;height:70px;object-fit:contain;" />
      <div style="text-align:right;font-size:10px;line-height:1.6;"><div>${COMPANY.address}</div><div>${COMPANY.phone}</div><div>Matricule Fiscal : ${COMPANY.mf}</div></div>
    </div>
    <div style="text-align:center;font-weight:bold;font-size:13px;border-top:1px solid #000;border-bottom:1px solid #000;padding:4px 0;margin-bottom:12px;">Bon de Livraison N° : <u>${bon.bonNumber}</u></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
      <div style="font-size:10px;"><strong>Date :</strong> ${bon.date}</div>
      <div style="border:1px solid #aaa;padding:6px 10px;font-size:10px;min-width:260px;">
        <div style="font-weight:bold;text-align:center;border-bottom:1px solid #ccc;padding-bottom:2px;margin-bottom:4px;">Client</div>
        <div><strong>Code :</strong> ${bon.idClient}</div><div><strong>Raison sociale :</strong> ${bon.client}</div>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:10px;margin-bottom:12px;">
      <thead><tr style="background:#f0f0f0;"><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:80px;">Référence</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;">Désignation</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">Quantité</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">TVA(%)</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:100px;">Prix Unitaire</th></tr></thead>
      <tbody>${linesHtml}</tbody>
    </table>
    <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
      <div style="font-size:10px;width:210px;">
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;padding:2px 8px;"><span>Montant HT :</span><strong>${fmt(bon.totalHt)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:2px 8px;"><span>Montant TVA :</span><strong>${fmt(bon.totalTva)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:3px 8px;font-weight:bold;"><span>Montant TTC :</span><span>${fmt(bon.totalTtc)}</span></div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:30px;font-size:10px;">
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>${COMPANY.name}</strong></div><div style="margin-top:30px;border-top:1px solid #000;width:130px;"></div></div>
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>Client</strong></div><div style="margin-top:30px;border-top:1px solid #000;width:130px;"></div></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:15px;font-size:9px;color:#666;border-top:1px solid #ddd;padding-top:4px;"><span>${bon.date}</span><span>Page : 1</span></div>
  `, `BL ${bon.bonNumber}`);
}

// ─── Print: New BL (motos) ────────────────────────────────────────────────────
function buildNewBLPrintHtml(liv: Livraison, lines: LivraisonLine[], logoSrc: string): string {
  const totalHt = lines.reduce((s, l) => s + l.montantHt, 0);
  const totalTva = lines.reduce((s, l) => s + l.montantTva, 0);
  const totalTtc = lines.reduce((s, l) => s + l.montantTtc, 0);
  const linesHtml = lines.map(line => {
    const snRow = line.serialNumber
      ? `<tr><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;font-style:italic;font-size:9px;color:#555;">${line.serialNumber}</td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td><td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td></tr>`
      : "";
    return `<tr><td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.ref}</td><td style="border:1px solid #ccc;padding:3px 6px;">${line.designation.trim()}</td><td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">1,00</td><td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.tvaPct}</td><td style="border:1px solid #ccc;padding:3px 6px;text-align:right;">${fmt(line.prix)}</td></tr>${snRow}`;
  }).join("");
  return buildPrintHtml(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
      <img src="${logoSrc}" alt="Logo" style="width:70px;height:70px;object-fit:contain;" />
      <div style="text-align:right;font-size:10px;line-height:1.6;"><div>${COMPANY.address}</div><div>${COMPANY.phone}</div><div>Matricule Fiscal : ${COMPANY.mf}</div></div>
    </div>
    <div style="text-align:center;font-weight:bold;font-size:13px;border-top:1px solid #000;border-bottom:1px solid #000;padding:4px 0;margin-bottom:12px;">Bon de Livraison N° : <u>${liv.bonNumber}</u></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
      <div style="font-size:10px;"><strong>Date :</strong> ${liv.date}</div>
      <div style="border:1px solid #aaa;padding:6px 10px;font-size:10px;min-width:260px;">
        <div style="font-weight:bold;text-align:center;border-bottom:1px solid #ccc;padding-bottom:2px;margin-bottom:4px;">Client</div>
        <div><strong>Code :</strong> ${liv.idClient}</div><div><strong>Raison sociale :</strong> ${liv.clientName}</div>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:10px;margin-bottom:12px;">
      <thead><tr style="background:#f0f0f0;"><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:80px;">Référence</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;">Désignation</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">Quantité</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">TVA(%)</th><th style="border:1px solid #888;padding:4px 6px;text-align:center;width:100px;">Prix Unitaire</th></tr></thead>
      <tbody>${linesHtml}</tbody>
    </table>
    <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
      <div style="font-size:10px;width:210px;">
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;padding:2px 8px;"><span>Montant HT :</span><strong>${fmt(totalHt)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:2px 8px;"><span>Montant TVA :</span><strong>${fmt(totalTva)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:3px 8px;font-weight:bold;"><span>Montant TTC :</span><span>${fmt(totalTtc)}</span></div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:30px;font-size:10px;">
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>${COMPANY.name}</strong></div><div style="margin-top:30px;border-top:1px solid #000;width:130px;"></div></div>
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>Client</strong></div><div style="margin-top:30px;border-top:1px solid #000;width:130px;"></div></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:15px;font-size:9px;color:#666;border-top:1px solid #ddd;padding-top:4px;"><span>${liv.date}</span><span>Page : 1</span></div>
  `, `BL ${liv.bonNumber}`);
}

function triggerPrint(html: string) {
  const win = window.open("", "_blank", "width=850,height=1100");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 600);
}

// ─── Old BL Print Preview ─────────────────────────────────────────────────────
function OldBLPreview({ bon }: { bon: OldBonGroup }) {
  return (
    <div className="bg-white text-black font-sans text-[10.5px] w-full">
      <div className="flex items-start justify-between mb-3">
        <img src={logoImg} alt="Logo" className="w-20 h-20 object-contain" />
        <div className="text-right text-[10px] leading-5">
          <div>{COMPANY.address}</div><div>{COMPANY.phone}</div><div>Matricule Fiscal : {COMPANY.mf}</div>
        </div>
      </div>
      <div className="text-center font-bold text-[13px] border-b border-t border-black py-1 mb-3">
        Bon de Livraison N° : <span className="underline">{bon.bonNumber}</span>
      </div>
      <div className="flex justify-between mb-3 gap-4">
        <div className="text-[10px]"><div><span className="font-bold">Date :</span> {bon.date}</div></div>
        <div className="border border-gray-400 px-3 py-1.5 text-[10px] min-w-[260px]">
          <div className="font-bold text-center border-b border-gray-300 pb-0.5 mb-1">Client</div>
          <div><span className="font-bold">Code :</span> {bon.idClient}</div>
          <div><span className="font-bold">Raison sociale :</span> {bon.client}</div>
        </div>
      </div>
      <table className="w-full border-collapse text-[10px] mb-3">
        <thead>
          <tr className="border border-gray-600">
            <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[80px]">Référence</th>
            <th className="border border-gray-400 px-2 py-1 text-center font-bold">Désignation</th>
            <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[60px]">Quantité</th>
            <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[60px]">TVA(%)</th>
            <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[90px]">Prix Unitaire</th>
          </tr>
        </thead>
        <tbody>
          {bon.lines.map(line => (
            <>
              <tr key={`${line.id}-main`} className="border border-gray-300">
                <td className="border border-gray-300 px-2 py-1 text-center">{line.ref}</td>
                <td className="border border-gray-300 px-2 py-1">{line.designation.trim()}</td>
                <td className="border border-gray-300 px-2 py-1 text-center">{Number(line.qte).toFixed(2)}</td>
                <td className="border border-gray-300 px-2 py-1 text-center">{line.tva.replace('%', '')}</td>
                <td className="border border-gray-300 px-2 py-1 text-right">{fmt(line.prix)}</td>
              </tr>
              {line.serialNumber && (
                <tr key={`${line.id}-sn`} className="border-x border-gray-300">
                  <td className="px-2 pb-1"></td>
                  <td className="px-2 pb-1 italic text-[9px] text-gray-600">{line.serialNumber}</td>
                  <td className="px-2 pb-1"></td><td className="px-2 pb-1"></td><td className="px-2 pb-1"></td>
                </tr>
              )}
            </>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end mb-5">
        <div className="text-[10px] w-[200px]">
          <div className="flex justify-between border border-gray-300 px-2 py-0.5"><span>Montant HT :</span><span className="font-bold">{fmt(bon.totalHt)}</span></div>
          <div className="flex justify-between border-x border-b border-gray-300 px-2 py-0.5"><span>Montant TVA :</span><span className="font-bold">{fmt(bon.totalTva)}</span></div>
          <div className="flex justify-between border-x border-b border-gray-300 px-2 py-0.5 font-bold"><span>Montant TTC :</span><span>{fmt(bon.totalTtc)}</span></div>
        </div>
      </div>
      <div className="flex justify-between mt-8 text-[10px]">
        <div className="text-center"><div className="font-bold">Signature et Cachet</div><div className="font-bold">{COMPANY.name}</div><div className="mt-8 border-t border-black w-32"></div></div>
        <div className="text-center"><div className="font-bold">Signature et Cachet</div><div className="font-bold">Client</div><div className="mt-8 border-t border-black w-32"></div></div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function LivraisonPage() {
  const [view, setView] = useState<"list" | "new" | "detail">("list");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [printOldBon, setPrintOldBon] = useState<OldBonGroup | null>(null);
  const [search, setSearch] = useState("");
  const imgRef = useRef<HTMLImageElement>(null);
  const { toast } = useToast();

  const { data: newLivraisons = [], isLoading: loadingNew } = useQuery<Livraison[]>({ queryKey: ["/api/livraisons"] });
  const { data: oldLines = [], isLoading: loadingOld } = useQuery<DeliveryNoteLine[]>({ queryKey: ["/api/bons-livraison"] });

  const oldBons = useMemo(() => groupByBon(oldLines), [oldLines]);

  const unified: UnifiedBL[] = useMemo(() => {
    const items: UnifiedBL[] = [
      ...oldBons.map(b => b as UnifiedBL),
      ...newLivraisons.map(l => ({ kind: "new" as const, ...l })),
    ];
    return items.sort((a, b) => b.bonNumber.localeCompare(a.bonNumber));
  }, [oldBons, newLivraisons]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return unified;
    return unified.filter(bl => {
      const client = bl.kind === "old" ? bl.client : bl.clientName;
      return bl.bonNumber.toLowerCase().includes(q) || client.toLowerCase().includes(q) || bl.date.toLowerCase().includes(q);
    });
  }, [unified, search]);

  const isLoading = loadingNew || loadingOld;
  const totalBLs = unified.length;
  const totalNew = newLivraisons.length;
  const totalOld = oldBons.length;

  const handlePrintNew = (liv: Livraison) => {
    if (!liv.lines || liv.lines.length === 0) {
      toast({ title: "Pas de lignes", description: "Ouvrez le bon pour imprimer.", variant: "destructive" });
      return;
    }
    const logoSrc = imgRef.current?.src || logoImg;
    triggerPrint(buildNewBLPrintHtml(liv, liv.lines, logoSrc));
  };

  return (
    <Dashboard contentOnly>
      <img ref={imgRef} src={logoImg} alt="" className="hidden" />
      <div className="flex flex-col gap-6 p-6 max-w-7xl mx-auto min-h-screen">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-gradient-to-br from-violet-600 to-violet-800 rounded-2xl shadow-lg ring-4 ring-white">
              <FileText className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-gray-900 uppercase italic">Bons de Livraison</h1>
              <p className="text-gray-500 font-medium">
                {totalBLs} total — {totalNew} motos · {totalOld} historique
              </p>
            </div>
          </div>
          {view === "list" && (
            <Button className="gap-1.5 bg-violet-700 hover:bg-violet-800" onClick={() => setView("new")} data-testid="button-new-livraison">
              <Plus className="w-4 h-4" />Nouveau BL
            </Button>
          )}
          {view !== "list" && (
            <Button variant="outline" onClick={() => { setView("list"); setDetailId(null); }} data-testid="button-back-list">
              ← Retour à la liste
            </Button>
          )}
        </header>

        {view === "list" && (
          <div className="flex flex-col gap-4">
            {/* Search */}
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input className="pl-9" placeholder="N° BL, client, date..." value={search} onChange={e => setSearch(e.target.value)} data-testid="input-search-bl" />
              {search && <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>}
            </div>

            <div className="overflow-x-auto rounded-2xl border shadow-sm bg-white">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    {["N° BL", "Date", "Client", "ID Client", "Total TTC", "Statut", ""].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-black text-gray-500 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {isLoading && <tr><td colSpan={7} className="text-center py-8 text-gray-400">Chargement...</td></tr>}
                  {!isLoading && filtered.length === 0 && (
                    <tr><td colSpan={7} className="text-center py-10 text-gray-400">
                      <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                      {search ? "Aucun résultat pour cette recherche." : "Aucun bon de livraison."}
                    </td></tr>
                  )}
                  {filtered.map(bl => (
                    <tr
                      key={`${bl.kind}-${bl.bonNumber}`}
                      className="border-t border-border/50 hover:bg-muted/20 transition-colors"
                      data-testid={`row-bl-${bl.bonNumber}`}
                    >
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-violet-700 text-xs">{bl.bonNumber}</span>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground text-xs">{bl.date}</td>
                      <td className="px-4 py-2.5 font-medium max-w-[180px] truncate">
                        {bl.kind === "old" ? bl.client : bl.clientName || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground font-mono">
                        {bl.idClient || "—"}
                      </td>
                      <td className="px-4 py-2.5 font-bold font-mono text-xs tabular-nums">
                        {bl.kind === "old"
                          ? `${fmt(bl.totalTtc)} TND`
                          : bl.totalTtc ? `${fmt(bl.totalTtc)} TND` : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {bl.kind === "old" ? (
                          <Badge variant="secondary" className="bg-gray-100 text-gray-600 hover:bg-gray-100 gap-1 text-[10px]">
                            <History className="w-3 h-3" />Historique
                          </Badge>
                        ) : bl.status === "validated" ? (
                          <Badge variant="secondary" className="bg-green-100 text-green-800 hover:bg-green-100 text-[10px]">✓ Validé</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[10px]">Brouillon</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex gap-1 justify-end">
                          {bl.kind === "old" ? (
                            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => setPrintOldBon(bl)} data-testid={`btn-print-old-${bl.bonNumber}`}>
                              <Printer className="w-3.5 h-3.5" />Imprimer
                            </Button>
                          ) : (
                            <>
                              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => { setDetailId(bl.id); setView("detail"); }} data-testid={`btn-view-new-${bl.id}`}>
                                <Eye className="w-3.5 h-3.5" />Voir
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => handlePrintNew(bl)} data-testid={`btn-print-new-${bl.id}`}>
                                <Printer className="w-3.5 h-3.5" />Imprimer
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {view === "new" && (
          <LivraisonForm
            toast={toast}
            onSaved={id => {
              queryClient.invalidateQueries({ queryKey: ["/api/livraisons"] });
              queryClient.invalidateQueries({ queryKey: ["/api/livraisons/next-number"] });
              setDetailId(id);
              setView("detail");
            }}
          />
        )}

        {view === "detail" && detailId && (
          <LivraisonDetail
            id={detailId}
            toast={toast}
            onDeleted={() => {
              queryClient.invalidateQueries({ queryKey: ["/api/livraisons"] });
              setView("list");
            }}
          />
        )}
      </div>

      {/* Old BL Print Dialog */}
      {printOldBon && (
        <Dialog open onOpenChange={() => setPrintOldBon(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between">
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  Bon de Livraison — {printOldBon.bonNumber}
                </DialogTitle>
                <Button
                  onClick={() => { const logoSrc = imgRef.current?.src || logoImg; triggerPrint(buildOldBLPrintHtml(printOldBon, logoSrc)); }}
                  size="sm" className="flex items-center gap-2 mr-8"
                  data-testid="btn-print-old-bl"
                >
                  <Printer className="w-4 h-4" />Imprimer
                </Button>
              </div>
            </DialogHeader>
            <div className="border rounded p-5 bg-white shadow-inner">
              <OldBLPreview bon={printOldBon} />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </Dashboard>
  );
}

// ─── New BL Form ───────────────────────────────────────────────────────────────
function LivraisonForm({ toast, onSaved }: {
  toast: ReturnType<typeof useToast>["toast"]; onSaved: (id: number) => void;
}) {
  const today = new Date().toLocaleDateString("fr-TN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const [date, setDate] = useState(today);
  const [commercial, setCommercial] = useState("HADJ SALEM Karim");
  const [clientName, setClientName] = useState("");
  const [idClient, setIdClient] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [filterFamily, setFilterFamily] = useState("all");
  const [serialModal, setSerialModal] = useState<{ product: Product } | null>(null);
  const [draftLines, setDraftLines] = useState<LivraisonLine[]>([]);

  const { data: nextNumber } = useQuery<{ bonNumber: string }>({ queryKey: ["/api/livraisons/next-number"] });
  const { data: families = [] } = useQuery<ProductFamily[]>({ queryKey: ["/api/product-families"] });
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["/api/stock/products", filterFamily, productSearch],
    queryFn: () => {
      const p = new URLSearchParams();
      if (filterFamily !== "all") p.set("familyId", filterFamily);
      if (productSearch) p.set("search", productSearch);
      return fetch(`/api/stock/products?${p}`, { credentials: "include" }).then(r => r.json());
    },
  });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ["/api/clients"] });
  const { data: availableSerials = [], isLoading: loadingSerials } = useQuery<ProductSerial[]>({
    queryKey: ["/api/stock/serials", serialModal?.product?.id, "available"],
    queryFn: () => serialModal ? fetch(`/api/stock/serials?productId=${serialModal.product.id}&available=true`, { credentials: "include" }).then(r => r.json()) : Promise.resolve([]),
    enabled: !!serialModal,
  });

  const filteredClients = clients.filter((c: Client) => {
    const name = (c.nomPrenom ?? "").toLowerCase();
    return name.includes(clientSearch.toLowerCase()) || (c.uniqueNumber ?? "").toLowerCase().includes(clientSearch.toLowerCase());
  }).slice(0, 8);

  const selectSerial = (serial: ProductSerial) => {
    if (!serialModal) return;
    const p = serialModal.product;
    const c = calcLine(p.defaultPrice, p.tvaPct, 0);
    setDraftLines(prev => [...prev, { id: Date.now(), ref: p.reference, designation: p.designation, serialNumber: serial.serialNumber, prix: p.defaultPrice, purchasePrice: serial.purchasePrice, tvaPct: p.tvaPct, remise: 0, prixTtc: c.ttc, montantHt: c.ht, montantTva: c.tva, montantTtc: c.ttc, productSerialId: serial.id }]);
    setSerialModal(null);
  };

  const updateDraftLine = (id: number, field: "prix" | "remise", value: number) => {
    setDraftLines(prev => prev.map(l => {
      if (l.id !== id) return l;
      const prix = field === "prix" ? value : l.prix;
      const remise = field === "remise" ? value : l.remise;
      const c = calcLine(prix, l.tvaPct, remise);
      return { ...l, prix, remise, prixTtc: c.ttc, montantHt: c.ht, montantTva: c.tva, montantTtc: c.ttc };
    }));
  };

  const removeDraftLine = (id: number) => setDraftLines(prev => prev.filter(l => l.id !== id));
  const totals = draftLines.reduce((acc, l) => ({ ht: acc.ht + l.montantHt, tva: acc.tva + l.montantTva, ttc: acc.ttc + l.montantTtc }), { ht: 0, tva: 0, ttc: 0 });

  const createMut = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/livraisons", { bonNumber: nextNumber?.bonNumber, date, commercial, clientName, idClient, status: "draft" });
      const liv: Livraison = await res.json();
      for (const line of draftLines) {
        await apiRequest("POST", `/api/livraisons/${liv.id}/lines`, { ref: line.ref, designation: line.designation, serialNumber: line.serialNumber, prix: line.prix, tvaPct: line.tvaPct, remise: line.remise, prixTtc: line.prixTtc, montantHt: line.montantHt, montantTva: line.montantTva, montantTtc: line.montantTtc, productSerialId: line.productSerialId });
      }
      return liv;
    },
    onSuccess: (liv) => { queryClient.invalidateQueries({ queryKey: ["/api/stock/products"] }); toast({ title: "Bon créé", description: `${nextNumber?.bonNumber} — ${draftLines.length} ligne(s)` }); onSaved(liv.id); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const canSave = draftLines.length > 0 && !!clientName.trim();

  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-black uppercase tracking-wide text-gray-600">En-tête du bon</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="text-xs font-semibold text-gray-600 mb-1 block">Bon N°</label><Input value={nextNumber?.bonNumber ?? ""} readOnly className="bg-gray-50 font-mono font-bold" data-testid="input-livraison-number" /></div>
            <div><label className="text-xs font-semibold text-gray-600 mb-1 block">Date</label><Input value={date} onChange={e => setDate(e.target.value)} data-testid="input-livraison-date" /></div>
            <div><label className="text-xs font-semibold text-gray-600 mb-1 block">Commercial</label><Input value={commercial} onChange={e => setCommercial(e.target.value)} data-testid="input-livraison-commercial" /></div>
            <div className="relative">
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Client</label>
              <Input value={clientSearch || clientName} onChange={e => { setClientSearch(e.target.value); setClientName(e.target.value); setShowClientDropdown(true); }} onFocus={() => setShowClientDropdown(true)} placeholder="Rechercher client..." data-testid="input-livraison-client" />
              {showClientDropdown && clientSearch && (
                <div className="absolute top-full left-0 right-0 z-50 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto mt-1">
                  {filteredClients.map((c: Client) => (
                    <button key={c.id} onClick={() => { setClientName(c.nomPrenom); setIdClient(c.uniqueNumber ?? ""); setClientSearch(""); setShowClientDropdown(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex justify-between" data-testid={`button-select-client-${c.id}`}>
                      <span className="font-semibold">{c.nomPrenom}</span>
                      <span className="text-gray-400 text-xs font-mono">{c.uniqueNumber}</span>
                    </button>
                  ))}
                  {filteredClients.length === 0 && <p className="px-3 py-2 text-sm text-gray-400">Aucun client trouvé.</p>}
                </div>
              )}
            </div>
          </div>
          {clientName && (
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div><label className="text-xs font-semibold text-gray-600 mb-1 block">ID Client</label><Input value={idClient} onChange={e => setIdClient(e.target.value)} placeholder="411100xxx" data-testid="input-livraison-idclient" /></div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-black uppercase tracking-wide text-gray-600">Ajouter un produit</CardTitle></CardHeader>
        <CardContent>
          <div className="flex gap-3 flex-wrap">
            <Select value={filterFamily} onValueChange={setFilterFamily}>
              <SelectTrigger className="w-44" data-testid="select-livraison-family"><SelectValue placeholder="Famille" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Toutes familles</SelectItem>{families.map(f => <SelectItem key={f.id} value={f.id.toString()}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input className="pl-9" placeholder="Réf. ou désignation..." value={productSearch} onChange={e => setProductSearch(e.target.value)} data-testid="input-search-product-livraison" />
            </div>
          </div>
          <div className="mt-3 overflow-x-auto border rounded-xl">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b"><tr>{["Réf.", "Désignation", "Famille", "Prix vente", "TVA", "Qté dispo", ""].map(h => <th key={h} className="px-3 py-2 text-left text-xs font-bold text-gray-500">{h}</th>)}</tr></thead>
              <tbody>
                {products.slice(0, 8).map(p => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-violet-50 transition-colors" data-testid={`row-product-bl-${p.id}`}>
                    <td className="px-3 py-2 font-mono font-bold text-violet-700">{p.reference}</td>
                    <td className="px-3 py-2">{p.designation}</td>
                    <td className="px-3 py-2 text-gray-400 text-xs">{p.familyName ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{fmt(p.defaultPrice)} TND</td>
                    <td className="px-3 py-2 text-gray-500">{p.tvaPct}%</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary" className={p.availableQty > 0 ? "bg-green-100 text-green-800 hover:bg-green-100" : "bg-red-100 text-red-800 hover:bg-red-100"} data-testid={`text-dispo-${p.id}`}>{p.availableQty}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <Button size="sm" variant="outline" disabled={!p.availableQty || p.availableQty === 0} onClick={() => setSerialModal({ product: p })} className="gap-1 text-xs" data-testid={`button-select-serial-${p.id}`}>
                        Choisir N/S <ChevronRight className="w-3 h-3" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {products.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-400">Aucun produit.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {draftLines.length > 0 && (
        <Card className="rounded-2xl border shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-black uppercase tracking-wide text-gray-600">Lignes du bon — {draftLines.length} article(s)</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b"><tr>{["Réf.", "Désignation", "N° Série", "Prix achat", "Prix vente HT", "TVA%", "Remise%", "Montant TTC", ""].map(h => <th key={h} className="px-2 py-2 text-left text-xs font-bold text-gray-500">{h}</th>)}</tr></thead>
                <tbody>
                  {draftLines.map(l => (
                    <tr key={l.id} className="border-b last:border-0" data-testid={`row-bl-line-${l.id}`}>
                      <td className="px-2 py-2 font-mono font-bold text-violet-700">{l.ref}</td>
                      <td className="px-2 py-2 text-gray-700 max-w-44 truncate">{l.designation}</td>
                      <td className="px-2 py-2 font-mono text-xs text-green-700 font-bold">{l.serialNumber}</td>
                      <td className="px-2 py-2 font-mono text-xs text-orange-600">{l.purchasePrice != null ? fmt(l.purchasePrice) : "—"}</td>
                      <td className="px-2 py-2"><Input type="number" step="0.001" value={l.prix} onChange={e => updateDraftLine(l.id, "prix", Number(e.target.value))} className="w-28 h-7 text-sm" data-testid={`input-bl-prix-${l.id}`} /></td>
                      <td className="px-2 py-2 text-gray-500">{l.tvaPct}%</td>
                      <td className="px-2 py-2"><Input type="number" value={l.remise} onChange={e => updateDraftLine(l.id, "remise", Number(e.target.value))} className="w-16 h-7 text-sm text-center" data-testid={`input-bl-remise-${l.id}`} /></td>
                      <td className="px-2 py-2 font-mono font-bold">{fmt(l.montantTtc)}</td>
                      <td className="px-2 py-2"><Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeDraftLine(l.id)} data-testid={`button-remove-bl-line-${l.id}`}><Trash2 className="w-3.5 h-3.5" /></Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {draftLines.length > 0 && (
        <div className="flex flex-col sm:flex-row items-end justify-between gap-4">
          <div className="bg-gray-50 border rounded-2xl p-4 flex gap-8">
            {[{ label: "Montant HT", value: fmt(totals.ht) }, { label: "Montant TVA", value: fmt(totals.tva) }, { label: "Montant TTC", value: fmt(totals.ttc) }].map(t => (
              <div key={t.label}><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t.label}</p><p className="text-xl font-black text-gray-900 font-mono">{t.value} TND</p></div>
            ))}
          </div>
          <div className="flex flex-col gap-2 items-end">
            {!clientName && <p className="text-sm text-amber-600 flex items-center gap-1"><AlertCircle className="w-4 h-4" />Saisir le client avant d'enregistrer.</p>}
            <Button size="lg" disabled={!canSave || createMut.isPending} onClick={() => createMut.mutate()} className="gap-2 min-w-48 bg-violet-700 hover:bg-violet-800" data-testid="button-save-livraison">
              {createMut.isPending ? "Enregistrement..." : "Enregistrer le bon"}
            </Button>
          </div>
        </div>
      )}

      <Dialog open={!!serialModal} onOpenChange={o => !o && setSerialModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Choisir un numéro de série</DialogTitle></DialogHeader>
          {serialModal && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-gray-700">{serialModal.product.designation}</p>
              {loadingSerials && <p className="text-center text-gray-400 py-4">Chargement...</p>}
              <div className="max-h-64 overflow-y-auto flex flex-col gap-1">
                {availableSerials
                  .filter(s => !draftLines.some(l => l.productSerialId === s.id))
                  .map(s => (
                    <button key={s.id} onClick={() => selectSerial(s)} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border hover:bg-violet-50 hover:border-violet-300 transition-colors text-sm" data-testid={`button-serial-${s.id}`}>
                      <span className="font-mono font-bold text-gray-800">{s.serialNumber}</span>
                      <span className="text-xs text-orange-600 font-mono">{formatNum3(s.purchasePrice)} TND achat</span>
                    </button>
                  ))}
                {!loadingSerials && availableSerials.filter(s => !draftLines.some(l => l.productSerialId === s.id)).length === 0 && (
                  <div className="text-center py-4 text-gray-400">
                    <AlertCircle className="w-6 h-6 mx-auto mb-1 text-amber-400" />
                    <p className="text-sm font-semibold">Aucun numéro disponible.</p>
                    <p className="text-xs">Tous les numéros sont déjà utilisés ou en stock insuffisant.</p>
                  </div>
                )}
              </div>
              <div className="border-t pt-3">
                <p className="text-xs text-gray-500 mb-2">Produit sans numéro de série (accessoire, casque…) :</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-sm"
                  onClick={() => {
                    if (!serialModal) return;
                    const p = serialModal.product;
                    const c = calcLine(p.defaultPrice, p.tvaPct, 0);
                    setDraftLines(prev => [...prev, { id: Date.now(), ref: p.reference, designation: p.designation, serialNumber: "", prix: p.defaultPrice, purchasePrice: undefined, tvaPct: p.tvaPct, remise: 0, prixTtc: c.ttc, montantHt: c.ht, montantTva: c.tva, montantTtc: c.ttc }]);
                    setSerialModal(null);
                  }}
                  data-testid="button-add-no-serial"
                >
                  Ajouter sans numéro de série
                </Button>
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setSerialModal(null)}>Annuler</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── New BL Detail ─────────────────────────────────────────────────────────────
function LivraisonDetail({ id, toast, onDeleted }: {
  id: number; toast: ReturnType<typeof useToast>["toast"]; onDeleted: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const { data: liv, isLoading } = useQuery<Livraison & { lines: LivraisonLine[] }>({ queryKey: ["/api/livraisons", id] });

  const validateMut = useMutation({
    mutationFn: () => apiRequest("POST", `/api/livraisons/${id}/validate`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/livraisons"] }); queryClient.invalidateQueries({ queryKey: ["/api/livraisons", id] }); queryClient.invalidateQueries({ queryKey: ["/api/stock/products"] }); toast({ title: "Bon validé ✓" }); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });
  const deleteMut = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/livraisons/${id}`),
    onSuccess: () => { toast({ title: "Bon supprimé" }); onDeleted(); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const handlePrint = () => {
    if (!liv) return;
    const lines = liv.lines ?? [];
    const logoSrc = imgRef.current?.src || logoImg;
    triggerPrint(buildNewBLPrintHtml(liv, lines, logoSrc));
  };

  if (isLoading) return <p className="text-gray-400">Chargement...</p>;
  if (!liv) return <p className="text-gray-400">Non trouvé.</p>;

  const lines = liv.lines ?? [];
  const totals = lines.reduce((acc, l) => ({ ht: acc.ht + l.montantHt, tva: acc.tva + l.montantTva, ttc: acc.ttc + l.montantTtc }), { ht: 0, tva: 0, ttc: 0 });
  const isDraft = liv.status === "draft";

  return (
    <div className="flex flex-col gap-6">
      <img ref={imgRef} src={logoImg} alt="" className="hidden" />
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="font-black text-lg text-violet-800">BL N° {liv.bonNumber}</CardTitle>
            <Badge variant="secondary" className={isDraft ? "bg-amber-100 text-amber-800 mt-1" : "bg-green-100 text-green-800 mt-1"}>
              {isDraft ? "Brouillon" : "✓ Validé"}
            </Badge>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="gap-1.5" onClick={handlePrint} data-testid="button-print-livraison">
              <Printer className="w-4 h-4" />Imprimer
            </Button>
            {isDraft && (
              <>
                <Button variant="outline" className="gap-1 text-destructive border-destructive/30 hover:bg-destructive/5" onClick={() => deleteMut.mutate()} disabled={deleteMut.isPending} data-testid="button-delete-livraison">
                  <Trash2 className="w-4 h-4" />Supprimer
                </Button>
                <Button className="gap-1.5 bg-green-700 hover:bg-green-800" onClick={() => validateMut.mutate()} disabled={lines.length === 0 || validateMut.isPending} data-testid="button-validate-livraison">
                  <CheckCircle2 className="w-4 h-4" />{validateMut.isPending ? "Validation..." : "Valider le BL"}
                </Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div><span className="text-gray-400 text-xs uppercase font-bold">Date</span><p className="font-semibold">{liv.date}</p></div>
          <div><span className="text-gray-400 text-xs uppercase font-bold">Commercial</span><p className="font-semibold">{liv.commercial || "—"}</p></div>
          <div><span className="text-gray-400 text-xs uppercase font-bold">Client</span><p className="font-semibold">{liv.clientName || "—"}</p></div>
          <div><span className="text-gray-400 text-xs uppercase font-bold">ID Client</span><p className="font-mono font-semibold">{liv.idClient || "—"}</p></div>
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-2xl border shadow-sm bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b"><tr>{["Réf.", "Désignation", "N° Série", "Prix HT", "TVA%", "Remise%", "Montant HT", "Montant TVA", "Montant TTC"].map(h => <th key={h} className="px-3 py-3 text-left text-xs font-black text-gray-500 uppercase">{h}</th>)}</tr></thead>
          <tbody>
            {lines.map(l => (
              <tr key={l.id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="px-3 py-3 font-mono font-bold text-violet-700">{l.ref}</td>
                <td className="px-3 py-3 font-semibold text-gray-800">{l.designation}</td>
                <td className="px-3 py-3 font-mono text-xs text-green-700 font-bold">{l.serialNumber}</td>
                <td className="px-3 py-3 font-mono">{fmt(l.prix)}</td>
                <td className="px-3 py-3">{l.tvaPct}%</td>
                <td className="px-3 py-3">{l.remise}%</td>
                <td className="px-3 py-3 font-mono">{fmt(l.montantHt)}</td>
                <td className="px-3 py-3 font-mono">{fmt(l.montantTva)}</td>
                <td className="px-3 py-3 font-mono font-bold">{fmt(l.montantTtc)}</td>
              </tr>
            ))}
            {lines.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-gray-400">Aucune ligne.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="bg-gray-50 border rounded-2xl p-4 flex gap-8">
        {[{ label: "Montant HT", value: fmt(totals.ht) }, { label: "Montant TVA", value: fmt(totals.tva) }, { label: "Montant TTC", value: fmt(totals.ttc) }].map(t => (
          <div key={t.label}><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t.label}</p><p className="text-xl font-black text-gray-900 font-mono">{t.value} TND</p></div>
        ))}
      </div>
    </div>
  );
}
