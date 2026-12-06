import { useCallback, useEffect, useState } from "react";

const KEY = "noa_staff_token";

/** Staff session token kept in this browser; validated server-side on every call. */
export function useStaffToken() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setToken(localStorage.getItem(KEY));
    setReady(true);
  }, []);
  const save = useCallback((t: string | null) => {
    if (t) localStorage.setItem(KEY, t);
    else localStorage.removeItem(KEY);
    setToken(t);
  }, []);
  return { token, ready, save };
}
