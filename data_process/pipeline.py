"""
pipeline.py — Real-stats data pipeline.

Reads footystats-format CSVs from data_process/ToProcess/, applies the 8-step
rating system from IMPLEMENTATION.md, and writes per-squad JSON files to
src/Data/squads/<league_slug>/<club_slug>.json.

Attributes produced (12):
  passing, vision, finishing, dribbling, speed, acceleration,
  tackling, pressing, stamina, heading, strength, positioning

Run:
  python data_process/pipeline.py
"""

from __future__ import annotations

import csv
import json
import random
import re
import unicodedata
from pathlib import Path
from typing import Any

# ─── paths ────────────────────────────────────────────────────────────────────

ROOT              = Path(__file__).resolve().parent.parent
DATA_PROCESS_DIR  = Path(__file__).resolve().parent
CONSTANTS_DIR     = DATA_PROCESS_DIR / "constants"
TO_PROCESS_DIR    = DATA_PROCESS_DIR / "ToProcess"
OUTPUT_SQUADS_DIR = ROOT / "src" / "Data" / "squads"
LEAGUE_DATA_PATH  = ROOT / "src" / "Data" / "leagueData.json"

# ─── constants ────────────────────────────────────────────────────────────────

def _load(filename: str) -> Any:
    with open(CONSTANTS_DIR / filename, encoding="utf-8") as f:
        return json.load(f)

LEAGUES         : dict = _load("leagues.json")
DIVISION_BASES  : dict = _load("division_bases.json")
BUDGET_TIERS    : dict = _load("budget_tiers.json")
SQUAD_COLORS    : dict = _load("squad_colors.json")
CBF_RANK        : list = _load("cbf-rank.json")
CBF_NAME_MAP    : dict = _load("cbf_name_map.json")
POSITION_POOLS  : dict = _load("position_pools.json")
SEC_POSITIONS   : dict = _load("secondary_positions.json")
ARCHETYPES      : dict = _load("archetypes.json")
SUMMARIES       : dict = _load("summary_templates.json")
BIG_CLUBS       : set  = set(_load("big_clubs.json"))
ROLE_WEIGHTS    : dict = _load("role_weights.json")

CBF_RANK_MAP: dict[str, int] = {e["club"]: e["position"] for e in CBF_RANK}

# ─── stat columns (footystats CSV) ────────────────────────────────────────────

STAT_COLS: list[str] = [
    # ── outfield ──────────────────────────────────────────────────────────────
    "passes_completed_per_90_overall",
    "pass_completion_rate_overall",
    "key_passes_per_90_overall",
    "through_passes_per_90_overall",
    "chances_created_per_90_overall",
    "xg_per_90_overall",
    "shot_conversion_rate_overall",
    "shots_on_target_per_90_overall",
    "dribbles_per_90_overall",
    "dribbles_successful_per_90_overall",
    "dribbles_successful_percentage_overall",
    "distance_travelled_per_90_overall",
    "fouls_drawn_per_90_overall",
    "tackles_per_90_overall",
    "tackles_successful_per_90_overall",
    "pressures_per_90_overall",
    "possession_regained_per_90_overall",
    "aerial_duels_won_per_90_overall",
    "aerial_duels_won_percentage_overall",
    "duels_won_per_90_overall",
    "duels_won_percentage_overall",
    "interceptions_per_90_overall",
    "shots_per_90_overall",
    "minutes_played_overall",
    # ── goalkeeper-specific ───────────────────────────────────────────────────
    "saves_per_90_overall",
    "save_percentage_overall",
    "shots_faced_per_90_overall",
    "punches_per_90_overall",
    "xg_faced_per_90_overall",
    "conceded_per_90_overall",
]

ATTRIBUTES: list[str] = [
    "passing", "vision", "finishing", "dribbling",
    "speed", "acceleration", "tackling", "pressing",
    "stamina", "heading", "strength", "positioning",
]

# Maps footystats position string → POSITION_POOLS key
CSV_POS_TO_POOL_KEY: dict[str, str] = {
    "Goalkeeper": "GK",
    "Defender":   "DF",
    "Midfielder": "MF",
    "Forward":    "FW",
}

# Maps footystats position string → normalization role group
CSV_POS_TO_ROLE: dict[str, str] = {
    "Goalkeeper": "GK",
    "Defender":   "DEF",
    "Midfielder": "MID",
    "Forward":    "FWD",
}

# ─── helpers ──────────────────────────────────────────────────────────────────

def to_slug(name: str) -> str:
    nfkd = unicodedata.normalize("NFKD", name)
    ascii_text = nfkd.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "_", ascii_text.lower()).strip("_")


def extract_display_name(full_name: str) -> str:
    """Return the first two words of the full name as the display name."""
    parts = full_name.strip().split()
    return " ".join(parts[:2]) if len(parts) >= 2 else (parts[0] if parts else full_name)


def safe_float(val: str) -> float:
    if not val or val.strip().upper() in ("N/A", ""):
        return 0.0
    try:
        return float(val)
    except ValueError:
        return 0.0


def clamp(val: float, lo: float = 0.0, hi: float = 10.0) -> float:
    return max(lo, min(hi, val))


def _parse_age(row: dict) -> int:
    age_str = (row.get("age") or "").strip()
    try:
        return int(float(age_str))
    except (ValueError, TypeError):
        pass
    bday = (row.get("birthday_GMT") or "").strip()
    if "/" in bday:
        try:
            return 2026 - int(bday.split("/")[0])
        except ValueError:
            pass
    return 24

# ─── step 1: parse CSV ────────────────────────────────────────────────────────

def parse_csv(path: Path) -> list[dict]:
    """
    Parse a footystats-format CSV. Rows that have no name, no club, or whose
    league key is not in LEAGUES are silently skipped.
    """
    rows: list[dict] = []
    with open(path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            name = (row.get("full_name") or "").strip()
            club = (row.get("Current Club") or "").strip()
            league_key = (row.get("league") or "").strip()
            if not name or not club or league_key not in LEAGUES:
                continue
            stats = {col: safe_float(row.get(col, "")) for col in STAT_COLS}
            rows.append({
                "full_name":    name,
                "age":          _parse_age(row),
                "position_csv": (row.get("position") or "Midfielder").strip(),
                "club":         club,
                "league_key":   league_key,
                "stats":        stats,
            })
    return rows

# ─── step 2: team strength ────────────────────────────────────────────────────

def team_strength_adjustment(club: str) -> float:
    """
    CBF rank positions 1–8 → strong (+0.8)
    9–16 → average (0.0)
    17+  → weak (−0.6)
    Unknown → average (0.0)
    """
    lookup = CBF_NAME_MAP.get(club, club)
    rank_pos = CBF_RANK_MAP.get(lookup)
    if rank_pos is None:
        return 0.0
    if rank_pos <= 8:
        return 0.8
    if rank_pos <= 16:
        return 0.0
    return -0.6

# ─── step 3: squad status ─────────────────────────────────────────────────────

def squad_status_adjustment(minutes: float) -> float:
    """
    ≥ 2000 min → Key Starter  (+0.9)
    ≥ 1200 min → Starter      (+0.4)
    ≥  500 min → Rotation     ( 0.0)
    >    0 min → Backup       (−0.4)
    """
    if minutes >= 2000:
        return 0.9
    if minutes >= 1200:
        return 0.4
    if minutes >= 500:
        return 0.0
    return -0.4

# ─── step 4: general level ────────────────────────────────────────────────────

def general_level(league_key: str, club: str, minutes: float) -> float:
    div_tier = LEAGUES[league_key]["divisionTier"]
    base     = DIVISION_BASES[div_tier]
    return base + team_strength_adjustment(club) + squad_status_adjustment(minutes)

# ─── step 5: normalization groups ─────────────────────────────────────────────

def build_norm_bounds(players: list[dict]) -> dict[tuple, dict[str, tuple[float, float]]]:
    """
    Returns {(league_key, role_group): {stat_col: (min, max)}}.
    Normalization is done within each (league, role) group.
    """
    accum: dict[tuple, dict[str, list[float]]] = {}
    for p in players:
        role = CSV_POS_TO_ROLE.get(p["position_csv"], "MID")
        key = (p["league_key"], role)
        if key not in accum:
            accum[key] = {col: [] for col in STAT_COLS}
        for col in STAT_COLS:
            accum[key][col].append(p["stats"][col])

    bounds: dict[tuple, dict[str, tuple[float, float]]] = {}
    for key, col_vals in accum.items():
        bounds[key] = {
            col: (min(vals), max(vals))
            for col, vals in col_vals.items()
        }
    return bounds


def normalize_stat(val: float, mn: float, mx: float) -> float:
    if mx <= mn:
        return 0.0
    return clamp((val - mn) / (mx - mn), 0.0, 1.0)

# ─── step 6: compute 12 attribute scores (0–1) ────────────────────────────────

def compute_attributes(n: dict[str, float]) -> dict[str, float]:
    """
    n = dict of normalized stat values (0–1).
    Returns 12 attribute composite scores (0–1).
    """
    return {
        "passing": (
            n["passes_completed_per_90_overall"]       * 0.4 +
            n["pass_completion_rate_overall"]          * 0.3 +
            n["key_passes_per_90_overall"]             * 0.3
        ),
        "vision": (
            n["key_passes_per_90_overall"]             * 0.4 +
            n["through_passes_per_90_overall"]         * 0.3 +
            n["chances_created_per_90_overall"]        * 0.3
        ),
        "finishing": (
            n["xg_per_90_overall"]                     * 0.4 +
            n["shot_conversion_rate_overall"]          * 0.4 +
            n["shots_on_target_per_90_overall"]        * 0.2
        ),
        "dribbling": (
            n["dribbles_per_90_overall"]               * 0.3 +
            n["dribbles_successful_per_90_overall"]    * 0.4 +
            n["dribbles_successful_percentage_overall"] * 0.3
        ),
        "speed": (
            n["distance_travelled_per_90_overall"]     * 0.6 +
            n["dribbles_per_90_overall"]               * 0.4
        ),
        "acceleration": (
            n["dribbles_successful_percentage_overall"] * 0.6 +
            n["fouls_drawn_per_90_overall"]            * 0.4
        ),
        "tackling": (
            n["tackles_per_90_overall"]                * 0.5 +
            n["tackles_successful_per_90_overall"]     * 0.5
        ),
        "pressing": (
            n["pressures_per_90_overall"]              * 0.6 +
            n["possession_regained_per_90_overall"]    * 0.4
        ),
        "stamina": (
            n["distance_travelled_per_90_overall"]     * 0.7 +
            n["minutes_played_overall"]                * 0.3
        ),
        "heading": (
            n["aerial_duels_won_per_90_overall"]       * 0.6 +
            n["aerial_duels_won_percentage_overall"]   * 0.4
        ),
        "strength": (
            n["duels_won_per_90_overall"]              * 0.5 +
            n["duels_won_percentage_overall"]          * 0.5
        ),
        "positioning": (
            n["interceptions_per_90_overall"]          * 0.4 +
            n["shots_per_90_overall"]                  * 0.3 +
            n["chances_created_per_90_overall"]        * 0.3
        ),
    }

# ─── step 6b: GK-specific attribute computation ──────────────────────────────

def compute_gk_attributes(n: dict[str, float]) -> dict[str, float]:
    """
    Returns 14 attributes for a GK player.

    The 12 base attributes are computed as for outfield players, but
    `positioning` is overridden with a GK-specific formula.
    Two new GK-only attributes are added: `reflex` and `jump`.

    All inputs are pre-normalized within (league, "GK") group.
    """
    # Start from the outfield base (shares passing, vision, speed, etc.)
    attrs = compute_attributes(n)

    # ── reflex ────────────────────────────────────────────────────────────────
    # saves_per_90 · 0.4 + save_percentage · 0.4 + shots_faced_per_90 · 0.2
    attrs["reflex"] = (
        n["saves_per_90_overall"]      * 0.4 +
        n["save_percentage_overall"]   * 0.4 +
        n["shots_faced_per_90_overall"] * 0.2
    )

    # ── jump (dive) ───────────────────────────────────────────────────────────
    # aerial_won · 0.5 + aerial_rate · 0.3 + punches · 0.2
    # If punches unavailable (all zeros in group → norm = 0), redistribute 0.2
    # proportionally: aerial_won becomes 0.625, aerial_rate becomes 0.375
    punches_n = n["punches_per_90_overall"]
    if punches_n > 0:
        attrs["jump"] = (
            n["aerial_duels_won_per_90_overall"]      * 0.5 +
            n["aerial_duels_won_percentage_overall"]  * 0.3 +
            punches_n                                  * 0.2
        )
    else:
        attrs["jump"] = (
            n["aerial_duels_won_per_90_overall"]      * 0.625 +
            n["aerial_duels_won_percentage_overall"]  * 0.375
        )

    # ── positioning (GK override) ─────────────────────────────────────────────
    # (1 - conceded_norm) · 0.4 + save_pct_norm · 0.3 + (1 - xg_faced_norm) · 0.3
    # xg_faced_per_90_overall is frequently N/A in real data (maps to 0.0 after
    # safe_float). When the whole GK group has the same value the norm stays 0,
    # so the xg_faced term contributes 0. Redistribute its 0.3 weight
    # proportionally to the other two terms (4:3 → 4/7 : 3/7).
    xg_faced_n = n["xg_faced_per_90_overall"]
    if xg_faced_n > 0:
        attrs["positioning"] = (
            (1.0 - n["conceded_per_90_overall"]) * 0.4 +
            n["save_percentage_overall"]          * 0.3 +
            (1.0 - xg_faced_n)                   * 0.3
        )
    else:
        attrs["positioning"] = (
            (1.0 - n["conceded_per_90_overall"]) * (4 / 7) +
            n["save_percentage_overall"]          * (3 / 7)
        )

    return attrs


# ─── step 7: scale by general level + role weights + clamp to 0–10 ───────────

def scale_and_clamp(
    attr_scores: dict[str, float],
    gen_lvl:     float,
    primary_pos: str,
) -> dict[str, int]:
    weights = ROLE_WEIGHTS.get(primary_pos, ROLE_WEIGHTS["CM"])
    return {
        attr: round(clamp(gen_lvl * (0.7 + score * 0.6) * weights[attr]))
        for attr, score in attr_scores.items()
    }

# ─── position / profile helpers ───────────────────────────────────────────────

def pick_primary_position(position_csv: str) -> str:
    pool_key = CSV_POS_TO_POOL_KEY.get(position_csv, "MF")
    pool = POSITION_POOLS.get(pool_key, POSITION_POOLS["MF"])
    return random.choice(pool)


def pick_positions(primary: str) -> list[str]:
    extras = SEC_POSITIONS.get(primary, [])
    if not extras:
        return [primary]
    return [primary, random.choice(extras)]


def _summary_key(pos: str) -> str:
    if pos == "GK":                        return "GK"
    if pos in ("CB",):                     return "CB"
    if pos in ("RB", "LB", "RWB", "LWB"): return "FB"
    if pos in ("CDM", "CM"):              return "MF"
    if pos in ("AM",):                    return "AM"
    if pos in ("LM", "RM", "LW", "RW"):  return "WG"
    return "FW"


def generate_profile(primary_pos: str) -> dict:
    archetype = random.choice(ARCHETYPES.get(primary_pos, ARCHETYPES["CM"]))
    summary   = random.choice(SUMMARIES[_summary_key(primary_pos)])
    return {"summary": summary, "archetype": archetype}


def squad_budget(club: str, league_key: str) -> int:
    lo, hi = BUDGET_TIERS.get(league_key, (10, 60))
    if club in BIG_CLUBS:
        budget = random.randint(int(hi * 0.6), hi)
    else:
        budget = random.randint(lo, int(hi * 0.6))
    return budget * 1_000_000

# ─── main ─────────────────────────────────────────────────────────────────────

def main() -> None:
    random.seed(42)

    # ── load all players from every CSV ───────────────────────────────────────
    all_players: list[dict] = []
    for csv_file in sorted(TO_PROCESS_DIR.glob("*.csv")):
        rows = parse_csv(csv_file)
        if rows:
            print(f"  Loaded {len(rows):>4} players from {csv_file.name}")
            all_players.extend(rows)

    if not all_players:
        print("No players found. Check CSV files in data_process/ToProcess/")
        return

    # ── step 5: build normalization bounds (once, across whole dataset) ───────
    norm_bounds = build_norm_bounds(all_players)

    # ── group by (league, club) ───────────────────────────────────────────────
    squads_raw: dict[tuple, list[dict]] = {}
    for p in all_players:
        squads_raw.setdefault((p["league_key"], p["club"]), []).append(p)

    player_counter  = 0
    league_squads: dict[str, list[dict]] = {}

    for (league_key, club), players in sorted(squads_raw.items()):
        league_cfg = LEAGUES[league_key]
        league_slug = league_cfg["slug"]
        club_slug   = to_slug(club)
        squad_id    = club_slug  # league-agnostic — club can be promoted/relegated

        # de-duplicate: keep the row with the most minutes played
        seen: dict[str, dict] = {}
        for p in players:
            mins = p["stats"]["minutes_played_overall"]
            if p["full_name"] not in seen or seen[p["full_name"]]["stats"]["minutes_played_overall"] < mins:
                seen[p["full_name"]] = p

        processed: list[dict] = []
        for p in seen.values():
            player_counter += 1
            mins    = p["stats"]["minutes_played_overall"]
            gen_lvl = general_level(league_key, club, mins)

            # normalise stats within league+role group
            role      = CSV_POS_TO_ROLE.get(p["position_csv"], "MID")
            bounds    = norm_bounds.get((league_key, role), {})
            norm = {
                col: normalize_stat(
                    p["stats"][col],
                    *bounds.get(col, (0.0, 1.0)),
                )
                for col in STAT_COLS
            }

            # pick positions
            primary   = pick_primary_position(p["position_csv"])
            positions = pick_positions(primary)

            # compute, scale, clamp
            if p["position_csv"] == "Goalkeeper":
                attr_scores = compute_gk_attributes(norm)
            else:
                attr_scores = compute_attributes(norm)
            final_stats = scale_and_clamp(attr_scores, gen_lvl, primary)

            # non-GK players get GK attrs set to 1 so the key always exists
            if p["position_csv"] != "Goalkeeper":
                final_stats["reflex"] = 1
                final_stats["jump"]   = 1

            processed.append({
                "id":            f"player_{player_counter:04d}",
                "name":          extract_display_name(p["full_name"]),
                "fullName":      p["full_name"],
                "age":           p["age"],
                "squadId":       squad_id,
                "preferredFoot": random.choices(["right", "left"], weights=[80, 20])[0],
                "positions":     positions,
                "stats":         final_stats,
                "profile":       generate_profile(primary),
            })

        colors = SQUAD_COLORS.get(club, ["#888888", "#FFFFFF"])
        squad_obj = {
            "id":      squad_id,
            "name":    club,
            "colors":  colors,
            "logo":    None,
            "money":   squad_budget(club, league_key),
            "players": processed,
        }

        out_dir = OUTPUT_SQUADS_DIR / league_slug
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / f"{club_slug}.json"
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(squad_obj, f, indent=2, ensure_ascii=False)

        league_squads.setdefault(league_key, []).append(squad_obj)
        print(f"  ✓ {league_slug}/{club_slug}.json  ({len(processed)} players)")

    # ── update leagueData.json (append new leagues, don't overwrite existing) ──
    existing: list[dict] = []
    if LEAGUE_DATA_PATH.exists():
        with open(LEAGUE_DATA_PATH, encoding="utf-8") as f:
            existing = json.load(f)

    existing_slugs = {entry["slug"] for entry in existing}
    for league_key, clubs in league_squads.items():
        cfg = LEAGUES[league_key]
        slug = cfg["slug"]
        standings = [
            {
                "squadId": c["id"],
                "name":    c["name"],
                "colors":  c["colors"],
                "logo":    c.get("logo"),
            }
            for c in clubs
        ]
        if slug in existing_slugs:
            # update standings in-place
            for entry in existing:
                if entry["slug"] == slug:
                    entry["standings"] = standings
                    break
        else:
            existing.append({
                "slug":      slug,
                "name":      cfg["name"],
                "country":   cfg["country"],
                "season":    "2025-26",
                "standings": standings,
            })

    with open(LEAGUE_DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(existing, f, indent=2, ensure_ascii=False)

    print(f"\n  ✓ leagueData.json updated ({len(existing)} leagues)")
    print(f"\nDone — {player_counter} players total.")


if __name__ == "__main__":
    main()
