import { useState } from "react";
import { isOwner, type HillEvent, type Profile, type Rsvp } from "../lib/client";
import { initials } from "../lib/format";
import { placeById } from "../../amplify/shared/hill";
import { EventCard } from "./EventCard";
import { ProfileForm } from "./ProfileForm";
import { useToast } from "./Toast";

export function Me({
  events,
  rsvps,
  profile,
  now,
  email,
  onOpen,
  onProfile,
  signOut,
}: {
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  email: string;
  onOpen: (e: HillEvent) => void;
  onProfile: (p: Profile) => void;
  signOut: () => void;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const upcoming = events.filter((e) => Date.parse(e.endsAt) > now.getTime()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const going = upcoming.filter((e) => (rsvps.get(e.id) ?? []).some((r) => r.userId === profile.userId));
  const hosting = upcoming.filter((e) => isOwner(e.owner, profile.userId));

  const card = (e: HillEvent) => <EventCard key={e.id} event={e} rsvps={rsvps.get(e.id) ?? []} profile={profile} now={now} onOpen={onOpen} compact />;

  return (
    <div className="me">
      <section className="account-card">
        <span className="account-avatar">{initials(profile.displayName)}</span>
        <div>
          <b>{profile.displayName}</b>
          <small>{email}</small>
          <small>Lives at {placeById(profile.homePlaceId)?.name ?? profile.homePlaceId}</small>
        </div>
        <span className="verified-badge">✓ Verified UCLA</span>
      </section>

      {editing ? (
        <section className="panel">
          <h2>Edit profile</h2>
          <ProfileForm
            userId={profile.userId}
            existing={profile}
            submitLabel="Save"
            onSaved={(p) => {
              onProfile(p);
              setEditing(false);
              toast("Profile saved");
            }}
          />
        </section>
      ) : (
        <div className="row-actions">
          <button className="secondary-button" onClick={() => setEditing(true)}>
            Edit profile
          </button>
          <button className="secondary-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      )}

      <section>
        <div className="section-heading">
          <h2>You're going</h2>
          <span className="event-total">{going.length}</span>
        </div>
        {going.length ? <div className="event-grid">{going.map(card)}</div> : <p className="muted">Tap “I'm in” on anything that looks fun.</p>}
      </section>

      <section>
        <div className="section-heading">
          <h2>You're hosting</h2>
          <span className="event-total">{hosting.length}</span>
        </div>
        {hosting.length ? <div className="event-grid">{hosting.map(card)}</div> : <p className="muted">Nothing yet. Post a hangout and see who shows up.</p>}
      </section>
    </div>
  );
}
