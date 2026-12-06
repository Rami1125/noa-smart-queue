// Google Sheets catalog connector layer. Settings (sheet URL, ranges, column mapping)
// live in system_settings.catalog_source and are swappable from /admin.
// No catalog data is ever invented: if the sheet is not configured/connected, callers get an explicit status.
export type CatalogSettings = {
  spreadsheetUrl: string; catalogRange: string; coverageRange: string;
  columns: { sku: string; name: string; unit: string; aliases: string };
};
const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_sheets/v4";

export function spreadsheetIdFromUrl(url: string): string | null {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(url);
  return m?.[1] ?? null;
}

export async function testCatalogConnection(s: CatalogSettings): Promise<{ ok: boolean; message: string; headers?: string[]; rows?: number }> {
  const id = spreadsheetIdFromUrl(s.spreadsheetUrl);
  if (!id || !s.catalogRange) return { ok: false, message: "טרם הוגדרו קישור לגיליון וטווח קטלוג." };
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const sheetsKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovableKey || !sheetsKey) return { ok: false, message: "חשבון Google Sheets עדיין לא מחובר לפרויקט." };
  const res = await fetch(`${GATEWAY_URL}/spreadsheets/${id}/values/${s.catalogRange}`, {
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": sheetsKey },
  });
  if (!res.ok) { console.error("Sheets error", res.status, await res.text()); return { ok: false, message: `הגיליון לא נגיש (שגיאה ${res.status}).` }; }
  const body = (await res.json()) as { values?: string[][] };
  const [headers, ...rows] = body.values ?? [];
  return { ok: true, message: "החיבור תקין", headers: headers ?? [], rows: rows.length };
}
