import type { Profile } from "../lib/client";
import { ProfileForm } from "./ProfileForm";

export function Onboarding({
  userId,
  email,
  error,
  onDone,
  signOut,
}: {
  userId: string;
  email: string;
  error: string | null;
  onDone: (p: Profile) => void;
  signOut: () => void;
}) {
  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <div className="brand big">
          Hill<span className="brand-dot">.</span>
        </div>
        <p className="eyebrow">WELCOME{email ? ` · ${email.toUpperCase()}` : ""}</p>
        <h1>Let's set you up.</h1>
        <p className="muted">Hill shows you what's on near your building and nudges you about the things you're into.</p>
        {error && <p className="banner error">{error}</p>}
        <ProfileForm userId={userId} submitLabel="Start exploring" onSaved={onDone} />
        <button className="link-button" onClick={signOut}>
          Not you? Sign out
        </button>
      </div>
    </div>
  );
}
