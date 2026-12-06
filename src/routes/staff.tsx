import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/staff")({
  head: () => ({
    meta: [{ title: "עמדת נציג דלפק | ח. סבן חומרי בניין" }],
  }),
});
