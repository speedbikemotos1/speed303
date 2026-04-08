import Dashboard from "@/pages/Dashboard";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { DeliveryNoteLine, Client } from "@shared/schema";
import { useState, useRef, useMemo, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Printer, Search, FileText, X, Plus, Trash2, Pencil, AlertCircle } from "lucide-react";
import logoImg from "@assets/LOGOBranding_1771926826080.png";
import { formatNum3, COMPANY, buildPrintHtml, openPrintWindow } from "@/lib/printUtils";

type BonGroup = {
  bonNumber: string;
  date: string;
  commercial: string;
  client: string;
  idClient: string;
  matriculeFiscal: string;
  adresseClient: string;
  phoneClient: string;
  factureNumber: string;
  lines: DeliveryNoteLine[];
  totalHt: number;
  totalTva: number;
  totalTtc: number;
};

type DraftLine = {
  id: number;
  ref: string;
  designation: string;
  qte: number;
  prix: number;
  tva: string;
  remise: number;
  serialNumber: string;
};

function groupByBon(lines: DeliveryNoteLine[]): BonGroup[] {
  const map = new Map<string, BonGroup>();
  for (const line of lines) {
    if (!map.has(line.bonNumber)) {
      map.set(line.bonNumber, {
        bonNumber: line.bonNumber,
        date: line.date,
        commercial: line.commercial,
        client: line.client,
        idClient: line.idClient,
        matriculeFiscal: (line as any).matriculeFiscal ?? "",
        adresseClient: (line as any).adresseClient ?? "",
        phoneClient: (line as any).phoneClient ?? "",
        factureNumber: line.factureNumber,
        lines: [],
        totalHt: 0,
        totalTva: 0,
        totalTtc: 0,
      });
    }
    const g = map.get(line.bonNumber)!;
    g.lines.push(line);
    g.totalHt += line.montantHt;
    g.totalTva += line.montantTva;
    g.totalTtc += line.montantTtc;
  }
  return Array.from(map.values()).sort((a, b) => b.bonNumber.localeCompare(a.bonNumber));
}

function calcLine(prix: number, tva: string, remise: number, qte: number) {
  const tvaPct = parseFloat(tva.replace("%", "")) || 0;
  const ht = prix * qte * (1 - remise / 100);
  const tvaAmt = ht * (tvaPct / 100);
  return { ht, tva: tvaAmt, ttc: ht + tvaAmt, prixTtc: prix * (1 + tvaPct / 100) * (1 - remise / 100) };
}

function buildBLPrintHtml(bon: BonGroup, logoSrc: string): string {
  const lines = bon.lines.map((line) => {
    const snRow = line.serialNumber
      ? `<tr>
          <td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td>
          <td style="border:1px solid #ccc;padding:2px 6px;border-top:none;font-style:italic;font-size:9px;color:#555;">${line.serialNumber}</td>
          <td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td>
          <td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td>
          <td style="border:1px solid #ccc;padding:2px 6px;border-top:none;"></td>
        </tr>`
      : "";
    return `<tr>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.ref}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;">${line.designation.trim()}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${Number(line.qte).toFixed(2)}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:center;">${line.tva.replace('%','')}</td>
      <td style="border:1px solid #ccc;padding:3px 6px;text-align:right;">${formatNum3(line.prix)}</td>
    </tr>${snRow}`;
  }).join("");

  const body = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
      <img src="${logoSrc}" alt="Logo" style="width:70px;height:70px;object-fit:contain;" />
      <div style="text-align:right;font-size:10px;line-height:1.6;">
        <div>${COMPANY.address}</div><div>${COMPANY.phone}</div><div>Matricule Fiscal : ${COMPANY.mf}</div>
      </div>
    </div>
    <div style="text-align:center;font-weight:bold;font-size:13px;border-top:1px solid #000;border-bottom:1px solid #000;padding:4px 0;margin-bottom:12px;">
      Bon de Livraison N° : <u>${bon.bonNumber}</u>
    </div>
    <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
      <div style="font-size:10px;"><strong>Date :</strong> ${bon.date}</div>
      <div style="border:1px solid #aaa;padding:6px 10px;font-size:10px;min-width:280px;">
        <div style="font-weight:bold;text-align:center;border-bottom:1px solid #ccc;padding-bottom:2px;margin-bottom:4px;">Client</div>
        <div><strong>Code :</strong> ${bon.idClient}</div>
        <div><strong>Raison sociale :</strong> ${bon.client}</div>
        ${bon.matriculeFiscal ? `<div><strong>Matricule fiscal :</strong> ${bon.matriculeFiscal}</div>` : ""}
        ${bon.adresseClient ? `<div><strong>Adresse :</strong> ${bon.adresseClient}</div>` : ""}
        ${bon.phoneClient ? `<div><strong>Tél :</strong> ${bon.phoneClient}</div>` : ""}
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:10px;margin-bottom:12px;">
      <thead><tr style="background:#f0f0f0;">
        <th style="border:1px solid #888;padding:4px 6px;text-align:center;width:80px;">Référence</th>
        <th style="border:1px solid #888;padding:4px 6px;text-align:center;">Désignation</th>
        <th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">Quantité</th>
        <th style="border:1px solid #888;padding:4px 6px;text-align:center;width:65px;">TVA(%)</th>
        <th style="border:1px solid #888;padding:4px 6px;text-align:center;width:100px;">Prix Unitaire</th>
      </tr></thead>
      <tbody>${lines}</tbody>
    </table>
    <div style="display:flex;justify-content:flex-end;margin-bottom:16px;">
      <div style="font-size:10px;width:220px;">
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;padding:2px 8px;"><span>Montant HT :</span><strong>${formatNum3(bon.totalHt)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:2px 8px;"><span>Montant TVA :</span><strong>${formatNum3(bon.totalTva)}</strong></div>
        <div style="display:flex;justify-content:space-between;border:1px solid #ccc;border-top:none;padding:2px 8px;font-weight:bold;"><span>Montant TTC :</span><span>${formatNum3(bon.totalTtc)}</span></div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:28px;font-size:10px;">
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>${COMPANY.name}</strong></div><div style="margin-top:28px;border-top:1px solid #000;width:130px;"></div></div>
      <div style="text-align:center;"><div><strong>Signature et Cachet</strong></div><div><strong>Client</strong></div><div style="margin-top:28px;border-top:1px solid #000;width:130px;"></div></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:15px;font-size:9px;color:#666;border-top:1px solid #ddd;padding-top:4px;"><span>${bon.date}</span><span>Page : 1</span></div>`;

  return buildPrintHtml(body, `BL ${bon.bonNumber}`);
}

function PrintDialog({ bon, onClose }: { bon: BonGroup; onClose: () => void }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const handlePrint = () => {
    const logoSrc = imgRef.current?.src || logoImg;
    const html = buildBLPrintHtml(bon, logoSrc);
    openPrintWindow(html);
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2"><FileText className="w-4 h-4 text-primary" />BL — {bon.bonNumber}</DialogTitle>
            <Button onClick={handlePrint} size="sm" className="flex items-center gap-2 mr-8" data-testid="btn-print-bl-dialog"><Printer className="w-4 h-4" />Imprimer</Button>
          </div>
        </DialogHeader>
        <div className="border rounded p-5 bg-white shadow-inner">
          <img ref={imgRef} src={logoImg} alt="" className="hidden" />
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
              <div className="text-[10px] space-y-0.5">
                <div><span className="font-bold">Date :</span> {bon.date}</div>
              </div>
              <div className="border border-gray-400 px-3 py-1.5 text-[10px] min-w-[280px]">
                <div className="font-bold text-center border-b border-gray-300 pb-0.5 mb-1">Client</div>
                <div><span className="font-bold">Code :</span> {bon.idClient}</div>
                <div><span className="font-bold">Raison sociale :</span> {bon.client}</div>
                {bon.matriculeFiscal && <div><span className="font-bold">Matricule fiscal :</span> {bon.matriculeFiscal}</div>}
                {bon.adresseClient && <div><span className="font-bold">Adresse :</span> {bon.adresseClient}</div>}
                {bon.phoneClient && <div><span className="font-bold">Tél :</span> {bon.phoneClient}</div>}
              </div>
            </div>
            <table className="w-full border-collapse text-[10px] mb-3">
              <thead>
                <tr>
                  <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[80px]">Référence</th>
                  <th className="border border-gray-400 px-2 py-1 text-center font-bold">Désignation</th>
                  <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[60px]">Quantité</th>
                  <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[60px]">TVA(%)</th>
                  <th className="border border-gray-400 px-2 py-1 text-center font-bold w-[90px]">Prix Unitaire</th>
                </tr>
              </thead>
              <tbody>
                {bon.lines.map((line) => (
                  <>
                    <tr key={`${line.id}-main`} className="border border-gray-300">
                      <td className="border border-gray-300 px-2 py-1 text-center">{line.ref}</td>
                      <td className="border border-gray-300 px-2 py-1">{line.designation.trim()}</td>
                      <td className="border border-gray-300 px-2 py-1 text-center">{Number(line.qte).toFixed(2)}</td>
                      <td className="border border-gray-300 px-2 py-1 text-center">{line.tva.replace('%', '')}</td>
                      <td className="border border-gray-300 px-2 py-1 text-right">{formatNum3(line.prix)}</td>
                    </tr>
                    {line.serialNumber && (
                      <tr key={`${line.id}-sn`} className="border-x border-gray-300">
                        <td className="border-x border-gray-300 px-2 pb-1"></td>
                        <td className="border-x border-gray-300 px-2 pb-1 italic text-[9px] text-gray-600">{line.serialNumber}</td>
                        <td className="border-x border-gray-300 px-2 pb-1"></td>
                        <td className="border-x border-gray-300 px-2 pb-1"></td>
                        <td className="border-x border-gray-300 px-2 pb-1"></td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end mb-5">
              <div className="text-[10px] w-[200px]">
                <div className="flex justify-between border border-gray-300 px-2 py-0.5"><span>Montant HT :</span><span className="font-bold">{formatNum3(bon.totalHt)}</span></div>
                <div className="flex justify-between border-x border-b border-gray-300 px-2 py-0.5"><span>Montant TVA :</span><span className="font-bold">{formatNum3(bon.totalTva)}</span></div>
                <div className="flex justify-between border-x border-b border-gray-300 px-2 py-0.5 font-bold"><span>Montant TTC :</span><span>{formatNum3(bon.totalTtc)}</span></div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ bon, onClose, onDeleted }: { bon: BonGroup; onClose: () => void; onDeleted: () => void }) {
  const { toast } = useToast();
  const deleteMut = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/bons-livraison/${encodeURIComponent(bon.bonNumber)}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bons-livraison"] });
      toast({ title: "BL supprimé", description: `BL ${bon.bonNumber} supprimé avec succès.` });
      onDeleted();
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle className="flex items-center gap-2 text-destructive"><AlertCircle className="w-5 h-5" />Supprimer le BL</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Voulez-vous vraiment supprimer le <strong>BL {bon.bonNumber}</strong> ({bon.client}) ? Cette action est irréversible.</p>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button variant="destructive" onClick={() => deleteMut.mutate()} disabled={deleteMut.isPending} data-testid="btn-confirm-delete-bl">
            {deleteMut.isPending ? "Suppression..." : "Supprimer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BLForm({ editBon, onClose, onSaved }: { editBon: BonGroup | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const isEdit = !!editBon;
  const today = new Date().toLocaleDateString("fr-TN", { day: "2-digit", month: "2-digit", year: "numeric" });

  const [date, setDate] = useState(editBon?.date ?? today);
  const [commercial, setCommercial] = useState(editBon?.commercial ?? "HADJ SALEM Karim");
  const [clientName, setClientName] = useState(editBon?.client ?? "");
  const [idClient, setIdClient] = useState(editBon?.idClient ?? "");
  const [matriculeFiscal, setMatriculeFiscal] = useState(editBon?.matriculeFiscal ?? "");
  const [adresseClient, setAdresseClient] = useState(editBon?.adresseClient ?? "");
  const [phoneClient, setPhoneClient] = useState(editBon?.phoneClient ?? "");
  const [clientSearch, setClientSearch] = useState("");
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [draftLines, setDraftLines] = useState<DraftLine[]>(() =>
    editBon ? editBon.lines.map((l, i) => ({
      id: i + 1, ref: l.ref, designation: l.designation,
      qte: l.qte, prix: l.prix, tva: l.tva, remise: l.remise, serialNumber: l.serialNumber,
    })) : [{ id: 1, ref: "", designation: "", qte: 1, prix: 0, tva: "19%", remise: 0, serialNumber: "" }]
  );

  const { data: nextNumberData } = useQuery<{ bonNumber: string }>({
    queryKey: ["/api/bons-livraison/next-number"],
    enabled: !isEdit,
  });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ["/api/clients"] });

  const bonNumber = isEdit ? editBon!.bonNumber : (nextNumberData?.bonNumber ?? "");

  const filteredClients = useMemo(() => {
    if (!clientSearch.trim()) return [];
    const q = clientSearch.toLowerCase();
    return (clients as Client[]).filter((c) =>
      (c.nomPrenom ?? "").toLowerCase().includes(q) ||
      (c.uniqueNumber ?? "").toLowerCase().includes(q)
    ).slice(0, 8);
  }, [clients, clientSearch]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowClientDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectClient = (c: Client) => {
    setClientName(c.nomPrenom);
    setIdClient(c.uniqueNumber ?? "");
    setMatriculeFiscal((c as any).cin ?? "");
    setAdresseClient((c as any).adresse ?? "");
    setPhoneClient(c.numeroTelephone ?? "");
    setClientSearch("");
    setShowClientDropdown(false);
  };

  const clearClient = () => {
    setClientName("");
    setIdClient("");
    setMatriculeFiscal("");
    setAdresseClient("");
    setPhoneClient("");
    setClientSearch("");
  };

  const addLine = () => setDraftLines(prev => [...prev, { id: Date.now(), ref: "", designation: "", qte: 1, prix: 0, tva: "19%", remise: 0, serialNumber: "" }]);
  const removeLine = (id: number) => setDraftLines(prev => prev.filter(l => l.id !== id));
  const updateLine = (id: number, field: keyof DraftLine, value: any) => setDraftLines(prev => prev.map(l => l.id !== id ? l : { ...l, [field]: value }));

  const buildLines = () => draftLines.filter(l => l.designation.trim()).map(l => {
    const calc = calcLine(l.prix, l.tva, l.remise, l.qte);
    return {
      bonNumber,
      date,
      commercial,
      client: clientName,
      idClient,
      matriculeFiscal,
      adresseClient,
      phoneClient,
      factureNumber: isEdit ? (editBon!.factureNumber ?? "") : "",
      ref: l.ref,
      designation: l.designation,
      qte: l.qte,
      prix: l.prix,
      tva: l.tva,
      remise: l.remise,
      prixTtc: calc.prixTtc,
      montantHt: calc.ht,
      montantTva: calc.tva,
      montantTtc: calc.ttc,
      serialNumber: l.serialNumber,
    };
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      const lines = buildLines();
      if (lines.length === 0) throw new Error("Ajoutez au moins une ligne avec une désignation.");
      if (!clientName.trim()) throw new Error("Saisissez le nom du client.");
      if (isEdit) {
        await apiRequest("PUT", `/api/bons-livraison/${encodeURIComponent(bonNumber)}`, { lines });
      } else {
        await apiRequest("POST", "/api/bons-livraison", { lines });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bons-livraison"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bons-livraison/next-number"] });
      toast({ title: isEdit ? "BL modifié" : "BL créé", description: `BL ${bonNumber} enregistré.` });
      onSaved();
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const totals = draftLines.reduce((acc, l) => {
    const c = calcLine(l.prix, l.tva, l.remise, l.qte);
    return { ht: acc.ht + c.ht, tva: acc.tva + c.tva, ttc: acc.ttc + c.ttc };
  }, { ht: 0, tva: 0, ttc: 0 });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Modifier BL ${bonNumber}` : "Nouveau Bon de Livraison"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-bold uppercase text-gray-500">En-tête</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div><label className="text-xs font-semibold text-gray-600 mb-1 block">N° BL</label><Input value={bonNumber} readOnly className="bg-gray-50 font-mono font-bold" /></div>
                <div><label className="text-xs font-semibold text-gray-600 mb-1 block">Date</label><Input value={date} onChange={e => setDate(e.target.value)} data-testid="input-bl-date" /></div>
                <div><label className="text-xs font-semibold text-gray-600 mb-1 block">Commercial</label><Input value={commercial} onChange={e => setCommercial(e.target.value)} data-testid="input-bl-commercial" /></div>
              </div>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative" ref={dropdownRef}>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Client</label>
                  {clientName ? (
                    <div className="flex items-center gap-2 px-3 py-2 border rounded-lg bg-primary/5 border-primary/30">
                      <span className="flex-1 text-sm font-semibold">{clientName}</span>
                      <button onClick={clearClient} className="text-muted-foreground hover:text-foreground" data-testid="btn-clear-bl-client"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : (
                    <>
                      <Input
                        value={clientSearch}
                        onChange={e => { setClientSearch(e.target.value); setShowClientDropdown(true); }}
                        onFocus={() => clientSearch && setShowClientDropdown(true)}
                        placeholder="Taper pour rechercher un client..."
                        data-testid="input-bl-client"
                      />
                      {showClientDropdown && filteredClients.length > 0 && (
                        <div className="absolute top-full left-0 right-0 z-50 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto mt-1">
                          {filteredClients.map((c: Client) => (
                            <button key={c.id} onMouseDown={() => selectClient(c)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex justify-between items-center gap-2" data-testid={`btn-select-client-${c.id}`}>
                              <span className="font-semibold">{c.nomPrenom}</span>
                              <span className="text-gray-400 text-xs font-mono">{c.uniqueNumber}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {showClientDropdown && clientSearch && filteredClients.length === 0 && (
                        <div className="absolute top-full left-0 right-0 z-50 bg-white border rounded-lg shadow-lg mt-1">
                          <p className="px-3 py-2 text-sm text-gray-400">Aucun client trouvé.</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-gray-600 mb-1 block">Code client</label>
                    <Input value={idClient} onChange={e => setIdClient(e.target.value)} placeholder="411100xxx" data-testid="input-bl-idclient" />
                  </div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Matricule fiscal client</label>
                  <Input value={matriculeFiscal} onChange={e => setMatriculeFiscal(e.target.value)} placeholder="Matricule fiscal" data-testid="input-bl-mf" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Adresse client</label>
                  <Input value={adresseClient} onChange={e => setAdresseClient(e.target.value)} placeholder="Adresse" data-testid="input-bl-adresse" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Téléphone client</label>
                  <Input value={phoneClient} onChange={e => setPhoneClient(e.target.value)} placeholder="(+216) ..." data-testid="input-bl-phone" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold uppercase text-gray-500">Lignes</CardTitle>
              <Button size="sm" variant="outline" onClick={addLine} className="gap-1" data-testid="btn-add-bl-line"><Plus className="w-3.5 h-3.5" />Ajouter</Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr>
                      {["Réf.", "Désignation", "Qté", "Prix HT", "TVA", "Remise%", "N° Série", "TTC", ""].map(h => (
                        <th key={h} className="px-2 py-1.5 text-left text-xs font-bold text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {draftLines.map(l => {
                      const calc = calcLine(l.prix, l.tva, l.remise, l.qte);
                      return (
                        <tr key={l.id} className="border-b last:border-0" data-testid={`row-draft-bl-line-${l.id}`}>
                          <td className="px-1 py-1"><Input value={l.ref} onChange={e => updateLine(l.id, "ref", e.target.value)} className="h-7 w-20 text-xs" placeholder="REF" /></td>
                          <td className="px-1 py-1"><Input value={l.designation} onChange={e => updateLine(l.id, "designation", e.target.value)} className="h-7 w-44 text-xs" placeholder="Désignation" /></td>
                          <td className="px-1 py-1"><Input type="number" value={l.qte} onChange={e => updateLine(l.id, "qte", Number(e.target.value))} className="h-7 w-14 text-xs text-center" /></td>
                          <td className="px-1 py-1"><Input type="number" step="0.001" value={l.prix} onChange={e => updateLine(l.id, "prix", Number(e.target.value))} className="h-7 w-24 text-xs" /></td>
                          <td className="px-1 py-1">
                            <Select value={l.tva} onValueChange={v => updateLine(l.id, "tva", v)}>
                              <SelectTrigger className="h-7 w-18 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="19%">19%</SelectItem>
                                <SelectItem value="7%">7%</SelectItem>
                                <SelectItem value="0%">0%</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-1 py-1"><Input type="number" value={l.remise} onChange={e => updateLine(l.id, "remise", Number(e.target.value))} className="h-7 w-14 text-xs text-center" /></td>
                          <td className="px-1 py-1"><Input value={l.serialNumber} onChange={e => updateLine(l.id, "serialNumber", e.target.value)} className="h-7 w-32 text-xs font-mono" placeholder="S/N (optionnel)" /></td>
                          <td className="px-1 py-1 font-mono text-xs font-bold text-right whitespace-nowrap">{formatNum3(calc.ttc)}</td>
                          <td className="px-1 py-1">
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeLine(l.id)} disabled={draftLines.length === 1}><Trash2 className="w-3 h-3" /></Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end mt-3">
                <div className="text-xs bg-gray-50 border rounded p-3 flex gap-6">
                  <div><span className="text-gray-400 uppercase font-bold">HT</span><p className="font-mono font-bold">{formatNum3(totals.ht)}</p></div>
                  <div><span className="text-gray-400 uppercase font-bold">TVA</span><p className="font-mono font-bold">{formatNum3(totals.tva)}</p></div>
                  <div><span className="text-gray-400 uppercase font-bold">TTC</span><p className="font-mono font-bold text-primary">{formatNum3(totals.ttc)}</p></div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending} data-testid="btn-save-bl">
            {saveMut.isPending ? "Enregistrement..." : isEdit ? "Enregistrer les modifications" : "Créer le BL"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function BonsLivraisonPage() {
  const [search, setSearch] = useState("");
  const [selectedBon, setSelectedBon] = useState<BonGroup | null>(null);
  const [editBon, setEditBon] = useState<BonGroup | null>(null);
  const [deleteBon, setDeleteBon] = useState<BonGroup | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const { data: lines = [], isLoading } = useQuery<DeliveryNoteLine[]>({
    queryKey: ["/api/bons-livraison"],
  });

  const groups = useMemo(() => groupByBon(lines), [lines]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.bonNumber.toLowerCase().includes(q) ||
        g.client.toLowerCase().includes(q) ||
        g.factureNumber.toLowerCase().includes(q) ||
        g.date.toLowerCase().includes(q)
    );
  }, [groups, search]);

  const filteredTotal = filtered.reduce((s, g) => s + g.totalTtc, 0);
  const allTotal = groups.reduce((s, g) => s + g.totalTtc, 0);
  const nonFactureCount = groups.filter(g => !g.factureNumber).length;

  return (
    <Dashboard contentOnly>
      <div className="flex flex-col gap-4 h-full">

        {/* Page header */}
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 shrink-0">
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-black tracking-tight leading-none">Bons de Livraison</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {groups.length} BL{groups.length !== 1 ? "s" : ""} &nbsp;·&nbsp; Total : <span className="font-semibold text-foreground">{formatNum3(allTotal)} TND</span>
              {nonFactureCount > 0 && (
                <span className="ml-2 text-amber-600 font-semibold">{nonFactureCount} non facturé{nonFactureCount !== 1 ? "s" : ""}</span>
              )}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                data-testid="input-search-bl"
                className="pl-9 h-9 text-sm"
                placeholder="N° BL, client, facture, date..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button onClick={() => setShowCreate(true)} className="h-9 gap-1.5 shrink-0 bg-blue-600 hover:bg-blue-700" data-testid="btn-new-bl">
              <Plus className="w-4 h-4" />Nouveau BL
            </Button>
          </div>
        </div>

        {/* Table card */}
        <div className="rounded-xl border bg-card shadow-sm overflow-hidden flex-1 flex flex-col min-h-0">
          {isLoading ? (
            <div className="flex items-center justify-center flex-1 text-muted-foreground gap-2">
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Chargement...
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 gap-3 text-muted-foreground py-16">
              <div className="w-14 h-14 rounded-2xl bg-muted/50 flex items-center justify-center">
                <FileText className="w-7 h-7 opacity-40" />
              </div>
              <div className="text-center">
                <p className="font-semibold text-sm">Aucun bon de livraison trouvé</p>
                {search && <p className="text-xs mt-1">Essayez d'autres termes de recherche</p>}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto overflow-y-auto flex-1">
                <table className="w-full text-sm min-w-[860px]">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-muted/60 backdrop-blur border-b border-border">
                      <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">N° BL</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">Date</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider">Client</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">N° Facture</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">Commercial</th>
                      <th className="text-center px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">Lignes</th>
                      <th className="text-right px-4 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">Total TTC</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filtered.map((bon) => (
                      <tr
                        key={bon.bonNumber}
                        data-testid={`row-bl-${bon.bonNumber}`}
                        className="hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors group"
                      >
                        <td className="px-4 py-3 cursor-pointer" onClick={() => setSelectedBon(bon)}>
                          <span className="font-mono font-bold text-blue-700 text-xs tracking-wide">{bon.bonNumber}</span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap cursor-pointer" onClick={() => setSelectedBon(bon)}>{bon.date}</td>
                        <td className="px-4 py-3 cursor-pointer max-w-[200px]" onClick={() => setSelectedBon(bon)}>
                          <span className="font-medium text-sm truncate block">{bon.client}</span>
                          {bon.idClient && <span className="text-[10px] text-muted-foreground font-mono">{bon.idClient}</span>}
                        </td>
                        <td className="px-4 py-3 cursor-pointer" onClick={() => setSelectedBon(bon)}>
                          {bon.factureNumber ? (
                            <span className="font-mono text-xs text-emerald-700 font-semibold">{bon.factureNumber}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Non facturé</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap cursor-pointer" onClick={() => setSelectedBon(bon)}>{bon.commercial}</td>
                        <td className="px-4 py-3 text-center cursor-pointer" onClick={() => setSelectedBon(bon)}>
                          <Badge variant="secondary" className="text-[11px] px-2">{bon.lines.length}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right cursor-pointer" onClick={() => setSelectedBon(bon)}>
                          <span className="font-bold tabular-nums text-sm">{formatNum3(bon.totalTtc)}</span>
                          <span className="text-muted-foreground text-xs ml-1">TND</span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex gap-0.5 justify-end items-center opacity-60 group-hover:opacity-100 transition-opacity">
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted" onClick={() => setSelectedBon(bon)} title="Aperçu & Imprimer" data-testid={`btn-print-bl-${bon.bonNumber}`}>
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-blue-500 hover:text-blue-700 hover:bg-blue-50" onClick={() => setEditBon(bon)} title="Modifier" data-testid={`btn-edit-bl-${bon.bonNumber}`}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-rose-400 hover:text-rose-600 hover:bg-rose-50" onClick={() => setDeleteBon(bon)} title="Supprimer" data-testid={`btn-delete-bl-${bon.bonNumber}`}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Footer summary */}
              <div className="border-t bg-muted/30 px-4 py-2 flex items-center justify-between shrink-0">
                <span className="text-xs text-muted-foreground">
                  {search ? `${filtered.length} résultat${filtered.length !== 1 ? "s" : ""} sur ${groups.length}` : `${groups.length} BL${groups.length !== 1 ? "s" : ""}`}
                </span>
                <span className="text-xs font-bold">
                  Total affiché : <span className="text-blue-700 tabular-nums">{formatNum3(filteredTotal)} TND</span>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {selectedBon && <PrintDialog bon={selectedBon} onClose={() => setSelectedBon(null)} />}
      {(showCreate || editBon) && (
        <BLForm
          editBon={editBon}
          onClose={() => { setShowCreate(false); setEditBon(null); }}
          onSaved={() => { setShowCreate(false); setEditBon(null); }}
        />
      )}
      {deleteBon && (
        <DeleteDialog bon={deleteBon} onClose={() => setDeleteBon(null)} onDeleted={() => setDeleteBon(null)} />
      )}
    </Dashboard>
  );
}
