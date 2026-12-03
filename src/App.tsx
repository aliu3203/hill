import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuthenticator } from "@aws-amplify/ui-react";
import { fetchUserAttributes } from "aws-amplify/auth";
import { client, type FlyerDraft, type HillEvent, type Profile } from "./lib/client";
import { useLiveEvents, useLiveRsvps, useNow } from "./lib/live";
import { fmtLongDay, initials } from "./lib/format";
import { Onboarding } from "./components/Onboarding";
import { Feed } from "./components/Feed";
import { MapView } from "./components/MapView";
import { AskHill } from "./components/AskHill";
import { Me } from "./components/Me";
import { EventDetail } from "./components/EventDetail";
import { PostForm } from "./components/PostForm";
import { ScanFlyer } from "./components/ScanFlyer";
import { ToastProvider } from "./components/Toast";
import { Filters, type FilterState } from "./components/Filters";

type Tab = "feed" | "map" | "ask" | "me";

export interface PostDraft {
  kind: "EVENT" | "HANGOUT";
  flyer?: FlyerDraft & { s3Key: string };
}

export function App() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const userId = user.userId;
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    client.models.UserProfile.get({ userId })
      .then(({ data, errors }) => {
        if (cancelled) return;
        if (errors?.length) setLoadError(errors[0].message);
        setProfile(data ?? null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setProfile(null);
      });
    fetchUserAttributes()
      .then((attrs) => !cancelled && setEmail(attrs.email ?? ""))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (profile === undefined) return <div className="splash">Hill.</div>;

  return (
    <ToastProvider>
      {profile ? (
        <Shell profile={profile} email={email} onProfile={setProfile} signOut={signOut} />
      ) : (
        <Onboarding userId={userId} email={email} error={loadError} onDone={setProfile} signOut={signOut} />
      )}
    </ToastProvider>
  );
}

function Shell({
  profile,
  email,
  onProfile,
  signOut,
}: {
  profile: Profile;
  email: string;
  onProfile: (p: Profile) => void;
  signOut: () => void;
}) {
  const [tab, setTab] = useState<Tab>("feed");
  const [filters, setFilters] = useState<FilterState>({ time: "week", interest: null });
  const [openEventId, setOpenEventId] = useState<string | null>(() => new URLSearchParams(location.search).get("event"));
  const [post, setPost] = useState<PostDraft | null>(null);
  const [scanning, setScanning] = useState(false);
  const { events, ready, error } = useLiveEvents();
  const { byEvent } = useLiveRsvps();
  const now = useNow();

  const openEvent = useMemo(() => events.find((e) => e.id === openEventId) ?? null, [events, openEventId]);

  const showEvent = useCallback((id: string | null) => {
    setOpenEventId(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set("event", id);
    else url.searchParams.delete("event");
    history.replaceState(null, "", url);
  }, []);

  const common = { events, rsvps: byEvent, profile, now, onOpen: (e: HillEvent) => showEvent(e.id) };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setTab("feed")} aria-label="Hill home">
          Hill<span className="brand-dot">.</span>
        </button>
        <nav className="tabs" aria-label="Sections">
          <TabButton tab="feed" current={tab} onSelect={setTab} icon="⌾" label="Feed" />
          <TabButton tab="map" current={tab} onSelect={setTab} icon="⌖" label="Map" />
          <TabButton tab="ask" current={tab} onSelect={setTab} icon="✦" label="Ask Hill" />
          <TabButton tab="me" current={tab} onSelect={setTab} icon={initials(profile.displayName)} label="Me" avatar />
        </nav>
        <div className="top-actions">
          <button className="scan-chip" onClick={() => setScanning(true)}>
            <span>✦</span> Snap a flyer
          </button>
          <button className="create-button" onClick={() => setPost({ kind: "HANGOUT" })}>
            <span>＋</span> Post
          </button>
        </div>
      </header>

      <main className="main-content">
        {tab === "feed" && (
          <>
            <section className="hero">
              <div>
                <p className="eyebrow">{fmtLongDay(now).toUpperCase()}</p>
                <h1>Hey {profile.displayName.split(" ")[0]}, what's the move?</h1>
                <p>Everything happening around the Hill, right now.</p>
              </div>
            </section>
            <Filters value={filters} onChange={setFilters} />
            {error && <p className="banner error">{error}</p>}
            <Feed {...common} filters={filters} ready={ready} onPost={() => setPost({ kind: "HANGOUT" })} />
          </>
        )}
        {tab === "map" && (
          <>
            <Filters value={filters} onChange={setFilters} />
            <MapView {...common} filters={filters} />
          </>
        )}
        {tab === "ask" && <AskHill {...common} />}
        {tab === "me" && <Me {...common} email={email} onProfile={onProfile} signOut={signOut} />}
      </main>

      <button className="fab" onClick={() => setPost({ kind: "HANGOUT" })} aria-label="Post a hangout">
        ＋
      </button>

      {openEvent && (
        <EventDetail event={openEvent} rsvps={byEvent.get(openEvent.id) ?? []} profile={profile} now={now} onClose={() => showEvent(null)} />
      )}
      {post && <PostForm draft={post} profile={profile} onClose={() => setPost(null)} onPosted={(id) => { setPost(null); showEvent(id); }} />}
      {scanning && (
        <ScanFlyer
          events={events}
          onClose={() => setScanning(false)}
          onDraft={(flyer) => {
            setScanning(false);
            setPost({ kind: "EVENT", flyer });
          }}
          onManual={() => {
            setScanning(false);
            setPost({ kind: "EVENT" });
          }}
          onOpenExisting={(id) => {
            setScanning(false);
            showEvent(id);
          }}
        />
      )}
    </div>
  );
}

function TabButton(props: { tab: Tab; current: Tab; onSelect: (t: Tab) => void; icon: string; label: string; avatar?: boolean }) {
  const active = props.tab === props.current;
  return (
    <button className={`tab ${active ? "active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => props.onSelect(props.tab)}>
      <span className={props.avatar ? "tab-avatar" : "tab-icon"}>{props.icon}</span>
      <b>{props.label}</b>
    </button>
  );
}
