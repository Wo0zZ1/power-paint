import { useEffect, useState } from "react";

export function usePrivateResult<T>(url: string) {
  const [result, setResult] = useState<{ url: string; data?: T }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Resource request failed");
        const data: T = await response.json();
        if (!controller.signal.aborted) setResult({ url, data });
      } catch {
        if (!controller.signal.aborted) setResult({ url });
      }
    };
    void load();
    return () => controller.abort();
  }, [url]);
  return result?.url === url ? result : undefined;
}
