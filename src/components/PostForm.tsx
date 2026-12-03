import { useMemo, useState, type FormEvent } from "react";
import { HANGOUT_LENGTH_MS, dedupeKey, expiresAtFor, laLocalToUtcIso, utcToLaLocal } from "../../amplify/shared/hill";
import type { PostDraft } from "../App";
import { client, firstError, type Profile } from "../lib/client";
import { InterestPicker, PlaceSelect } from "./Pickers";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

// Round up to the next five minutes, as Los Angeles wall-clock time.
function nowLocal(): string {
  const t = Math.ceil(Date.now() / 300_000) * 300_000;
  return utcToLaLocal(new Date(t).toISOString());
}

function plusLocal(local: string, ms: number): string {
  return utcToLaLocal(new Date(Date.parse(laLocalToUtcIso(local)) + ms).toISOString());
}

export function PostForm({
  draft,
  profile,
  onClose,
  onPosted,
}: {
  draft: PostDraft;
  profile: Profile;
  onClose: () => void;
  onPosted: (eventId: string) => void;
}) {
  const toast = useToast();
  const flyer = draft.flyer;
  const uncertain = new Set((flyer?.uncertainFields ?? []).filter(Boolean));

  const [kind, setKind] = useState<"EVENT" | "HANGOUT">(draft.kind);
  const [title, setTitle] = useState(flyer?.title ?? "");
  const [placeId, setPlaceId] = useState(flyer?.placeId ?? "");
  const [placeDetail, setPlaceDetail] = useState(flyer?.placeDetail ?? "");
  const [startLocal, setStartLocal] = useState(flyer?.startsAt ? utcToLaLocal(flyer.startsAt) : nowLocal());
  const [endLocal, setEndLocal] = useState(
    flyer?.endsAt ? utcToLaLocal(flyer.endsAt) : plusLocal(flyer?.startsAt ? utcToLaLocal(flyer.startsAt) : nowLocal(), HANGOUT_LENGTH_MS),
  );
  const [description, setDescription] = useState(flyer?.description ?? "");
  const [tags, setTags] = useState<string[]>((flyer?.tags ?? []).filter((t): t is string => !!t));
  const [visibility, setVisibility] = useState<"PUBLIC" | "BUILDING">("PUBLIC");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const times = useMemo(() => {
    try {
      const startsAt = laLocalToUtcIso(startLocal);
      const endsAt = kind === "HANGOUT" ? new Date(Date.parse(startsAt) + HANGOUT_LENGTH_MS).toISOString() : laLocalToUtcIso(endLocal);
      return { startsAt, endsAt };
    } catch {
      return null;
    }
  }, [startLocal, endLocal, kind]);

  // A start more than 15 minutes ago is almost certainly a misread date.
  const startInPast = !!times && Date.parse(times.startsAt) < Date.now() - 15 * 60_000;
  const endBeforeStart = !!times && times.endsAt <= times.startsAt;
  const valid = title.trim().length > 0 && !!placeId && !!times && !startInPast && !endBeforeStart && tags.length >= 1;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || !times) return;
    setSaving(true);
    setError(null);
    const cleanTitle = title.trim().slice(0, 80);
    const { data, errors } = await client.models.Event.create({
      kind,
      status: "PUBLISHED",
      title: cleanTitle,
      description: description.trim().slice(0, 1000) || undefined,
      placeId,
      placeDetail: placeDetail.trim() || undefined,
      startsAt: times.startsAt,
      endsAt: times.endsAt,
      tags: tags.slice(0, 3),
      hostName: profile.displayName,
      hostPlaceId: profile.homePlaceId,
      visibility,
      flyerKey: flyer?.s3Key,
      dedupeKey: dedupeKey(cleanTitle, placeId, times.startsAt),
      expiresAt: expiresAtFor(kind, times.endsAt),
    });
    setSaving(false);
    if (!data) {
      setError(firstError(errors) ?? "Couldn't post that. Try again.");
      return;
    }
    toast(kind === "HANGOUT" ? "Hangout posted. It's on the map!" : "Event published!");
    onPosted(data.id);
  }

  const hl = (field: string) => (uncertain.has(field) ? "uncertain" : "");

  return (
    <Modal onClose={onClose} label="Post">
      <p className="modal-eyebrow">{flyer ? "CHECK WHAT HILL READ" : "MAKE A PLAN"}</p>
      <h2>{flyer ? "Review your flyer" : kind === "HANGOUT" ? "Post a hangout" : "Post an event"}</h2>
      {flyer && (
        <p className="modal-copy">
          Hill filled this in from your photo. {uncertain.size > 0 ? "Fields it wasn't sure about are highlighted. " : ""}Check the date and place before publishing.
        </p>
      )}

      <div className="segmented wide" role="radiogroup" aria-label="Type">
        <button type="button" role="radio" aria-checked={kind === "HANGOUT"} className={kind === "HANGOUT" ? "active" : ""} onClick={() => setKind("HANGOUT")}>
          Hangout
        </button>
        <button type="button" role="radio" aria-checked={kind === "EVENT"} className={kind === "EVENT" ? "active" : ""} onClick={() => setKind("EVENT")}>
          Event
        </button>
      </div>

      <form className="stack" onSubmit={submit}>
        <label>
          {kind === "HANGOUT" ? "What's the move?" : "Title"}
          <input className={hl("title")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder={kind === "HANGOUT" ? "Boba run at 8" : "Hill Game Night"} autoFocus={!flyer} />
        </label>
        <div className="form-row">
          <label>
            Where?
            <PlaceSelect className={hl("placeId")} value={placeId} onChange={setPlaceId} required />
          </label>
          <label>
            Room or spot <small>(optional)</small>
            <input className={hl("placeDetail")} value={placeDetail} onChange={(e) => setPlaceDetail(e.target.value)} maxLength={60} placeholder="3rd floor lounge" />
          </label>
        </div>
        <div className="form-row">
          <label>
            Starts
            <input
              type="datetime-local"
              className={startInPast || uncertain.has("startsAt") ? "uncertain" : ""}
              value={startLocal}
              onChange={(e) => {
                setStartLocal(e.target.value);
                if (e.target.value && endLocal <= e.target.value) setEndLocal(plusLocal(e.target.value, HANGOUT_LENGTH_MS));
              }}
              required
            />
            {startInPast && <small className="field-error">This start time is in the past.</small>}
          </label>
          {kind === "EVENT" ? (
            <label>
              Ends
              <input type="datetime-local" className={endBeforeStart || uncertain.has("endsAt") ? "uncertain" : ""} value={endLocal} onChange={(e) => setEndLocal(e.target.value)} required />
              {endBeforeStart && <small className="field-error">Ends before it starts.</small>}
            </label>
          ) : (
            <label>
              Ends
              <input value="2 hours later" disabled />
            </label>
          )}
        </div>
        <label>
          {kind === "HANGOUT" ? (
            <>
              Note <small>(optional)</small>
            </>
          ) : (
            "Description"
          )}
          <textarea className={hl("description")} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={kind === "HANGOUT" ? 2 : 4} placeholder={kind === "HANGOUT" ? "Meet in the lobby, everyone welcome" : "What should people know?"} />
        </label>
        <fieldset>
          <legend>Vibe</legend>
          <InterestPicker value={tags} onChange={setTags} min={1} max={3} highlight={uncertain.has("tags")} />
        </fieldset>
        <fieldset>
          <legend>Who can see this?</legend>
          <div className="segmented wide" role="radiogroup" aria-label="Visibility">
            <button
              type="button"
              role="radio"
              aria-checked={visibility === "PUBLIC"}
              className={visibility === "PUBLIC" ? "active" : ""}
              onClick={() => setVisibility("PUBLIC")}
            >
              🌐 Everyone on the Hill
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={visibility === "BUILDING"}
              className={visibility === "BUILDING" ? "active" : ""}
              onClick={() => setVisibility("BUILDING")}
            >
              🏠 My building only
            </button>
          </div>
          {visibility === "BUILDING" && (
            <p className="field-hint">Only residents of your building will see this in their feed and map.</p>
          )}
        </fieldset>
        {error && <p className="banner error">{error}</p>}
        <button className="primary-button" type="submit" disabled={!valid || saving}>
          {saving ? "Posting…" : kind === "HANGOUT" ? "Post hangout" : "Publish event"}
        </button>
      </form>
    </Modal>
  );
}
