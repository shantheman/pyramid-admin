export const AD_SPEND_SORT_KEYS = Object.freeze(["budget", "spend", "net", "impressions", "clicks", "installs", "payers"]);

export function adSpendCount(value, modeled = false) {
  const n = finiteMoney(value);
  return n === null ? "N/A" : `${modeled ? "≈" : ""}${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function adSpendRows(snapshot, showPaused = false, platform = "all", network = "all", sortKey = "spend", direction = "desc") {
  const key = AD_SPEND_SORT_KEYS.includes(sortKey) ? sortKey : "spend";
  const multiplier = direction === "asc" ? 1 : -1;
  const sortValue = (row) => finiteMoney(row[key]);
  const wantedPlatform = ["ios", "android"].includes(platform) ? platform : "all";
  const wantedNetwork = ["meta", "google"].includes(network) ? network : "all";
  return (snapshot?.rows ?? []).filter((r) => showPaused || !["paused", "ended", "retired"].includes(r.status))
    .filter((r) => wantedPlatform === "all" || r.platform === wantedPlatform)
    .filter((r) => wantedNetwork === "all" || (r.network ?? r.id?.split(":")[0]) === wantedNetwork)
    .slice().sort((a, b) => {
      const ar = sortValue(a), br = sortValue(b);
      if (ar === null && br !== null) return 1;
      if (br === null && ar !== null) return -1;
      return ((ar ?? 0) - (br ?? 0)) * multiplier || a.label.localeCompare(b.label);
    });
}

export function finiteMoney(value) {
  return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
}

export function adSpendMoney(value, modeled = false, partial = false) {
  const n = finiteMoney(value);
  return n === null ? "N/A" : `${modeled ? "≈" : ""}${n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })}${partial ? "*" : ""}`;
}

export function adSpendTotals(rows) {
  const total = (values, partial = false, modeled = false) => {
    const known = values.map(finiteMoney).filter(v => v !== null);
    return { value: known.length ? known.reduce((a, b) => a + b, 0) : null,
      partial: partial || known.length !== values.length, modeled };
  };
  const groups = new Map();
  for (const row of rows) {
    if (row.budget_excluded) continue;
    const key = row.budget_key ?? row.adset_id ?? row.id ?? row.label;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(finiteMoney(row.budget));
  }
  const budgets = [...groups.values()].map(values => {
    const positive = values.filter(v => v !== null && v > 0);
    if (positive.length) return Math.max(...positive);
    return values.every(v => v === 0) ? 0 : null;
  });
  return {
    budget: total(budgets), spend: total(rows.map(r => r.spend), rows.some(r => r.partial)),
    net: total(rows.map(r => r.net), rows.some(r => r.partial), rows.some(r => (r.modeled || r.net_estimated) && finiteMoney(r.net) !== null)),
  };
}

// Date-window aggregation uses the same config + daily delivery split as
// Genesis. Saved budgets are current; delivery is summed once per creative.
export function pyramidAdRows(source, from, through) {
  if (!source?.creative_configs) return (source?.records ?? []).filter(row => row.day >= from && row.day <= through);
  const dailyById = new Map();
  for (const row of source.creative_daily ?? []) {
    if (row.day < from || row.day > through) continue;
    if (!dailyById.has(row.id)) dailyById.set(row.id, []);
    dailyById.get(row.id).push(row);
  }
  return source.creative_configs.map(config => {
    const daily = dailyById.get(config.id) ?? [];
    const covered = through <= config.delivery_through_day;
    const sum = key => !covered || daily.some(row => row[key] == null) ? null : daily.reduce((n, row) => n + Number(row[key]), 0);
    const stale = !!config.delivery_stale;
    const spend = sum('spend_micros');
    const basis = config.network === 'google'
      ? 'Google campaign delivery; Google-reported installs.'
      : 'Meta creative delivery; Meta-reported installs.';
    return {...config, spend: spend === null ? null : spend / 1e6,
      impressions: sum('impressions'), clicks: sum('clicks'), installs: sum('installs'),
      net: null, payers: null, partial: stale,
      basis: (stale ? 'Saved delivery; refresh unavailable. ' : '') + basis};
  });
}
