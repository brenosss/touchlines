import { AlertTriangle, CheckCircle } from "lucide-react";

interface DevelopmentWarningsProps {
  warnings: string[];
}

export function DevelopmentWarnings({ warnings }: DevelopmentWarningsProps) {
  if (warnings.length === 0) {
    return (
      <div className="card-arcade rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <CheckCircle className="w-5 h-5 text-green-400" />
          <h3 className="text-lg font-bold font-display uppercase tracking-wider m-0">
            Status
          </h3>
        </div>
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
          <p className="text-green-400 font-medium m-0">No concerns at this time</p>
          <p className="text-sm text-muted-foreground mt-1 m-0">Development is progressing as expected</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card-arcade rounded-xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-5 h-5 text-yellow-400" />
        <h3 className="text-lg font-bold font-display uppercase tracking-wider m-0">
          Warnings
        </h3>
      </div>
      <div className="space-y-2">
        {warnings.map((warning, idx) => (
          <div
            key={idx}
            className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 flex items-start gap-3"
          >
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <p className="text-sm text-yellow-200 font-medium m-0">{warning}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
