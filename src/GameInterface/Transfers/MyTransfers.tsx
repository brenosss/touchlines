import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Clock, CheckCircle2, XCircle } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { loadSession } from "@/GameInterface/gameSession";
import type { TransferRecord } from "@/types/transferTypes";

type TransferStatus = TransferRecord["status"];
type TransferDirection = TransferRecord["direction"];

const statusConfig: Record<TransferStatus, { icon: ComponentType<SVGProps<SVGSVGElement>>; label: string; class: string }> = {
  accepted: { icon: CheckCircle2, label: "Complete", class: "text-emerald-400 bg-emerald-500/20 border-emerald-500/30" },
  rejected: { icon: XCircle,      label: "Rejected",  class: "text-red-400 bg-red-500/20 border-red-500/30" },
};

function formatFee(fee: number): string {
  const m = fee / 1_000_000;
  if (m >= 100) return `£${Math.round(m)}M`;
  if (m >= 1)   return `£${m.toFixed(1)}M`;
  return `£${(fee / 1000).toFixed(0)}K`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function MyTransfers() {
  const [records, setRecords] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = loadSession();
    if (!session) { setLoading(false); return; }
    fetch(`/api/saves/${session.saveId}/transfers`)
      .then((r) => r.json())
      .then((data: TransferRecord[]) => { setRecords(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const incoming = records.filter((r) => r.direction === "in");
  const outgoing = records.filter((r) => r.direction === "out");

  const totalSpent  = incoming.filter((r) => r.status === "accepted").reduce((s, r) => s + r.fee, 0);
  const totalEarned = outgoing.filter((r) => r.status === "accepted").reduce((s, r) => s + r.fee, 0);
  const net = totalEarned - totalSpent;

  if (loading) {
    return (
      <div className="card-arcade rounded-xl p-12 text-center">
        <p className="text-muted-foreground text-sm m-0">Loading transfers…</p>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="card-arcade rounded-xl p-12 border-glow text-center">
        <p className="text-muted-foreground text-sm m-0">
          No transfer activity yet. Scout players and make offers to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-arcade rounded-xl p-4 border-glow">
          <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1 m-0">Total Spent</p>
          <p className="text-2xl font-black font-display text-red-400 m-0">{formatFee(totalSpent)}</p>
        </div>
        <div className="card-arcade rounded-xl p-4 border-glow">
          <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1 m-0">Total Earned</p>
          <p className="text-2xl font-black font-display text-emerald-400 m-0">{formatFee(totalEarned)}</p>
        </div>
        <div className="card-arcade rounded-xl p-4 border-glow">
          <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1 m-0">Net Balance</p>
          <p className={`text-2xl font-black font-display m-0 ${net >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {net >= 0 ? "+" : ""}{formatFee(Math.abs(net))}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TransferList title="Incoming Transfers" icon={<ArrowDownLeft className="w-4 h-4 text-emerald-400" />} iconBg="bg-emerald-500/20" transfers={incoming} />
        <TransferList title="Outgoing Transfers" icon={<ArrowUpRight className="w-4 h-4 text-red-400" />}     iconBg="bg-red-500/20"     transfers={outgoing} />
      </div>
    </div>
  );
}

function TransferList({
  title, icon, iconBg, transfers,
}: {
  title: string;
  icon: React.ReactNode;
  iconBg: string;
  transfers: TransferRecord[];
}) {
  return (
    <div className="card-arcade rounded-xl border-glow overflow-hidden">
      <div className="p-4 border-b border-border flex items-center gap-3">
        <div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center`}>
          {icon}
        </div>
        <h3 className="font-bold uppercase tracking-wider text-foreground m-0">{title}</h3>
        <span className="ml-auto text-xs bg-muted px-2 py-1 rounded-full text-muted-foreground">
          {transfers.length}
        </span>
      </div>
      <div className="divide-y divide-border">
        {transfers.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground text-sm">No transfers</div>
        ) : (
          transfers.map((r) => <TransferRow key={r.id} record={r} />)
        )}
      </div>
    </div>
  );
}

function TransferRow({ record }: { record: TransferRecord }) {
  const cfg = statusConfig[record.status];
  const StatusIcon = cfg.icon;
  const fromTo = record.direction === "in"
    ? `${record.fromSquadName} → ${record.toSquadName}`
    : `${record.fromSquadName} → ${record.toSquadName}`;

  return (
    <div className="p-4 hover:bg-muted/30 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-bold text-foreground">{record.playerName}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary font-semibold">
              {record.playerPosition}
            </span>
            <span className="text-xs text-muted-foreground">{record.playerAge}y</span>
          </div>
          <p className="text-xs text-muted-foreground m-0">{fromTo}</p>
          {record.status === "rejected" && (
            <p className="text-[11px] text-red-400/70 m-0 mt-0.5 italic">{record.reason}</p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="font-black font-display text-primary m-0">{formatFee(record.fee)}</p>
          <div className="flex items-center gap-1.5 mt-1 justify-end">
            <span className={`text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1 ${cfg.class}`}>
              <StatusIcon className="w-3 h-3" />
              {cfg.label}
            </span>
            <span className="text-[10px] text-muted-foreground">{formatDate(record.date)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
