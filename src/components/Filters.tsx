import { INTERESTS } from "../../amplify/shared/hill";
import { capitalise, tagStyle, type TimeFilter } from "../lib/format";

export interface FilterState {
  time: TimeFilter;
  interest: string | null; // null = everything, "foryou" = my interests
}

const TIMES: { id: TimeFilter; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "tonight", label: "Tonight" },
  { id: "week", label: "This week" },
];

export function Filters({ value, onChange }: { value: FilterState; onChange: (v: FilterState) => void }) {
  return (
    <section className="filter-row" aria-label="Filters">
      <div className="segmented" role="radiogroup" aria-label="When">
        {TIMES.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={value.time === t.id}
            className={value.time === t.id ? "active" : ""}
            onClick={() => onChange({ ...value, time: t.id })}
          >
            {t.id === "now" && <span className="live-dot" />}
            {t.label}
          </button>
        ))}
      </div>
      <div className="chips" aria-label="Interest">
        <Chip active={value.interest === null} onClick={() => onChange({ ...value, interest: null })}>
          All
        </Chip>
        <Chip active={value.interest === "foryou"} onClick={() => onChange({ ...value, interest: "foryou" })}>
          ✦ For you
        </Chip>
        {INTERESTS.map((i) => (
          <Chip key={i} active={value.interest === i} onClick={() => onChange({ ...value, interest: value.interest === i ? null : i })}>
            {tagStyle([i]).emoji} {capitalise(i)}
          </Chip>
        ))}
      </div>
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`filter ${active ? "active" : ""}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}
