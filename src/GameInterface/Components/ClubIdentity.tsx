import { Shield } from "lucide-react";

interface ClubColors {
  primaryColor: string;
  secondaryColor: string;
}

interface ClubIdentityProps extends ClubColors {
  clubName: string;
  shortName?: string;
  leagueName?: string;
  divisionName?: string;
  variant?: "sidebar" | "header" | "badge";
  showName?: boolean;
  showLeague?: boolean;
}

export function ClubIdentity({
  variant = "sidebar",
  clubName,
  shortName,
  leagueName,
  divisionName,
  primaryColor,
  secondaryColor,
  showName = true,
  showLeague = true,
}: ClubIdentityProps) {
  if (variant === "badge") {
    return (
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center relative overflow-hidden"
          style={{ background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)` }}
        >
          <Shield className="w-5 h-5 text-white drop-shadow-md" />
        </div>
        {showName && (
          <div>
            <p className="font-bold text-foreground font-display text-sm m-0">{shortName ?? clubName}</p>
            {showLeague && leagueName && (
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider m-0">{leagueName}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (variant === "header") {
    return (
      <div className="flex items-center gap-4">
        <div
          className="w-1 h-10 rounded-full"
          style={{ background: `linear-gradient(180deg, ${primaryColor} 0%, ${secondaryColor} 100%)` }}
        />
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center relative overflow-hidden border-2"
          style={{
            background: `linear-gradient(145deg, ${primaryColor}20 0%, ${primaryColor}40 100%)`,
            borderColor: primaryColor,
          }}
        >
          <Shield className="w-6 h-6" style={{ color: primaryColor }} />
        </div>
        {showName && (
          <div>
            <p className="font-black text-foreground font-display text-lg tracking-wide m-0">{clubName}</p>
            {showLeague && (
              <p className="text-xs text-muted-foreground m-0">
                {leagueName}
                {divisionName && ` - ${divisionName}`}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        className="absolute inset-0 opacity-20 rounded-xl"
        style={{ background: `linear-gradient(180deg, ${primaryColor} 0%, transparent 100%)` }}
      />

      <div className="relative p-4 flex flex-col items-center gap-3">
        <div
          className="w-16 h-16 rounded-xl flex items-center justify-center relative overflow-hidden"
          style={{
            background: `linear-gradient(145deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
            boxShadow: `0 4px 20px ${primaryColor}40`,
          }}
        >
          <Shield className="w-8 h-8 text-white drop-shadow-lg" />
          <div
            className="absolute inset-0 rounded-xl border-2"
            style={{ borderColor: `${secondaryColor}60` }}
          />
        </div>

        {showName && (
          <div className="text-center">
            <p className="font-black text-foreground font-display tracking-wide m-0">{clubName}</p>
            {showLeague && divisionName && (
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5 m-0">{divisionName}</p>
            )}
          </div>
        )}

        <div className="flex gap-1 mt-1">
          <div className="w-8 h-1 rounded-full" style={{ backgroundColor: primaryColor }} />
          <div className="w-4 h-1 rounded-full" style={{ backgroundColor: secondaryColor }} />
          <div className="w-2 h-1 rounded-full" style={{ backgroundColor: primaryColor }} />
        </div>
      </div>
    </div>
  );
}

export function ClubGradientAccent({ primaryColor, secondaryColor }: ClubColors) {
  return (
    <div
      className="h-1 w-full rounded-full"
      style={{
        background: `linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 50%, transparent 100%)`,
      }}
    />
  );
}

export function ClubBadge({
  primaryColor,
  secondaryColor,
  size = "md",
}: ClubColors & { size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "w-6 h-6", md: "w-8 h-8", lg: "w-10 h-10" };
  const iconSizes = { sm: "w-3 h-3", md: "w-4 h-4", lg: "w-5 h-5" };

  return (
    <div
      className={`${sizes[size]} rounded-lg flex items-center justify-center`}
      style={{ background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)` }}
    >
      <Shield className={`${iconSizes[size]} text-white drop-shadow`} />
    </div>
  );
}
