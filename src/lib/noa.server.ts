// Server-side Noa AI consultation powered by @google/genai (gemini-4-hydrogen).
// Grounded strictly in verified catalog & coverage data from Google Sheets (system_settings.catalog_source).
import { GoogleGenAI, Type } from "@google/genai";
import { loadVerifiedCatalog, type CatalogSettings } from "./catalog.server";
import { db } from "./core.server";

export type NoaSuggestedItem = {
  productName: string;
  sku?: string;
  quantity: number;
  unit: string;
  reason?: string;
};

export type NoaConsultResult =
  | { status: "catalog_not_configured" }
  | { status: "gemini_not_configured"; message: string }
  | {
      status: "ok";
      reply: string;
      summary: string;
      suggestedItems: NoaSuggestedItem[];
    };

export async function runNoaConsultation(params: {
  question: string;
  history: { role: "user" | "assistant"; text: string }[];
  language: "he" | "ar";
  requestId?: string;
}): Promise<NoaConsultResult> {
  const { data: setting } = await db()
    .from("system_settings")
    .select("value")
    .eq("key", "catalog_source")
    .maybeSingle();

  const catalog = await loadVerifiedCatalog(setting?.value as CatalogSettings | undefined);
  if (!catalog.connected || catalog.products.length === 0) {
    return { status: "catalog_not_configured" };
  }

  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    return {
      status: "gemini_not_configured",
      message: "מפתח GEMINI_API_KEY אינו מוגדר בסביבת השרת.",
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const langLabel = params.language === "ar" ? "Arabic" : "Hebrew";
  const catalogContext = JSON.stringify(
    catalog.products.slice(0, 250).map((p) => ({
      sku: p.sku,
      name: p.name,
      unit: p.unit,
      aliases: p.aliases,
    })),
  );
  const coverageContext = JSON.stringify(catalog.coverage.slice(0, 100));

  const systemInstruction = `You are Noa AI (נועה AI), the digital building materials consultant at H. Saban Building Materials (ח. סבן חומרי בניין 1994 בע"מ).
Respond in ${langLabel}.
STRICT RULES:
1. Rely ONLY on the verified catalog and coverage data provided below. NEVER invent product names, SKUs, prices, or coverage ratios.
2. If the customer asks for a quantity calculation and the required work type or coverage ratio is missing from verified coverage data, explicitly state that verified coverage data is missing for that calculation instead of guessing.
3. Ask short diagnostic questions if dimensions or substrate details are missing.
4. Return concise, practical guidance for building materials and preparation of a customer product list (remembering that the list is a customer request, not a binding order).
5. Always populate suggestedItems ONLY with exact product names/SKUs/units from the verified catalog.

VERIFIED_CATALOG:
${catalogContext}

VERIFIED_COVERAGE:
${coverageContext}`;

  const historyText = params.history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Customer" : "Noa"}: ${m.text}`)
    .join("\n");

  const prompt = historyText
    ? `${historyText}\nCustomer: ${params.question}`
    : `Customer: ${params.question}`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: "Direct helpful answer to the customer in their language.",
          },
          summary: {
            type: Type.STRING,
            description: "Short 1-2 sentence Hebrew summary for the counter staff.",
          },
          suggestedItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                productName: { type: Type.STRING },
                sku: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ["productName", "quantity", "unit"],
            },
          },
        },
        required: ["reply", "summary", "suggestedItems"],
      },
    },
  });

  const raw = (response.text ?? "{}").trim();
  const parsed = JSON.parse(raw) as {
    reply?: string;
    summary?: string;
    suggestedItems?: NoaSuggestedItem[];
  };

  const verifiedNames = new Set(catalog.products.map((p) => p.name));
  const safeItems = (parsed.suggestedItems ?? []).filter(
    (it) => it.productName && it.quantity > 0 && verifiedNames.has(it.productName),
  );

  const summary = parsed.summary ?? "";
  if (params.requestId && summary) {
    await db()
      .from("customer_requests")
      .update({ noa_summary: summary })
      .eq("id", params.requestId);
  }

  return {
    status: "ok",
    reply: parsed.reply ?? "",
    summary,
    suggestedItems: safeItems,
  };
}
