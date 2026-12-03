import { useEffect, useRef, useState, type FormEvent } from "react";
import { ASK_HILL_DAILY_LIMIT } from "../../amplify/shared/hill";
import { client, type HillEvent, type Profile, type Rsvp } from "../lib/client";
import { EventCard } from "./EventCard";

interface Turn {
  role: "user" | "hill";
  text: string;
  eventIds?: string[];
}

const SUGGESTIONS = ["Anything chill tonight?", "Free food this week?", "Something near me right now", "Where can I meet new people?"];

export function AskHill({
  events,
  rsvps,
  profile,
  now,
  onOpen,
}: {
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  onOpen: (e: HillEvent) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  // Questions left today, as last reported by the server (null until the first answer).
  const [remaining, setRemaining] = useState<number | null>(null);
  const limitReached = remaining === 0;
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, thinking]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || thinking || limitReached) return;
    setInput("");
    setTurns((t) => [...t, { role: "user", text: q }]);
    setThinking(true);
    try {
      const { data } = await client.queries.askHill({
        question: q,
        homePlaceId: profile.homePlaceId,
        interests: (profile.interests ?? []).filter((i): i is string => !!i),
      });
      if (typeof data?.remaining === "number") setRemaining(data.remaining);
      if (data?.limitReached) setRemaining(0);
      setTurns((t) => [
        ...t,
        data
          ? { role: "hill", text: data.reply, eventIds: (data.eventIds ?? []).filter((id): id is string => !!id) }
          : { role: "hill", text: "Ask Hill is unavailable right now. Try the feed's Tonight filter instead." },
      ]);
    } catch (err) {
      console.error(err);
      setTurns((t) => [...t, { role: "hill", text: "Ask Hill is unavailable right now. Try the feed's Tonight filter instead." }]);
    } finally {
      setThinking(false);
    }
  }

  return (
    <div className="chat">
      <div className="chat-head">
        <span className="spark">✦</span>
        <div>
          <h1>Ask Hill</h1>
          <p className="muted">Ask in plain English. Hill only answers from what's actually posted.</p>
        </div>
      </div>

      <div className="chat-body">
        <div className="bot-message">
          <span>✦</span>
          <p>Hey {profile.displayName.split(" ")[0]}! What kind of plan are you looking for?</p>
        </div>
        {turns.length === 0 && (
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div key={i} className="user-message">
              <p>{turn.text}</p>
            </div>
          ) : (
            <div key={i}>
              <div className="bot-message">
                <span>✦</span>
                <p>{turn.text}</p>
              </div>
              {turn.eventIds && turn.eventIds.length > 0 && (
                <div className="chat-cards">
                  {turn.eventIds
                    .map((id) => events.find((e) => e.id === id))
                    .filter((e): e is HillEvent => !!e)
                    .map((e) => (
                      <EventCard key={e.id} event={e} rsvps={rsvps.get(e.id) ?? []} profile={profile} now={now} onOpen={onOpen} compact />
                    ))}
                </div>
              )}
            </div>
          ),
        )}
        {thinking && (
          <div className="bot-message thinking">
            <span>✦</span>
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form
        className="chat-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder={limitReached ? "Daily limit reached. Back at midnight." : "Anything chill tonight near De Neve?"}
          aria-label="Ask Hill"
          autoComplete="off"
          disabled={limitReached}
        />
        <button type="submit" disabled={!input.trim() || thinking || limitReached} aria-label="Send">
          ↑
        </button>
      </form>
      {remaining !== null && remaining <= 5 && (
        <p className="muted small chat-quota" role="status">
          {limitReached
            ? `You've used all ${ASK_HILL_DAILY_LIMIT} questions for today. Ask Hill resets at midnight.`
            : `${remaining} ${remaining === 1 ? "question" : "questions"} left today.`}
        </p>
      )}
    </div>
  );
}
