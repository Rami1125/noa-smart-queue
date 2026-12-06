// Google Sheets catalog connector layer. Settings (sheet URL, ranges, column mapping)
// live in system_settings.catalog_source and are swappable from /admin.
// Connects directly to the Google Sheets v4 API using GOOGLE_SHEETS_API_KEY.
// No catalog data is ever invented: if the sheet is not configured/connected, callers get an explicit status.
export type CatalogSettings = {
  spreadsheetUrl: string;
  catalogRange: string;
  coverageRange: string;
  columns: { sku: string; name: string; unit: string; aliases: string };
};

export type CatalogItem = {
  sku: string;
  name: string;
  unit: string;
  aliases: string;
  raw: Record<string, string>;
};

export type CoverageRow = Record<string, string>;

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export function spreadsheetIdFromUrl(url: string): string | null {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(url);
  return m?.[1] ?? null;
}

async function fetchSheetValues(spreadsheetId: string, range: string, apiKey: string) {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    console.error("Google Sheets API error", res.status, errText);
    return { ok: false as const, status: res.status };
  }
  const body = (await res.json()) as { values?: string[][] };
  const [headers = [], ...rows] = body.values ?? [];
  return { ok: true as const, headers, rows };
}

export async function testCatalogConnection(
  s: CatalogSettings,
): Promise<{ ok: boolean; message: string; headers?: string[]; rows?: number }> {
  const id = spreadsheetIdFromUrl(s.spreadsheetUrl);
  if (!id || !s.catalogRange) {
    return { ok: false, message: "טרם הוגדרו קישור לגיליון וטווח קטלוג." };
  }
  const sheetsKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!sheetsKey) {
    return {
      ok: false,
      message: "מפתח Google Sheets (GOOGLE_SHEETS_API_KEY) עדיין לא מוגדר בסביבה.",
    };
  }
  const result = await fetchSheetValues(id, s.catalogRange, sheetsKey);
  if (!result.ok) {
    return { ok: false, message: `הגיליון לא נגיש (שגיאה ${result.status}).` };
  }
  return {
    ok: true,
    message: "החיבור תקין",
    headers: result.headers,
    rows: result.rows.length,
  };
}

export async function loadVerifiedCatalog(s: CatalogSettings | null | undefined): Promise<{
  connected: boolean;
  reason?: string;
  products: CatalogItem[];
  coverage: CoverageRow[];
}> {
  if (!s) {
    return { connected: false, reason: "missing_settings", products: [], coverage: [] };
  }
  const id = spreadsheetIdFromUrl(s.spreadsheetUrl);
  if (!id || !s.catalogRange) {
    return { connected: false, reason: "not_configured", products: [], coverage: [] };
  }
  const sheetsKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!sheetsKey) {
    return { connected: false, reason: "missing_api_key", products: [], coverage: [] };
  }

  const catRes = await fetchSheetValues(id, s.catalogRange, sheetsKey);
  if (!catRes.ok) {
    return {
      connected: false,
      reason: `sheets_error_${catRes.status}`,
      products: [],
      coverage: [],
    };
  }

  const headers = catRes.headers.map((h) => h.trim());
  const colIdx = (colName: string, fallbackIdx: number) => {
    if (!colName.trim()) return fallbackIdx;
    const found = headers.findIndex((h) => h.toLowerCase() === colName.trim().toLowerCase());
    return found >= 0 ? found : fallbackIdx;
  };

  const skuIdx = colIdx(s.columns.sku, 0);
  const nameIdx = colIdx(s.columns.name, 1);
  const unitIdx = colIdx(s.columns.unit, 2);
  const aliasesIdx = colIdx(s.columns.aliases, 3);

  const products: CatalogItem[] = catRes.rows
    .filter((row) => (row[nameIdx] ?? "").trim().length > 0)
    .map((row) => {
      const raw: Record<string, string> = {};
      headers.forEach((h, i) => {
        if (h) raw[h] = (row[i] ?? "").trim();
      });
      return {
        sku: (row[skuIdx] ?? "").trim(),
        name: (row[nameIdx] ?? "").trim(),
        unit: (row[unitIdx] ?? "יח'").trim() || "יח'",
        aliases: (row[aliasesIdx] ?? "").trim(),
        raw,
      };
    });

  let coverage: CoverageRow[] = [];
  if (s.coverageRange.trim()) {
    const covRes = await fetchSheetValues(id, s.coverageRange, sheetsKey);
    if (covRes.ok) {
      const covHeaders = covRes.headers.map((h) => h.trim());
      coverage = covRes.rows.map((row) => {
        const obj: CoverageRow = {};
        covHeaders.forEach((h, i) => {
          if (h) obj[h] = (row[i] ?? "").trim();
        });
        return obj;
      });
    }
  }

  return { connected: true, products, coverage };
}
