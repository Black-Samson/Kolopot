"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type CirclePayload } from "./api";

/** Loads a circle from /api/circles/[address] and refreshes it every `everyMs` (0 = never). */
export function useCircle(address: string, everyMs = 0) {
  const [data, setData] = useState<CirclePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setData(await api<CirclePayload>(`/api/circles/${encodeURIComponent(address)}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the circle.");
    }
  }, [address]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<CirclePayload>(`/api/circles/${encodeURIComponent(address)}`).then(
        (d) => alive && (setData(d), setError(null)),
        (e: unknown) => alive && setError(e instanceof Error ? e.message : "Couldn't load the circle."),
      );
    void load();
    const id = everyMs ? setInterval(() => void load(), everyMs) : undefined;
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [address, everyMs]);

  return { data, error, refresh };
}
