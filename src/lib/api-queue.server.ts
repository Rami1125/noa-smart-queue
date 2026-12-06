import { db } from "./core.server";
import { getDisplayState } from "./display.server";

export async function handleApiQueueRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/queue") return null;

  if (request.method === "GET") {
    const branchCode = url.searchParams.get("branch")?.trim();
    if (branchCode) {
      const state = await getDisplayState(branchCode);
      return Response.json(state, { status: state.ok ? 200 : 404 });
    }
    const { data: branches } = await db()
      .from("branches")
      .select("id,code,name,active,timezone")
      .order("code", { ascending: false });
    return Response.json({ ok: true, branches: branches ?? [] });
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
}
