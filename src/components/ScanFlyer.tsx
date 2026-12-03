import { useState } from "react";
import { uploadData } from "aws-amplify/storage";
import { client, firstError, type FlyerDraft, type HillEvent } from "../lib/client";
import { placeLabel, whenLabel } from "../lib/format";
import { resizeForUpload } from "../lib/image";
import { Modal } from "./Modal";

type State =
  | { step: "pick" }
  | { step: "working"; message: string }
  | { step: "failed"; message: string }
  | { step: "duplicate"; event: HillEvent };

export function ScanFlyer({
  events,
  onClose,
  onDraft,
  onManual,
  onOpenExisting,
}: {
  events: HillEvent[];
  onClose: () => void;
  onDraft: (draft: FlyerDraft & { s3Key: string }) => void;
  onManual: () => void;
  onOpenExisting: (eventId: string) => void;
}) {
  const [state, setState] = useState<State>({ step: "pick" });

  async function scan(file: File) {
    try {
      setState({ step: "working", message: "Preparing your photo…" });
      const blob = await resizeForUpload(file);
      setState({ step: "working", message: "Uploading…" });
      const { path } = await uploadData({
        path: ({ identityId }) => `flyers/${identityId}/${crypto.randomUUID()}.jpg`,
        data: blob,
        options: { contentType: "image/jpeg" },
      }).result;
      setState({ step: "working", message: "Reading your flyer…" });
      const { data, errors } = await client.queries.extractFlyer({ s3Key: path });
      if (!data) throw new Error(firstError(errors) ?? "No response");

      if (data.duplicateOfEventId) {
        const existing = events.find((e) => e.id === data.duplicateOfEventId);
        if (existing) return setState({ step: "duplicate", event: existing });
      }
      if (data.error || !data.isFlyer) {
        return setState({ step: "failed", message: data.error ?? "Hill couldn't find an event in that photo." });
      }
      onDraft({ ...data, s3Key: path });
    } catch (err) {
      console.error(err);
      setState({ step: "failed", message: "Something went wrong reading that flyer." });
    }
  }

  return (
    <Modal onClose={onClose} label="Snap a flyer">
      <div className="scan-intro">
        <span className="scan-spark">✦</span>
        <p className="modal-eyebrow">POWERED BY AI</p>
        <h2>Turn any flyer into an event.</h2>
        <p>Take a photo of a flyer. Hill pulls out the title, time, place and vibe, and you check it before it goes up.</p>
      </div>

      {state.step === "pick" && (
        <label className="drop-zone">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void scan(file);
            }}
          />
          <span>📷</span>
          <b>Take a photo</b>
          <small>or choose one from your library</small>
        </label>
      )}

      {state.step === "working" && (
        <div className="scan-progress" role="status">
          <div className="bar">
            <i />
          </div>
          <p>{state.message}</p>
        </div>
      )}

      {state.step === "failed" && (
        <div className="scan-failed">
          <p>{state.message}</p>
          <div className="detail-actions">
            <button className="primary-button" onClick={() => setState({ step: "pick" })}>
              Try another photo
            </button>
            <button className="secondary-button" onClick={onManual}>
              Fill in the form myself
            </button>
          </div>
        </div>
      )}

      {state.step === "duplicate" && (
        <div className="scan-result">
          <span>✓</span>
          <div>
            <p>ALREADY ON HILL</p>
            <h3>{state.event.title}</h3>
            <small>
              {whenLabel(state.event, new Date())} · {placeLabel(state.event)}
            </small>
          </div>
          <button onClick={() => onOpenExisting(state.event.id)}>Open</button>
        </div>
      )}
    </Modal>
  );
}
