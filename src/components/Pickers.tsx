import { INTERESTS, PLACES, type PlaceKind } from "../../amplify/shared/hill";
import { capitalise, tagStyle } from "../lib/format";

export function InterestPicker({
  value,
  onChange,
  min,
  max,
  highlight,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  min?: number;
  max?: number;
  highlight?: boolean;
}) {
  const toggle = (i: string) => {
    if (value.includes(i)) onChange(value.filter((v) => v !== i));
    else if (!max || value.length < max) onChange([...value, i]);
    else onChange([...value.slice(1), i]);
  };
  return (
    <div className={`interest-grid ${highlight ? "uncertain" : ""}`}>
      {INTERESTS.map((i) => (
        <button type="button" key={i} className={`interest ${value.includes(i) ? "on" : ""}`} aria-pressed={value.includes(i)} onClick={() => toggle(i)}>
          <span>{tagStyle([i]).emoji}</span> {capitalise(i)}
        </button>
      ))}
      {(min || max) && (
        <small className="field-hint">
          {min && max ? `Pick ${min} to ${max}.` : min ? `Pick at least ${min}.` : `Pick up to ${max}.`} {value.length} selected.
        </small>
      )}
    </div>
  );
}

const GROUPS: { kind: PlaceKind; label: string }[] = [
  { kind: "RESIDENCE", label: "Residence halls" },
  { kind: "COMMONS", label: "Commons" },
  { kind: "DINING", label: "Dining" },
  { kind: "REC", label: "Recreation" },
  { kind: "OUTDOOR", label: "Outdoors" },
];

export function PlaceSelect({
  value,
  onChange,
  kinds,
  required,
  className,
  name,
}: {
  value: string;
  onChange: (v: string) => void;
  kinds?: PlaceKind[];
  required?: boolean;
  className?: string;
  name?: string;
}) {
  return (
    <select name={name} className={className} value={value} required={required} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>
        Choose a place
      </option>
      {GROUPS.filter((g) => !kinds || kinds.includes(g.kind)).map((g) => {
        const places = PLACES.filter((p) => p.kind === g.kind);
        if (!places.length) return null;
        return (
          <optgroup key={g.kind} label={g.label}>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}
