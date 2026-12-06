import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { staffLogin } from "@/lib/staff.functions";
import { Button } from "@/components/ui/button";
import { Brand } from "./Brand";

export function PinLogin({ title, onToken }: { title: string; onToken: (t: string) => void }) {
  const [pin, setPin] = useState("");
  const login = useServerFn(staffLogin);
  const m = useMutation({
    mutationFn: (p: string) => login({ data: { pin: p } }),
    onSuccess: (r) => onToken(r.token),
  });
  const press = (d: string) => setPin((p) => (p.length < 8 ? p + d : p));
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-sky p-6">
      <div className="w-full max-w-sm rounded-3xl border bg-card p-8 shadow-elegant animate-fade-up">
        <Brand />
        <h1 className="mt-6 flex items-center gap-2 text-2xl font-bold">
          <Lock className="h-5 w-5 text-primary" />
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">הזינו קוד PIN אישי (6–8 ספרות)</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(pin);
          }}
        >
          <input
            aria-label="קוד PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            className="mt-5 w-full rounded-xl border bg-background px-4 py-3 text-center text-3xl tracking-[0.5em] outline-hidden focus:ring-3 focus:ring-ring"
          />
          <div className="mt-4 grid grid-cols-3 gap-2" dir="ltr">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <Button
                key={d}
                type="button"
                variant="secondary"
                className="h-14 text-xl"
                onClick={() => press(d)}
              >
                {d}
              </Button>
            ))}
            <Button type="button" variant="ghost" className="h-14" onClick={() => setPin("")}>
              נקה
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-14 text-xl"
              onClick={() => press("0")}
            >
              0
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-14"
              onClick={() => setPin((p) => p.slice(0, -1))}
            >
              ⌫
            </Button>
          </div>
          {m.error && <p className="mt-3 text-sm text-destructive">{m.error.message}</p>}
          <Button
            type="submit"
            className="mt-5 h-14 w-full text-lg"
            disabled={pin.length < 6 || m.isPending}
          >
            כניסה
          </Button>
        </form>
      </div>
    </div>
  );
}
