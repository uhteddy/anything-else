"use client";

import { createClient as createRawSupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { createClient as createBrowserSupabase } from "@/lib/supabase";
import type {
  GameGroupRow,
  GamePlayerRow,
  GameRow,
  GameSnapshot,
  GroupAnswerRow,
} from "./types";

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  return idx === -1 ? [...list, item] : list.map((x, i) => (i === idx ? item : x));
}

type SessionState = {
  key: string | null;
  snapshot: GameSnapshot | null;
  serverOffsetMs: number;
  error: string | null;
};

export function useGameSession(gameId: string, studentToken?: string | null) {
  const activeKey = studentToken === null ? null : `${gameId}:${studentToken ?? "host"}`;
  const [state, setState] = useState<SessionState>({
    key: null,
    snapshot: null,
    serverOffsetMs: 0,
    error: null,
  });

  const fetchSnapshot = useCallback(async () => {
    if (activeKey === null) return;
    try {
      const headers: HeadersInit = studentToken ? { Authorization: `Bearer ${studentToken}` } : {};
      const res = await fetch(`/api/games/${gameId}`, { headers, cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        const isTerminal = res.status === 401 || res.status === 403 || res.status === 404;
        setState((prev) => ({
          key: activeKey,
          snapshot: !isTerminal && prev.key === activeKey ? prev.snapshot : null,
          serverOffsetMs: !isTerminal && prev.key === activeKey ? prev.serverOffsetMs : 0,
          error: data.error ?? "Failed to load game.",
        }));
        return;
      }
      const snap = data as GameSnapshot;
      setState({
        key: activeKey,
        snapshot: snap,
        serverOffsetMs: snap.serverNow - Date.now(),
        error: null,
      });
    } catch {
      setState((prev) => ({
        key: activeKey,
        snapshot: prev.key === activeKey ? prev.snapshot : null,
        serverOffsetMs: prev.key === activeKey ? prev.serverOffsetMs : 0,
        error: "Network error while loading game.",
      }));
    }
  }, [activeKey, gameId, studentToken]);

  useEffect(() => {
    if (activeKey === null) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const headers: HeadersInit = studentToken ? { Authorization: `Bearer ${studentToken}` } : {};
        const res = await fetch(`/api/games/${gameId}`, { headers, cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          const isTerminal = res.status === 401 || res.status === 403 || res.status === 404;
          setState((prev) => ({
            key: activeKey,
            snapshot: !isTerminal && prev.key === activeKey ? prev.snapshot : null,
            serverOffsetMs: !isTerminal && prev.key === activeKey ? prev.serverOffsetMs : 0,
            error: data.error ?? "Failed to load game.",
          }));
          return;
        }
        const snap = data as GameSnapshot;
        setState({
          key: activeKey,
          snapshot: snap,
          serverOffsetMs: snap.serverNow - Date.now(),
          error: null,
        });
      } catch {
        if (cancelled) return;
        setState((prev) => ({
          key: activeKey,
          snapshot: prev.key === activeKey ? prev.snapshot : null,
          serverOffsetMs: prev.key === activeKey ? prev.serverOffsetMs : 0,
          error: "Network error while loading game.",
        }));
      }
    };

    void load();

    const supabase = studentToken
      ? createRawSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
          {
            auth: { autoRefreshToken: false, persistSession: false },
            global: { headers: { Authorization: `Bearer ${studentToken}` } },
          }
        )
      : createBrowserSupabase();

    const updateSnapshot = (updater: (prev: GameSnapshot) => GameSnapshot) => {
      setState((prev) => {
        if (prev.key !== activeKey || !prev.snapshot) return prev;
        return { ...prev, snapshot: updater(prev.snapshot), error: null };
      });
    };

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let authSubscription: { unsubscribe: () => void } | null = null;

    const connectRealtime = async () => {
      let accessToken = studentToken ?? null;
      if (!accessToken) {
        const { data } = await supabase.auth.getSession();
        accessToken = data.session?.access_token ?? null;
        if (!cancelled) {
          const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session?.access_token) {
              void supabase.realtime.setAuth(session.access_token);
            }
          });
          authSubscription = listener.subscription;
        }
      }
      if (cancelled) return;

      if (accessToken) {
        await supabase.realtime.setAuth(accessToken);
      }
      if (cancelled) return;

      channel = supabase
        .channel(`game:${gameId}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "games", filter: `id=eq.${gameId}` },
          (payload) => {
            if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
              updateSnapshot((prev) => ({ ...prev, game: payload.new as GameRow }));
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_groups", filter: `game_id=eq.${gameId}` },
          (payload) => {
            updateSnapshot((prev) => {
              if (payload.eventType === "DELETE") {
                const oldId = (payload.old as { id?: string }).id;
                return { ...prev, groups: prev.groups.filter((g) => g.id !== oldId) };
              }
              return { ...prev, groups: upsertById(prev.groups, payload.new as GameGroupRow) };
            });
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_players", filter: `game_id=eq.${gameId}` },
          (payload) => {
            updateSnapshot((prev) => {
              if (payload.eventType === "DELETE") {
                const oldId = (payload.old as { id?: string }).id;
                return { ...prev, players: prev.players.filter((p) => p.id !== oldId) };
              }
              return { ...prev, players: upsertById(prev.players, payload.new as GamePlayerRow) };
            });
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "group_answers", filter: `game_id=eq.${gameId}` },
          (payload) => {
            updateSnapshot((prev) => {
              if (payload.eventType === "DELETE") {
                const oldId = (payload.old as { id?: string }).id;
                return { ...prev, answers: prev.answers.filter((a) => a.id !== oldId) };
              }
              return { ...prev, answers: upsertById(prev.answers, payload.new as GroupAnswerRow) };
            });
          }
        )
        .on(
          "system",
          {},
          (payload: { extension?: string; status?: string }) => {
            if (payload?.extension === "postgres_changes" && payload?.status === "ok" && !cancelled) {
              void load();
            }
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && !cancelled) {
            void load();
          }
        });
    };

    void connectRealtime();

    return () => {
      cancelled = true;
      authSubscription?.unsubscribe();
      if (channel) {
        void supabase.removeChannel(channel);
      }
      if (studentToken) {
        void supabase.realtime.disconnect();
      }
    };
  }, [activeKey, gameId, studentToken]);

  const isCurrent = activeKey !== null && state.key === activeKey;
  const loading = activeKey !== null && state.key !== activeKey;

  return {
    snapshot: isCurrent ? state.snapshot : null,
    serverOffsetMs: isCurrent ? state.serverOffsetMs : 0,
    error: isCurrent ? state.error : null,
    loading,
    refresh: fetchSnapshot,
  };
}

export function useSyncedCountdown(
  openedAtIso: string | null | undefined,
  timeLimitSeconds: number | null | undefined,
  serverOffsetMs: number,
  active: boolean
): number {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!active || !openedAtIso || !timeLimitSeconds) {
      return;
    }
    const immediate = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => {
      clearTimeout(immediate);
      clearInterval(id);
    };
  }, [openedAtIso, timeLimitSeconds, active]);

  if (!active || !openedAtIso || !timeLimitSeconds) {
    return timeLimitSeconds ?? 0;
  }
  if (nowMs === null) {
    return timeLimitSeconds;
  }
  const openedMs = new Date(openedAtIso).getTime();
  const serverNow = nowMs + serverOffsetMs;
  return Math.max(
    0,
    Math.min(timeLimitSeconds, Math.ceil(timeLimitSeconds - (serverNow - openedMs) / 1000))
  );
}
