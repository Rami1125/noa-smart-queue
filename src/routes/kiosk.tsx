import { createFileRoute } from "@tanstack/react-router";

export type KioskSearch = {
  device?: string;
  branch?: string;
};

export const Route = createFileRoute("/kiosk")({
  validateSearch: (search: Record<string, unknown>): KioskSearch => ({
    ...(typeof search["device"] === "string" ? { device: search["device"] } : {}),
    ...(typeof search["branch"] === "string" ? { branch: search["branch"] } : {}),
  }),
  head: () => ({
    meta: [{ title: "קיוסק לקוחות | ח. סבן חומרי בניין" }],
  }),
});
