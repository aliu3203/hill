import { useEffect, useMemo, useState } from "react";
import { client, type HillEvent, type Rsvp } from "./client";

// Published events, kept live by AppSync subscriptions: a post made on one
// phone appears on every open map and feed within a couple of seconds.
export function useLiveEvents() {
  const [events, setEvents] = useState<HillEvent[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // No server-side status filter: a post a moderator hides (PUBLISHED -> REMOVED)
    // would then never reach this subscription and would linger on screen.
    const sub = client.models.Event.observeQuery().subscribe({
      next: ({ items, isSynced }) => {
        setEvents(items.filter((e) => e.status === "PUBLISHED"));
        if (isSynced) setReady(true);
      },
      error: (err: unknown) => {
        console.error(err);
        setError("Couldn't load events. Check your connection and refresh.");
        setReady(true);
      },
    });
    return () => sub.unsubscribe();
  }, []);

  return { events, ready, error };
}

// All RSVPs, for "I'm in" counts and the host's attendee list.
export function useLiveRsvps() {
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);

  useEffect(() => {
    const sub = client.models.Rsvp.observeQuery().subscribe({
      next: ({ items }) => setRsvps([...items]),
      error: (err: unknown) => console.error(err),
    });
    return () => sub.unsubscribe();
  }, []);

  const byEvent = useMemo(() => {
    const map = new Map<string, Rsvp[]>();
    for (const r of rsvps) {
      const list = map.get(r.eventId) ?? [];
      list.push(r);
      map.set(r.eventId, list);
    }
    return map;
  }, [rsvps]);

  return { rsvps, byEvent };
}

// Re-render every minute so "happening now" stays true without a refresh.
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
