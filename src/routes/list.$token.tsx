import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/list/$token")({
  head: () => ({
    meta: [{ title: "רשימת מוצרים | ח. סבן חומרי בניין" }],
  }),
});
