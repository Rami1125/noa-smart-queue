import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addListItem, getCustomerList, updateListItem } from "@/lib/public.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t, type Lang } from "@/lib/kiosk-i18n";

const UNITS = ["יח'", "שק", 'מ"ר', 'מ"א', 'ק"ג', "ליטר", "משטח", "קרטון"];

export function ListEditor({ token, lang }: { token: string; lang: Lang }) {
  const s = t[lang];
  const qc = useQueryClient();
  const get = useServerFn(getCustomerList);
  const add = useServerFn(addListItem);
  const upd = useServerFn(updateListItem);
  const key = ["list", token];
  const q = useQuery({ queryKey: key, queryFn: () => get({ data: { token } }) });
  const [f, setF] = useState({
    productName: "",
    sku: "",
    quantity: "1",
    unit: UNITS[0] ?? "יח'",
    customerNote: "",
  });
  const addM = useMutation({
    mutationFn: () =>
      add({
        data: {
          token,
          item: {
            productName: f.productName,
            quantity: Number(f.quantity),
            unit: f.unit,
            ...(f.sku ? { sku: f.sku } : {}),
            ...(f.customerNote ? { customerNote: f.customerNote } : {}),
          },
        },
      }),
    onSuccess: () => {
      setF((x) => ({ ...x, productName: "", sku: "", quantity: "1", customerNote: "" }));
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e.message),
  });
  const updM = useMutation({
    mutationFn: (v: { itemId: string; quantity: number }) => upd({ data: { token, ...v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error(e.message),
  });
  const items = q.data?.items ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        className="grid gap-3 rounded-2xl border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.productName && Number(f.quantity) > 0) addM.mutate();
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          {s.product}
          <Input
            className="h-14 text-lg"
            value={f.productName}
            maxLength={120}
            onChange={(e) => setF({ ...f, productName: e.target.value })}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {s.sku}
          <Input
            className="h-12"
            value={f.sku}
            maxLength={40}
            onChange={(e) => setF({ ...f, sku: e.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm font-medium">
            {s.qty}
            <Input
              className="h-14 text-lg"
              type="number"
              min="0.01"
              step="any"
              value={f.quantity}
              onChange={(e) => setF({ ...f, quantity: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            {s.unit}
            <select
              className="h-14 rounded-md border bg-background px-3 text-lg"
              value={f.unit}
              onChange={(e) => setF({ ...f, unit: e.target.value })}
            >
              {UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          {s.note}
          <Input
            className="h-12"
            value={f.customerNote}
            maxLength={300}
            onChange={(e) => setF({ ...f, customerNote: e.target.value })}
          />
        </label>
        <Button
          type="submit"
          size="lg"
          className="h-14 text-lg"
          disabled={!f.productName || addM.isPending}
        >
          <Plus />
          {s.add}
        </Button>
        <p className="text-xs text-muted-foreground">{s.listNote}</p>
      </form>
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="text-lg font-bold">
          {s.summary} · {items.length} {s.items}
        </h3>
        {items.length === 0 ? (
          <p className="mt-6 text-center text-muted-foreground">{s.empty}</p>
        ) : (
          <ul className="mt-3 divide-y">
            {items.map((i) => (
              <li
                key={i.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{i.product_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {i.sku ? `מק"ט ${i.sku} · ` : ""}
                    {i.customer_note ?? ""}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="הפחתה"
                    onClick={() =>
                      updM.mutate({ itemId: i.id, quantity: Math.max(0, i.quantity - 1) })
                    }
                  >
                    <Minus />
                  </Button>
                  <span className="w-16 text-center font-bold">
                    {i.quantity} <span className="text-xs font-normal">{i.unit}</span>
                  </span>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="הוספה"
                    onClick={() => updM.mutate({ itemId: i.id, quantity: i.quantity + 1 })}
                  >
                    <Plus />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="הסרה"
                    onClick={() => updM.mutate({ itemId: i.id, quantity: 0 })}
                  >
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
