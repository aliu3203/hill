import { useState } from "react";
import { client, firstError, type Profile, type Rsvp } from "./client";

// "I'm in": one RSVP record per user per event (composite key eventId + userId).
export function useRsvpToggle(eventId: string, rsvps: Rsvp[], profile: Profile) {
  const [busy, setBusy] = useState(false);
  const going = rsvps.some((r) => r.userId === profile.userId);

  async function toggle(): Promise<string | null> {
    if (busy) return null;
    setBusy(true);
    try {
      const key = { eventId, userId: profile.userId };
      const { errors } = going
        ? await client.models.Rsvp.delete(key)
        : await client.models.Rsvp.create({ ...key, displayName: profile.displayName });
      return firstError(errors);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    } finally {
      setBusy(false);
    }
  }

  return { going, count: rsvps.length, busy, toggle };
}
