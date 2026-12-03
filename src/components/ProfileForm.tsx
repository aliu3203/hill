import { useState, type FormEvent } from "react";
import { client, firstError, type Profile } from "../lib/client";
import { InterestPicker, PlaceSelect } from "./Pickers";

// Display name, home building and at least three interests (product spec #2).
export function ProfileForm({
  userId,
  existing,
  submitLabel,
  onSaved,
}: {
  userId: string;
  existing?: Profile;
  submitLabel: string;
  onSaved: (p: Profile) => void;
}) {
  const [displayName, setDisplayName] = useState(existing?.displayName ?? "");
  const [homePlaceId, setHomePlaceId] = useState(existing?.homePlaceId ?? "");
  const [interests, setInterests] = useState<string[]>((existing?.interests ?? []).filter((i): i is string => !!i));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = displayName.trim();
  const valid = name.length >= 2 && name.length <= 30 && !!homePlaceId && interests.length >= 3;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    const fields = { userId, displayName: name, homePlaceId, interests };
    const { data, errors } = existing
      ? await client.models.UserProfile.update(fields)
      : await client.models.UserProfile.create({ ...fields, status: "ACTIVE", emailAlerts: false });
    setSaving(false);
    if (!data) {
      setError(firstError(errors) ?? "Couldn't save your profile. Try again.");
      return;
    }
    onSaved(data);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        What should people call you?
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={30} minLength={2} required placeholder="Joe B." autoComplete="nickname" />
      </label>
      <label>
        Where do you live?
        <PlaceSelect value={homePlaceId} onChange={setHomePlaceId} kinds={["RESIDENCE"]} required />
      </label>
      <fieldset>
        <legend>What are you into?</legend>
        <InterestPicker value={interests} onChange={setInterests} min={3} />
      </fieldset>
      {error && <p className="banner error">{error}</p>}
      <button className="primary-button" type="submit" disabled={!valid || saving}>
        {saving ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
