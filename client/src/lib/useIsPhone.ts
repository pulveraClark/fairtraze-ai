import { useEffect, useState } from "react";

const QUERY = "(max-width: 639px)";

function read(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches;
  } catch {
    return false;
  }
}

/** True below the `sm` breakpoint (640px); false where matchMedia is missing (tests, old browsers); updates live. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(QUERY);
    const onChange = () => setPhone(mql.matches);
    onChange();
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);
  return phone;
}
