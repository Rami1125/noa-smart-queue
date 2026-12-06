import { createFileRoute } from "@tanstack/react-router";

export type DisplaySearch = {
  branch: string;
};

export const Route = createFileRoute("/queue-display")({
  validateSearch: (search: Record<string, unknown>): DisplaySearch => ({
    branch: typeof search["branch"] === "string" && search["branch"] ? search["branch"] : "student",
  }),
  head: () => ({
    meta: [{ title: "מסך קריאות תור | ח. סבן חומרי בניין" }],
  }),
});
