import { Activity, Check, ChevronDown, ChevronRight, Droplet, Dumbbell, GlassWater, GraduationCap, HeartPulse, Lock, Moon, Plus, Trophy, Unlock, Utensils, X } from "lucide-react";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useSession } from "./auth";
import { useNavigation } from "./navigation";
import { makeId, useStore } from "./store";
import {
  ChecklistItemValue,
  Dog,
  DogFormation,
  FeedbackType,
  Item,
  ItemDeletionScope,
  ItemLog,
  ItemOccurrence,
  LogFieldValue,
  Milestone,
  MilestoneStep,
  Person,
  QuickLogInput,
  QuickLogKind,
  QuickLogResult,
  StepOutcome,
} from "./types";
import { MilestonePicker } from "./milestonePicker";
import { formatInZone, isoToZonedParts, searchTimezones, zonedTimeToUtcIso, zoneLabel } from "./timezones";

import {
  ALONE_TIME_TRAINING_ID,
  buildDefaultChecklist,
  emptyLogValues,
  formatDate,
  formatMinutes,
  groupChecklistByDog,
  itemDurationMinutes,
  itemStateLabels,
  milestoneProgress,
  milestoneStatusFor,
  stepSessions,
  QUICK_LOG_SPECS,
  QuickLogField,
  QuickLogSpec,
  quickLogFieldVisible,
  quickLogKindForCategory,
  quickLogKindsForCategory,
  summarizeQuickLog,
  quickLogSpec,
  scheduledSlotCandidates,
  resolveChecklistDefs,
  isHealthItem,
  resolveDependencies,
  directDependents,
  stepGatePassed,
  stepPracticeStats,
  to12Hour,
} from "./utils";

export function TimezonePicker({ value, onChange }: { value: string; onChange: (zoneId: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const matches = searchTimezones(query);
  return (
    <div className="timezone-picker">
      <button type="button" className="text-button" onClick={() => setOpen((prev) => !prev)}>
        {zoneLabel(value)}
      </button>
      {open && (
        <div className="timezone-picker-panel">
          <input
            autoFocus
            placeholder="Search city or zone (e.g. Denver, Eastern)"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="timezone-picker-list">
            {matches.map((tz) => (
              <button
                key={tz.id}
                type="button"
                className={tz.id === value ? "active" : ""}
                onClick={() => {
                  onChange(tz.id);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {tz.label} ({tz.abbreviation}) — {tz.cities.slice(0, 2).join(", ")}
              </button>
            ))}
            {matches.length === 0 && <p className="small">No match. Only the four US zones are supported for now.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export const formationLabels: Record<DogFormation, string> = {
  together: "Together",
  "parallel-buffered": "Parallel — dog, human, human, dog",
  "separate-rooms": "Separate rooms",
  "separate-locations": "Separate locations",
  solo: "Solo (other dog managed elsewhere)",
};

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between modal-head">
          <h2>{title}</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const FEEDBACK_TYPES: { id: FeedbackType; label: string }[] = [
  { id: "quick-fix", label: "Quick fix" },
  { id: "feature", label: "Feature" },
  { id: "comment", label: "Comment" },
  { id: "question", label: "Question" },
];

export function FeedbackWizard({ page, onClose }: { page: string; onClose: () => void }) {
  const store = useStore();
  const { session } = useSession();
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("comment");
  const [locationNote, setLocationNote] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const authorEmail = session?.user?.email ?? "";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setError(false);
    const ok = await store.productFeedback.add({
      id: makeId("feedback"),
      page,
      feedbackType,
      authorEmail,
      locationNote: locationNote.trim(),
      message: message.trim(),
      createdAt: new Date().toISOString(),
    });
    setSubmitting(false);
    if (ok) {
      setSubmitted(true);
    } else {
      setError(true);
    }
  }

  if (submitted) {
    return (
      <Modal title="Feedback sent" onClose={onClose}>
        <p className="form-success">Thanks — that's been logged and synced.</p>
      </Modal>
    );
  }

  return (
    <Modal title="Send feedback" onClose={onClose}>
      <form className="entity-form" onSubmit={handleSubmit}>
        <p className="small">
          From {authorEmail || "this device"} · {page}
        </p>
        <div className="subtabs" role="group" aria-label="Feedback type">
          {FEEDBACK_TYPES.map((option) => (
            <button
              key={option.id}
              type="button"
              className={feedbackType === option.id ? "active" : ""}
              onClick={() => setFeedbackType(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <label>
          Section or specific place on the page (optional)
          <input
            value={locationNote}
            onChange={(event) => setLocationNote(event.target.value)}
            placeholder="e.g. Dashboard, task checklist"
          />
        </label>
        <label>
          What's on your mind?
          <textarea
            required
            rows={4}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Describe the issue, idea, or question…"
          />
        </label>
        {error && (
          <p className="form-error">
            That didn't save — the server rejected it (check the browser console for details). Your message is still
            here; try again in a moment.
          </p>
        )}
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? "Sending…" : "Send feedback"}
        </button>
      </form>
    </Modal>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="bar" aria-label={`${value}%`}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function AppMetric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Activity }) {
  return (
    <div className="metric">
      <Icon size={18} aria-hidden />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function PersonName({ id }: { id: string }) {
  const { people } = useStore();
  const person = people.items.find((item) => item.id === id);
  return <span style={{ color: person?.color }}>{person?.name ?? id}</span>;
}

function dogsInvolvedLabel(dogIds: string[], allDogs: Dog[]): string {
  if (dogIds.length === 0) return "—";
  if (allDogs.length > 1 && dogIds.length === allDogs.length) return "Both";
  return dogIds
    .map((id) => {
      const dog = allDogs.find((item) => item.id === id);
      if (!dog) return id;
      return dog.status === "puppy" ? "Puppy" : dog.name;
    })
    .join(", ");
}

/** Real names, always. `dogsInvolvedLabel` says "Puppy" by design (Andrew's call, so
 * the label survives the puppy being renamed), which is fine for a meta line but wrong
 * when the whole point is *which dog* still needs taking out — and it would read as a
 * different dog from the "Mara" in the log row directly above it. */
function dogNamesLabel(dogIds: string[], allDogs: Dog[]): string {
  return dogIds.map((id) => allDogs.find((dog) => dog.id === id)?.name ?? id).join(" & ");
}

export function TaskCard({
  task,
  occurrence,
  logs = [],
  dogs,
  onComplete,
  onDelete,
  onOpenDetail,
  onQuickLog,
}: {
  task: Item;
  /** This item's state for the day being shown. Replaces the old `feedback` prop,
   * which carried no date and so reported an item as done forever after one tap. */
  occurrence?: ItemOccurrence;
  /** What's been logged against this slot today. A slot with logs but no completion is
   * the partial-coverage case — one dog recorded, the other still expected. */
  logs?: ItemLog[];
  dogs: Dog[];
  onComplete: (task: Item, rating: number) => Promise<boolean> | boolean | void;
  onDelete?: (task: Item) => void;
  onOpenDetail?: (task: Item) => void;
  /** Opens the Quick log for this item. Only offered for categories Quick log already
   * captures properly — a potty break, a meal, a training rep. Sits alongside the score
   * rather than replacing it, because right now a log and a completion are still two
   * separate records; that collapses into one once a log can satisfy the slot. */
  onQuickLog?: (task: Item) => void;
}) {
  const quickLogKind = quickLogKindForCategory(task.category);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isDone = occurrence?.state === "completed";
  const collapsed = isDone && !expanded;
  // Which of this item's dogs still have nothing logged. Non-empty while some but not
  // all are covered — the state that keeps the slot deliberately open rather than
  // claiming a dog went out on another dog's evidence.
  const loggedDogs = new Set(logs.flatMap((log) => log.dogIds));
  const awaitingDogs = isDone ? [] : (task.dogIds ?? []).filter((id) => !loggedDogs.has(id));
  const partiallyLogged = logs.length > 0 && awaitingDogs.length > 0;

  function toggleItem(item: string) {
    setChecked((prev) => ({ ...prev, [item]: !prev[item] }));
  }

  async function handleRate(rating: number) {
    setFailed(false);
    const ok = await onComplete(task, rating);
    if (ok === false) setFailed(true);
  }

  return (
    <article className={`task-card ${isDone ? "is-done" : ""} ${collapsed ? "is-collapsed" : ""}`}>
      <div className="task-time">{task.startTime ?? "—"}</div>
      <div className="task-main">
        <div className="row between">
          <div>
            <p className="eyebrow">{task.category}</p>
            <h3>{task.title}</h3>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {isDone && occurrence?.rating && (
              <strong className="task-collapsed-rating">
                <Check size={14} aria-hidden /> {occurrence.rating}/5
              </strong>
            )}
            {!collapsed && <span className={`priority ${task.priority}`}>{task.priority}</span>}
            {isDone && (
              <button className="text-button" type="button" onClick={() => setExpanded((prev) => !prev)}>
                {collapsed ? "Details" : "Collapse"}
              </button>
            )}
            {!collapsed && onOpenDetail && (
              <button className="text-button" type="button" onClick={() => onOpenDetail(task)}>
                Manage
              </button>
            )}
            {!collapsed && onDelete && (
              <button className="text-button" type="button" onClick={() => onDelete(task)} aria-label={`Delete ${task.title}`}>
                Remove
              </button>
            )}
          </div>
        </div>
        {logs.length > 0 && (
          <ul className="task-card-logs">
            {logs.map((log) => (
              <li key={log.id}>
                {summarizeQuickLog(log) || "Logged"}
                {log.dogIds.length > 0 && ` — ${dogNamesLabel(log.dogIds, dogs)}`}
                {log.rating ? ` · ${log.rating}/5` : ""}
              </li>
            ))}
          </ul>
        )}
        {partiallyLogged && (
          <p className="small task-card-awaiting">Still expected: {dogNamesLabel(awaitingDogs, dogs)}</p>
        )}
        {!collapsed && (
          <>
            <p>{task.notes}</p>
            <div className="task-meta">
              <span>{itemDurationMinutes(task)} min</span>
              <span>{task.setting}</span>
              <span>Dogs: {dogsInvolvedLabel(task.dogIds ?? [], dogs)}</span>
              {task.assignedTo && (
                <span>
                  <PersonName id={task.assignedTo} />
                </span>
              )}
            </div>
            <div className="checklist">
              {task.checklist.map((item) => (
                <label key={item.itemName} className={checked[item.itemName] ? "checked" : ""}>
                  <input type="checkbox" checked={!!checked[item.itemName]} onChange={() => toggleItem(item.itemName)} />
                  {item.itemName}
                </label>
              ))}
            </div>
            <div className="rating-label">
              <span>{isDone ? "Logged — how did it go?" : "How did it go?"}</span>
              {isDone && occurrence?.rating && (
                <strong>
                  <Check size={14} aria-hidden /> Rated {occurrence.rating}/5
                </strong>
              )}
            </div>
            {failed && <p className="form-error">That didn't save — check the browser console and try again.</p>}
            <div className="rating-row" aria-label={`Complete ${task.title}`}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  key={rating}
                  type="button"
                  className={occurrence?.rating === rating ? "selected" : ""}
                  aria-pressed={occurrence?.rating === rating}
                  onClick={() => handleRate(rating)}
                >
                  {rating}
                </button>
              ))}
            </div>
            {quickLogKind && onQuickLog && (
              <button className="text-button" type="button" onClick={() => onQuickLog(task)}>
                <Plus size={14} aria-hidden /> Log {quickLogSpec(quickLogKind).label.toLowerCase()} details
              </button>
            )}
          </>
        )}
      </div>
    </article>
  );
}

/** One checklist row at completion time: its value, its own notes, and its own 1-5
 * score. Per-row scoring is Andrew's call (2026-07-25) — a session can go fine
 * overall while one specific step went badly, and only per-row scores make that
 * visible to the weekly ingest pass. The item still gets an overall score too. */
function ChecklistItemEditor({ item, onChange }: { item: ChecklistItemValue; onChange: (next: ChecklistItemValue) => void }) {
  return (
    <div className="checklist-item-editor">
      <div className="row between">
        <strong>{item.itemName}</strong>
        {item.dataType === "boolean" && (
          <input type="checkbox" checked={!!item.value} onChange={(event) => onChange({ ...item, value: event.target.checked })} />
        )}
        {(item.dataType === "counter" || item.dataType === "duration_minutes") && (
          <input
            type="number"
            min={0}
            value={typeof item.value === "number" ? item.value : 0}
            onChange={(event) => onChange({ ...item, value: Number(event.target.value) })}
            style={{ width: 70 }}
          />
        )}
      </div>
      {item.dataType === "free_text" ? (
        <textarea
          rows={2}
          value={typeof item.value === "string" ? item.value : ""}
          onChange={(event) => onChange({ ...item, value: event.target.value })}
          placeholder="Notes…"
        />
      ) : (
        <input
          className="checklist-item-note"
          placeholder="Commentary (optional)"
          value={item.notes}
          onChange={(event) => onChange({ ...item, notes: event.target.value })}
        />
      )}
      <div className="rating-row compact" aria-label={`How did "${item.itemName}" go?`}>
        <span className="small">How did it go?</span>
        {[1, 2, 3, 4, 5].map((rating) => (
          <button
            key={rating}
            type="button"
            className={item.rating === rating ? "selected" : ""}
            onClick={() => onChange({ ...item, rating: item.rating === rating ? undefined : rating })}
          >
            {rating}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Free-text plus whatever structured fields the item declares. Both are optional —
 * a log entry with only text is still useful to the ingest pass, and forcing every
 * numeric field would just train people to type zeros. */
function LogEntryPanel({
  item,
  occurrenceDate,
  onClose,
}: {
  item: Item;
  occurrenceDate?: string;
  onClose: () => void;
}) {
  const { addItemLog, logsForItem, people } = useStore();
  const [text, setText] = useState("");
  const [values, setValues] = useState<LogFieldValue[]>(() => emptyLogValues(item.logFields));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);
  const existing = logsForItem(item.id, occurrenceDate);

  async function save() {
    if (submitting) return;
    if (!text.trim() && values.every((value) => value.value === null || value.value === "")) {
      setError(true);
      return;
    }
    setSubmitting(true);
    setError(false);
    const ok = await addItemLog({
      itemId: item.id,
      occurrenceDate,
      loggedBy: people.items[0]?.id ?? "",
      text: text.trim(),
      values: values.filter((value) => value.value !== null && value.value !== ""),
      dogIds: item.dogIds ?? [],
    });
    if (!ok) setError(true);
    else {
      setText("");
      setValues(emptyLogValues(item.logFields));
      onClose();
    }
    setSubmitting(false);
  }

  return (
    <div className="log-panel">
      <p className="eyebrow">Log an entry</p>
      {item.logFields.length > 0 && (
        <div className="form-grid">
          {item.logFields.map((field, index) => (
            <label key={field.fieldName}>
              {field.fieldName}
              {field.unit ? ` (${field.unit})` : ""}
              <input
                type={field.dataType === "number" ? "number" : field.dataType === "date" ? "date" : "text"}
                step="any"
                value={values[index]?.value ?? ""}
                onChange={(event) =>
                  setValues((prev) =>
                    prev.map((entry, i) =>
                      i === index
                        ? { ...entry, value: field.dataType === "number" ? Number(event.target.value) : event.target.value }
                        : entry,
                    ),
                  )
                }
              />
            </label>
          ))}
        </div>
      )}
      <label>
        Notes
        <textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="What happened?" />
      </label>
      {error && <p className="form-error">Add a note or at least one value before saving.</p>}
      <div className="form-actions">
        <button className="text-button" type="button" onClick={onClose} disabled={submitting}>
          Cancel
        </button>
        <button className="primary-button" type="button" onClick={save} disabled={submitting}>
          {submitting ? "Saving…" : "Save log"}
        </button>
      </div>
      {existing.length > 0 && (
        <div className="log-history">
          <p className="eyebrow">Previous entries</p>
          {existing.map((log) => (
            <article key={log.id} className="log-entry">
              <p className="small">{new Date(log.loggedAt).toLocaleString()}</p>
              {log.values.length > 0 && (
                <p className="small">
                  {log.values.map((value) => `${value.fieldName}: ${value.value}${value.unit ? ` ${value.unit}` : ""}`).join(" · ")}
                </p>
              )}
              {log.text && <p>{log.text}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const ALONE_TIME_PINNED_OPTION = { id: ALONE_TIME_TRAINING_ID, label: "Alone time" };

/** Picks the training type for a Quick log — a thin wrapper around the shared
 * [[MilestonePicker]] that adds "Alone time" as a pinned option alongside the
 * grouped milestones, since alone time is loggable the same way but isn't a
 * milestone. See milestonePicker.tsx for the picker itself. */
function TrainingTypePicker({
  milestones,
  dogIds,
  dogs,
  value,
  onChange,
}: {
  milestones: Milestone[];
  /** Whose progress to show next to each training type. */
  dogIds: string[];
  dogs: Dog[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <MilestonePicker
      milestones={milestones}
      dogIds={dogIds}
      dogs={dogs}
      value={value}
      onChange={onChange}
      pinnedOptions={[ALONE_TIME_PINNED_OPTION]}
      emptyLabel="No training type picked"
    />
  );
}

/** Icon per Quick log kind. Also used by the Dashboard's Log feed so an entry reads
 * the same in both places. */
export const QUICK_LOG_ICONS: Record<QuickLogKind, typeof Droplet> = {
  potty: Droplet,
  play: Dumbbell,
  training: GraduationCap,
  food: Utensils,
  water: GlassWater,
  health: HeartPulse,
  nap: Moon,
};

/** One dog's own copy of the fields a shared Quick log would otherwise force to be
 * identical across every dog it's logged for. */
type PerDogEntry = { selections: Record<string, string | number | null>; rating: number | undefined; notes: string };

/** One extra training type logged in the same session as the form's primary one — a
 * real session usually works several things together (sit, leave it, and a recall
 * rep in one walk), so the primary training block's milestone/steps/rating/notes
 * shape repeats per additional entry, each submitting as its own row via
 * `addQuickLogGroup` with its own independent rating. Dogs stay shared with the top
 * of the form — the same session, same dog(s) present, just several skills worked. */
type AdditionalTrainingEntry = {
  id: string;
  trainingType: string;
  stepTitles: string[];
  /** Met/not-yet judgment per ticked step, keyed by title — required before submit,
   * same as the primary block's `stepOutcomes` state. */
  stepOutcomes: Record<string, StepOutcome>;
  selections: Record<string, string | number | null>;
  rating: number | undefined;
  notes: string;
};

/** Met/not-yet judgment for one ticked step — the thing that actually moves a
 * step's gate (`stepGatePassed`), separate from the session's overall 1-5 rating. A
 * session can score well without meeting the specific advancement bar, so this is
 * always its own explicit answer, never inferred from the rating.
 *
 * Flags the one case worth calling out before it happens rather than after: picking
 * "Not yet" on a step that's already passed for one of the tagged dogs regresses it
 * back to not-passed. */
function StepOutcomePicker({
  step,
  dogIds,
  fallbackDogIds,
  value,
  onChange,
}: {
  step: MilestoneStep;
  dogIds: string[];
  /** Dogs to check gate status against when none are explicitly selected yet —
   * mirrors the step list's own dogIds-vs-milestone.dogIds fallback above it. */
  fallbackDogIds: string[];
  value: StepOutcome | undefined;
  onChange: (outcome: StepOutcome) => void;
}) {
  const relevantDogIds = dogIds.length > 0 ? dogIds : fallbackDogIds;
  const alreadyPassed = relevantDogIds.some((dogId) => stepGatePassed(step, dogId));
  return (
    <div className="quick-log-step-outcome">
      <div className="subtabs" role="group" aria-label={`Met the criteria for ${step.title}?`}>
        <button type="button" className={value === "met" ? "active" : ""} onClick={() => onChange("met")}>
          Met it
        </button>
        <button type="button" className={value === "not-yet" ? "active" : ""} onClick={() => onChange("not-yet")}>
          Not yet
        </button>
      </div>
      {value === "not-yet" && alreadyPassed && (
        <p className="small quick-log-regression-warning">Already passed — this marks it not-yet-met again.</p>
      )}
    </div>
  );
}

/** The primary-selection-plus-sub-fields-plus-rating-plus-notes block, factored out
 * of `QuickLogForm` so it can render once (the shared, same-for-every-dog default)
 * or once per dog (the "these differ per dog" toggle) without duplicating the JSX.
 * `showPrimary` is false for training, whose primary selection is the milestone
 * picker rendered separately and stays shared even when per-dog is on. */
function QuickLogFieldsGroup({
  spec,
  visibleFields,
  showPrimary,
  selections,
  setField,
  setFieldValue,
  rating,
  setRating,
  notes,
  setNotes,
}: {
  spec: QuickLogSpec;
  visibleFields: QuickLogField[];
  showPrimary: boolean;
  selections: Record<string, string | number | null>;
  /** Toggling behavior for chip-style picks (choices, number presets): tapping the
   * already-selected chip clears it. */
  setField: (name: string, value: string | number | null) => void;
  /** Always-set behavior for typed inputs (free numbers, text, dates) — typing must
   * never toggle a field back to empty just because it matches the previous value. */
  setFieldValue: (name: string, value: string | number | null) => void;
  rating: number | undefined;
  setRating: (value: number | undefined) => void;
  notes: string;
  setNotes: (value: string) => void;
}) {
  return (
    <>
      {showPrimary && (
        <div className="form-field">
          {spec.primary.label}
          <div className="subtabs" role="group" aria-label={spec.primary.label}>
            {spec.primary.options?.map((option) => (
              <button
                key={option.value}
                type="button"
                className={selections[spec.primary.name] === option.value ? "active" : ""}
                onClick={() => setField(spec.primary.name, option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visibleFields.map((field) => {
        if (field.input === "choice") {
          return (
            <div className="form-field" key={field.name}>
              {field.label}
              <div className="subtabs" role="group" aria-label={field.label}>
                {field.options?.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={selections[field.name] === option.value ? "active" : ""}
                    onClick={() => setField(field.name, option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          );
        }
        if (field.input === "number") {
          return (
            <div className="form-field" key={field.name}>
              {field.label}
              {field.unit ? ` (${field.unit})` : ""}
              <div className="quick-log-number">
                {field.presets?.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={selections[field.name] === preset ? "active" : ""}
                    onClick={() => setField(field.name, preset)}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder={field.unit ?? "Amount"}
                  value={typeof selections[field.name] === "number" ? String(selections[field.name]) : ""}
                  onChange={(event) => setFieldValue(field.name, event.target.value === "" ? null : Number(event.target.value))}
                />
              </div>
            </div>
          );
        }
        return (
          <div className="form-field" key={field.name}>
            {field.label}
            <input
              type={field.input === "date" ? "date" : "text"}
              value={typeof selections[field.name] === "string" ? (selections[field.name] as string) : ""}
              onChange={(event) => setFieldValue(field.name, event.target.value === "" ? null : event.target.value)}
            />
          </div>
        );
      })}

      {!spec.skipRating && (
        <div className="form-field">
          {spec.ratingLabel}
          <div className="rating-row" aria-label={spec.ratingLabel}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={rating === value ? "selected" : ""}
                aria-pressed={rating === value}
                onClick={() => setRating(rating === value ? undefined : value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="form-field">
        Notes
        <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={spec.notesPlaceholder} />
      </div>
    </>
  );
}

/** The Dashboard's Quick log. Every kind follows the same four beats — pick the one
 * predetermined selection, fill the sub-fields it reveals, score it 1-5, add a note —
 * so the flow is muscle memory regardless of what you're recording.
 *
 * Training is the one kind whose primary selection is live data rather than a fixed
 * list: you pick a milestone, tick the steps you actually worked through, and each tick
 * advances that step's session count. That's the "logging the session *is* the training
 * progress" rule from the unified-item work, reached from the Dashboard instead of
 * requiring a scheduled calendar item to exist first. */
export function QuickLogForm({
  date,
  initialKind = "potty",
  initialTrainingType,
  initialDogIds,
  initialStepTitles,
  initialSelections,
  attachTo,
  editingLog,
  onClose,
}: {
  date: string;
  /** Which of the five to open on. Lets a tally chip or the alone-time readiness
   * panel jump straight to the right kind instead of making you re-pick. */
  initialKind?: QuickLogKind;
  initialTrainingType?: string;
  /** Pre-selects which dog(s) the entry is for. Set when arriving from a per-dog
   * recommendation, where the dog is already unambiguous. */
  initialDogIds?: string[];
  /** Pre-fills the primary selection (and any sub-fields) for a non-training kind.
   * Set when arriving from a spot that already knows what's being logged — the
   * Health page's per-dog "Log weight" button opens straight to `{ Type: "weight" }`
   * instead of making you re-pick a chip you just tapped your way to. */
  initialSelections?: Record<string, string | number>;
  /** Steps to arrive pre-ticked. Set when the entry point already knows which step you
   * worked — the per-step button on a milestone card — so logging the session you just
   * did is a rating and a submit rather than re-finding the step you were looking at.
   * Ignored when editing: a stored entry's ticked steps are its own. */
  initialStepTitles?: string[];
  /** Present = this entry is being recorded against a scheduled item, so the kind is
   * already decided by that item's category and the strip would only offer ways to
   * contradict it. Purely presentational for now; the stored link lands with the
   * schema change. */
  attachTo?: { itemId: string; occurrenceDate: string; itemTitle: string };
  /** Present = editing this entry instead of creating a new one. Kind and (for
   * training) which milestone it's against are fixed once an entry exists — those
   * aren't mistakes an edit fixes, they're what delete-and-relog is for. Everything
   * else (dogs, sub-fields, ticked steps, rating, notes) stays editable. */
  editingLog?: ItemLog;
  onClose: () => void;
}) {
  const { dogs, milestones, items, itemOccurrences, addQuickLog, addQuickLogGroup, editQuickLog } = useStore();
  const { timezone } = useNavigation();
  const [kind, setKind] = useState<QuickLogKind>(editingLog?.quickLogKind ?? initialKind);
  const [dogIds, setDogIds] = useState<string[]>(() => editingLog?.dogIds ?? initialDogIds ?? []);
  const [selections, setSelections] = useState<Record<string, string | number | null>>(() =>
    editingLog
      ? Object.fromEntries(editingLog.values.filter((value) => value.fieldName !== "Training type").map((value) => [value.fieldName, value.value]))
      : (initialSelections ?? {}),
  );
  const [trainingType, setTrainingType] = useState(() => {
    if (!editingLog) return initialTrainingType ?? "";
    if (editingLog.milestoneId) return editingLog.milestoneId;
    const isAlone = editingLog.values.some((value) => value.fieldName === "Training type" && value.value === "Alone time");
    return isAlone ? ALONE_TIME_TRAINING_ID : "";
  });
  const [stepTitles, setStepTitles] = useState<string[]>(() => editingLog?.advancedStepTitles ?? initialStepTitles ?? []);
  // Met/not-yet judgment per ticked step — required before submit for every title in
  // `stepTitles`. Seeded from the log being edited so re-opening one shows what was
  // actually judged last time, not a blank slate.
  const [stepOutcomes, setStepOutcomes] = useState<Record<string, StepOutcome>>(() =>
    Object.fromEntries((editingLog?.stepOutcomes ?? []).map((entry) => [entry.title, entry.outcome])),
  );
  const [rating, setRating] = useState<number | undefined>(editingLog?.rating);
  const [notes, setNotes] = useState(editingLog?.text ?? "");
  // When it actually happened, defaulted to now. Separate from when the row gets
  // written: you log the 7:18 break when you get back inside, or at 9pm catching up.
  const [happenedClock, setHappenedClock] = useState(() =>
    isoToZonedParts(editingLog?.happenedAt ?? editingLog?.loggedAt ?? new Date().toISOString(), timezone).time,
  );
  // Same idea, for the date half. `date` (the prop) is just today's key everywhere
  // this form is opened from — without its own field a forgotten 11pm entry could
  // only ever be logged onto today, leaving it unpaired with whatever it belonged
  // with (a "down" with no matching "wake", a break with no meal it followed).
  const [happenedDate, setHappenedDate] = useState(() =>
    editingLog ? isoToZonedParts(editingLog.happenedAt ?? editingLog.loggedAt, timezone).date : date,
  );
  // Which scheduled slot this entry says happened. `undefined` = not answered yet,
  // `null` = explicitly unscheduled. Never inferred silently: the app proposes and the
  // person confirms, because with breaks every couple of hours something is always
  // "nearest" and being confidently wrong is worse than asking.
  const [slotChoice, setSlotChoice] = useState<string | null | undefined>(editingLog?.itemId ?? undefined);
  const [changingSlot, setChangingSlot] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<QuickLogResult | null>(null);
  // "These differ per dog": off by default (one shared entry, today's behavior).
  // On, each selected dog gets its own fields/rating/notes and submits as its own
  // single-dog log row instead of one row shared across all of them. Not offered
  // while editing — splitting an existing multi-dog entry is a delete-and-relog,
  // same as the other things this form won't let you change in place.
  const [perDogMode, setPerDogMode] = useState(false);
  const [perDog, setPerDog] = useState<Record<string, PerDogEntry>>({});

  // Keeps `perDog` in step with which dogs are actually selected — added dogs get a
  // blank entry, removed ones drop out — without wiping what's already been entered
  // for the dogs that are still selected.
  useEffect(() => {
    if (!perDogMode) return;
    setPerDog((prev) => {
      const next: Record<string, PerDogEntry> = {};
      dogIds.forEach((id) => {
        next[id] = prev[id] ?? { selections: {}, rating: undefined, notes: "" };
      });
      return next;
    });
  }, [perDogMode, dogIds.join(",")]);

  // Extra training types logged in the same session as the primary one — see
  // `AdditionalTrainingEntry`. Not offered while editing, same reasoning as
  // `perDogMode`: splitting an existing entry into several is a delete-and-relog.
  const [additionalTraining, setAdditionalTraining] = useState<AdditionalTrainingEntry[]>([]);

  function addAnotherTraining() {
    setAdditionalTraining((prev) => [
      ...prev,
      { id: makeId("training-entry"), trainingType: "", stepTitles: [], stepOutcomes: {}, selections: {}, rating: undefined, notes: "" },
    ]);
  }

  function removeAdditionalTraining(id: string) {
    setAdditionalTraining((prev) => prev.filter((entry) => entry.id !== id));
  }

  function updateAdditionalTraining(id: string, patch: Partial<AdditionalTrainingEntry>) {
    setAdditionalTraining((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  const spec = quickLogSpec(kind);
  const isAloneTime = trainingType === ALONE_TIME_TRAINING_ID;
  const selectedMilestone = milestones.items.find((entry) => entry.id === trainingType);

  // Only milestones that involve a selected dog — picking Mara shouldn't make you
  // scroll past work that's only Griz's. Milestones with no dogs listed apply to the
  // household and always show. Before a dog is picked nothing is narrowed, since an
  // empty list would look broken rather than like a prompt to choose a dog.
  const relevantMilestones =
    dogIds.length === 0
      ? milestones.items
      : milestones.items.filter((entry) => entry.dogIds.length === 0 || entry.dogIds.some((id) => dogIds.includes(id)));

  function resetKind(next: QuickLogKind) {
    setKind(next);
    setSelections({});
    setTrainingType("");
    // Not seeded from `initialStepTitles` the way `resetAll` is: this also clears the
    // milestone, so keeping them would tick steps of something no longer selected.
    setStepTitles([]);
    setStepOutcomes({});
    setRating(undefined);
    setAdditionalTraining([]);
    setError("");
  }

  function resetAll() {
    setSelections({});
    setTrainingType(initialTrainingType ?? "");
    setStepTitles(initialStepTitles ?? []);
    setStepOutcomes({});
    setRating(undefined);
    setNotes("");
    setAdditionalTraining([]);
    setError("");
    setResult(null);
  }

  function toggleDog(id: string) {
    setDogIds((prev) => (prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]));
  }

  function setField(name: string, value: string | number | null) {
    setSelections((prev) => ({ ...prev, [name]: prev[name] === value ? null : value }));
  }

  function setFieldValue(name: string, value: string | number | null) {
    setSelections((prev) => ({ ...prev, [name]: value }));
  }

  function updatePerDog(dogId: string, patch: Partial<PerDogEntry>) {
    setPerDog((prev) => {
      const current = prev[dogId] ?? { selections: {}, rating: undefined, notes: "" };
      return { ...prev, [dogId]: { ...current, ...patch } };
    });
  }

  // Two-tap kinds (currently just Nap) still skip the rating step below — "down" or
  // "wake" isn't a subjective outcome to score. This used to also auto-submit the
  // instant the primary chip was tapped, on the theory that nothing else was left to
  // fill in. In practice that made the Notes field unreachable (the form was already
  // gone by the time you could type into it) and turned a mis-tap — Down instead of
  // Wake, or the reverse — into a committed log with no chance to correct it before
  // saving. Tapping the chip now just selects it, same as every other kind; the
  // existing Save button below is the actual submit.

  const visibleFields = spec.fields.filter((field) => quickLogFieldVisible(field, selections));

  // The attached item's category may cover more than one kind (a meal is a candidate
  // for both Food and Water) — when it does, the kind strip stays live instead of
  // collapsing to a locked label, restricted to just those kinds.
  const attachedItem = attachTo ? items.items.find((entry) => entry.id === attachTo.itemId) : undefined;
  const attachedKinds = attachedItem ? quickLogKindsForCategory(attachedItem.category) : [];

  // Arriving from an item already decides the slot, so there's nothing to ask about.
  const [clockHours, clockMinutes] = happenedClock.split(":").map(Number);
  const candidates = attachTo
    ? []
    : scheduledSlotCandidates(
        kind,
        happenedDate,
        (clockHours || 0) * 60 + (clockMinutes || 0),
        dogIds,
        items.items,
        itemOccurrences.items,
      );
  const chosenSlot = slotChoice ? (candidates.find((entry) => entry.item.id === slotChoice) ?? null) : null;
  const chosenSlotTitle = chosenSlot?.item.title ?? (slotChoice ? items.items.find((item) => item.id === slotChoice)?.title : undefined);
  const slotAnswered = slotChoice !== undefined;

  // The primary selection for training is the milestone itself, which has no entry
  // in the spec's option list — write it in by title so the log stays readable
  // without a join. Shared by the single-entry and per-dog submit paths so a split
  // entry's values are built exactly the way a shared entry's would be.
  function buildValues(
    fromSelections: Record<string, string | number | null>,
    fromVisibleFields: QuickLogField[],
    // Additional training entries (multi-select logging) have their own milestone,
    // distinct from the form's primary `trainingType` — pass its title in rather than
    // falling back to the primary's, or every extra entry would mislabel itself.
    trainingTypeTitleOverride?: string,
  ): LogFieldValue[] {
    const values: LogFieldValue[] = [];
    if (kind === "training") {
      values.push({
        fieldName: "Training type",
        dataType: "text",
        value: trainingTypeTitleOverride ?? (isAloneTime ? "Alone time" : (selectedMilestone?.title ?? trainingType)),
      });
    }
    [spec.primary, ...fromVisibleFields].forEach((field) => {
      if (kind === "training" && field === spec.primary) return;
      const value = fromSelections[field.name];
      if (value === null || value === undefined || value === "") return;
      values.push({
        fieldName: field.name,
        dataType: field.input === "number" ? "number" : field.input === "date" ? "date" : "text",
        unit: field.unit,
        value,
      });
    });
    return values;
  }

  /** Ticked-step titles paired with their judged outcome, in the shape
   * `QuickLogInput.stepOutcomes` wants. Submit already guarantees every title has an
   * answer before this is called. */
  function buildStepOutcomes(titles: string[], outcomes: Record<string, StepOutcome>): { title: string; outcome: StepOutcome }[] {
    // Non-null: submit() already rejects a ticked title with no outcome before this
    // is ever called.
    return titles.map((title) => ({ title, outcome: outcomes[title]! }));
  }

  async function submit() {
    if (submitting) return;
    if (dogIds.length === 0) return setError("Pick at least one dog.");
    if (kind === "training" && !trainingType) return setError("Pick what you worked on.");

    if (perDogMode) {
      for (const dogId of dogIds) {
        const entry = perDog[dogId] ?? { selections: {}, rating: undefined, notes: "" };
        const dogName = dogs.items.find((dog) => dog.id === dogId)?.name ?? "that dog";
        if (kind !== "training" && !entry.selections[spec.primary.name]) return setError(`Answer "${spec.primary.label}" for ${dogName} first.`);
        if (isAloneTime && !entry.selections.Duration) return setError(`Enter how long ${dogName} was alone.`);
        if (!spec.skipRating && !entry.rating) return setError(`Give ${dogName} a 1-5 score.`);
      }
    } else {
      if (kind !== "training" && !selections[spec.primary.name]) return setError(`Answer "${spec.primary.label}" first.`);
      if (isAloneTime && !selections.Duration) return setError("Enter how long they were alone.");
      if (!spec.skipRating && !rating) return setError("Give it a 1-5 score.");
    }

    // A ticked step needs its own met/not-yet answer — that's what actually moves
    // the gate, so submit can't go through with a tick and no judgment attached.
    if (kind === "training" && !isAloneTime) {
      const missingOutcome = stepTitles.find((title) => !stepOutcomes[title]);
      if (missingOutcome) return setError(`Say whether "${missingOutcome}" met its criteria this session.`);
    }

    // Additional training entries with a milestone actually picked need their own
    // score, same as the primary block — an entry left blank (added, then abandoned)
    // is silently dropped below rather than blocking submission over it.
    const validAdditionalTraining = additionalTraining.filter((entry) => entry.trainingType);
    if (!perDogMode) {
      for (const entry of validAdditionalTraining) {
        if (!entry.rating) return setError(`Give "${milestones.items.find((item) => item.id === entry.trainingType)?.title}" a 1-5 score.`);
        const missingOutcome = entry.stepTitles.find((title) => !entry.stepOutcomes[title]);
        if (missingOutcome) return setError(`Say whether "${missingOutcome}" met its criteria this session.`);
      }
    }

    setSubmitting(true);
    setError("");

    // Arriving from an item decides the slot outright; otherwise it's whatever was
    // confirmed below, and an unanswered prompt means unscheduled — the safe reading,
    // since the expectation stays open and can be attached from the timeline later.
    const itemId = attachTo?.itemId ?? slotChoice ?? undefined;
    const occurrenceDate = attachTo?.occurrenceDate ?? chosenSlot?.occurrenceDate ?? (slotChoice ? editingLog?.occurrenceDate : undefined);
    const happenedAt = zonedTimeToUtcIso(happenedDate, happenedClock, timezone);
    const milestoneId = kind === "training" && !isAloneTime ? trainingType : undefined;
    const completedStepTitles = kind === "training" && !isAloneTime ? stepTitles : [];

    if (perDogMode) {
      const entries: QuickLogInput[] = dogIds.map((dogId) => {
        const entry = perDog[dogId] ?? { selections: {}, rating: undefined, notes: "" };
        const dogVisibleFields = spec.fields.filter((field) => quickLogFieldVisible(field, entry.selections));
        return {
          kind,
          date: happenedDate,
          itemId,
          occurrenceDate,
          happenedAt,
          dogIds: [dogId],
          values: buildValues(entry.selections, dogVisibleFields),
          rating: entry.rating,
          notes: entry.notes.trim(),
          milestoneId,
          completedStepTitles,
          stepOutcomes: buildStepOutcomes(completedStepTitles, stepOutcomes),
          aloneTimeMinutes: isAloneTime ? Number(entry.selections.Duration) : undefined,
        };
      });
      const outcome = await addQuickLogGroup(entries);
      setSubmitting(false);
      if (!outcome) return setError("Couldn't save that. Try again.");
      setResult(outcome);
      return;
    }

    // Multi-select training: the primary block plus each additional training type
    // ticked in this session, each its own row/rating/notes, submitted together so
    // they're evaluated against the same occurrence slot in one satisfyOccurrence
    // call — same reasoning as the per-dog-split path above.
    if (kind === "training" && !isAloneTime && validAdditionalTraining.length > 0) {
      const primaryEntry: QuickLogInput = {
        kind,
        date: happenedDate,
        itemId,
        occurrenceDate,
        happenedAt,
        dogIds,
        values: buildValues(selections, visibleFields),
        rating,
        notes: notes.trim(),
        milestoneId,
        completedStepTitles,
        stepOutcomes: buildStepOutcomes(completedStepTitles, stepOutcomes),
      };
      const extraEntries: QuickLogInput[] = validAdditionalTraining.map((entry) => {
        const entryVisibleFields = spec.fields.filter((field) => quickLogFieldVisible(field, entry.selections));
        const entryMilestoneTitle = milestones.items.find((item) => item.id === entry.trainingType)?.title ?? entry.trainingType;
        return {
          kind,
          date: happenedDate,
          happenedAt,
          dogIds,
          values: buildValues(entry.selections, entryVisibleFields, entryMilestoneTitle),
          rating: entry.rating,
          notes: entry.notes.trim(),
          milestoneId: entry.trainingType,
          completedStepTitles: entry.stepTitles,
          stepOutcomes: buildStepOutcomes(entry.stepTitles, entry.stepOutcomes),
        };
      });
      const outcome = await addQuickLogGroup([primaryEntry, ...extraEntries]);
      setSubmitting(false);
      if (!outcome) return setError("Couldn't save that. Try again.");
      setResult(outcome);
      return;
    }

    const input = {
      kind,
      date: happenedDate,
      itemId,
      occurrenceDate,
      happenedAt,
      dogIds,
      values: buildValues(selections, visibleFields),
      rating,
      notes: notes.trim(),
      milestoneId,
      completedStepTitles,
      stepOutcomes: buildStepOutcomes(completedStepTitles, stepOutcomes),
      aloneTimeMinutes: isAloneTime ? Number(selections.Duration) : undefined,
    };

    // Editing closes straight back to the feed rather than showing the "logged"
    // summary screen — that screen exists to celebrate a new session (progress,
    // unlocks, what's next), which is the wrong tone for "I fixed a typo in the notes".
    if (editingLog) {
      const outcome = await editQuickLog(editingLog.id, input);
      setSubmitting(false);
      if (!outcome) return setError("Couldn't save that. Try again.");
      onClose();
      return;
    }

    const outcome = await addQuickLog(input);
    setSubmitting(false);
    if (!outcome) return setError("Couldn't save that. Try again.");
    setResult(outcome);
  }

  if (result) {
    // One block per dog: progress is per-dog now, so a session logged for both dogs
    // genuinely has two different outcomes to report. The dog's name is only shown
    // when there's more than one — a single-dog session reads better without it.
    const showDogNames = result.perDog.length > 1;
    return (
      <div className="quick-log-result">
        <p className="quick-log-result-headline">
          <Check size={18} aria-hidden /> Logged.
        </p>
        {result.perDog.map((entry, index) => {
          const dogName = dogs.items.find((dog) => dog.id === entry.dogId)?.name ?? "";
          return (
            // Multi-select training logging can report more than one entry for the
            // same dog (one per training type logged) — `entry.dogId` alone isn't a
            // unique key any more, so the milestone id (or the index, if there
            // wasn't one) breaks the tie.
            <div className="quick-log-dog-result" key={`${entry.dogId}-${entry.milestone?.id ?? index}`}>
              {showDogNames && <p className="eyebrow">{dogName}</p>}
              {entry.milestone && (
                <div className="quick-log-progress">
                  <div className="row between">
                    <strong>{entry.milestone.title}</strong>
                    <span className="small">{entry.milestone.progress}%</span>
                  </div>
                  <ProgressBar value={entry.milestone.progress} />
                  <ul className="quick-log-step-progress">
                    {entry.milestone.advancedSteps.map((step) => (
                      <li key={step.title}>
                        {step.title} — practiced {step.completedSessions}×{step.passed ? " · Passed ✓" : ""}
                      </li>
                    ))}
                  </ul>
                  {entry.milestone.completed && (
                    <p className="quick-log-unlock">
                      <Trophy size={16} aria-hidden /> Milestone complete{showDogNames ? ` for ${dogName}` : ""}.
                    </p>
                  )}
                </div>
              )}
              {entry.unlocked.length > 0 && (
                <p className="quick-log-unlock">
                  <Unlock size={16} aria-hidden /> Unlocked: {entry.unlocked.map((item) => item.title).join(", ")}
                </p>
              )}
              {entry.nextFocus && (
                <div className="quick-log-next">
                  <div>
                    <p className="eyebrow">{showDogNames ? `Next for ${dogName}` : "Work on next"}</p>
                    <strong>{entry.nextFocus.stepTitle}</strong>
                    <p className="small">
                      {entry.nextFocus.milestoneTitle} · practiced {entry.nextFocus.completedSessions}×
                    </p>
                  </div>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => {
                      // Straight into logging the thing it just recommended, rather than
                      // making you re-pick the milestone you were literally just told
                      // about — and scoped to this dog, since that's whose next step it is.
                      setResult(null);
                      setKind("training");
                      setTrainingType(entry.nextFocus!.milestoneId);
                      setDogIds([entry.dogId]);
                      setStepTitles([]);
                      setStepOutcomes({});
                      setSelections({});
                      setRating(undefined);
                      setNotes("");
                    }}
                  >
                    Log it
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <div className="form-actions">
          <button className="text-button" type="button" onClick={resetAll}>
            Log another
          </button>
          <button className="primary-button" type="button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    );
  }

  const Icon = QUICK_LOG_ICONS[kind];

  return (
    <div className="quick-log-form">
      {editingLog ? (
        <p className="eyebrow quick-log-editing-label">
          <Icon size={16} aria-hidden /> Editing this {spec.label.toLowerCase()} entry
        </p>
      ) : attachTo && attachedKinds.length > 1 ? (
        // A meal's Log button opens here defaulted to Food (its primary kind), but the
        // slot itself is a candidate for more than one kind — so unlike a single-kind
        // attachment, the kind choice stays live rather than collapsing to a locked
        // label. `.subtabs` (the same pattern the dog toggles below use), not the
        // 5-column `.quick-log-kinds` grid — that one's sized for exactly 5 buttons and
        // would leave empty columns here. Switching still clears sub-fields via the
        // existing `resetKind`.
        <div>
          <p className="eyebrow quick-log-editing-label">
            <Icon size={16} aria-hidden /> {attachTo.itemTitle}
          </p>
          <div className="subtabs" role="group" aria-label="What are you logging?">
            {QUICK_LOG_SPECS.filter((entry) => attachedKinds.includes(entry.kind)).map((entry) => {
              const KindIcon = QUICK_LOG_ICONS[entry.kind];
              return (
                <button
                  key={entry.kind}
                  type="button"
                  className={kind === entry.kind ? "active" : ""}
                  onClick={() => resetKind(entry.kind)}
                >
                  <span className="row" style={{ gap: 6 }}>
                    <KindIcon size={14} aria-hidden /> {entry.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : attachTo ? (
        <p className="eyebrow quick-log-editing-label">
          <Icon size={16} aria-hidden /> {attachTo.itemTitle}
        </p>
      ) : (
        <div className="quick-log-kinds" role="tablist" aria-label="What are you logging?">
          {QUICK_LOG_SPECS.map((entry) => {
            const KindIcon = QUICK_LOG_ICONS[entry.kind];
            return (
              <button
                key={entry.kind}
                type="button"
                role="tab"
                aria-selected={kind === entry.kind}
                className={kind === entry.kind ? "active" : ""}
                onClick={() => resetKind(entry.kind)}
              >
                <KindIcon size={18} aria-hidden />
                {entry.label}
              </button>
            );
          })}
        </div>
      )}

      {spec.helperText && <p className="small quick-log-helper-text">{spec.helperText}</p>}

      <div className="form-field">
        Which dog(s)?
        <div className="subtabs" role="group" aria-label="Dogs">
          {dogs.items.map((dog) => (
            <button key={dog.id} type="button" className={dogIds.includes(dog.id) ? "active" : ""} onClick={() => toggleDog(dog.id)}>
              {dog.name}
            </button>
          ))}
        </div>
      </div>

      <div className="form-field">
        When did it happen?
        <div className="quick-log-when-row">
          <input
            className="quick-log-date"
            type="date"
            value={happenedDate}
            onChange={(event) => setHappenedDate(event.target.value)}
            aria-label="Which day"
          />
          <input
            className="quick-log-time"
            type="time"
            value={happenedClock}
            onChange={(event) => setHappenedClock(event.target.value)}
            aria-label="What time"
          />
        </div>
        {happenedDate !== date && (
          <small className="quick-log-backdated">Logging for {formatDate(happenedDate)}, not today.</small>
        )}
      </div>

      {kind === "training" ? (
        <>
          {editingLog ? (
            // Which milestone this counts toward isn't editable — that's what
            // delete-and-relog is for. Only which of its steps got ticked, plus the
            // shared fields below, can change.
            <div className="form-field">
              {spec.primary.label}
              <p className="quick-log-locked-value">{isAloneTime ? "Alone time" : (selectedMilestone?.title ?? trainingType)}</p>
            </div>
          ) : (
            <div className="form-field">
              {spec.primary.label}
              <TrainingTypePicker
                milestones={relevantMilestones}
                dogIds={dogIds}
                dogs={dogs.items}
                value={trainingType}
                onChange={(id) => {
                  setTrainingType(id);
                  setStepTitles([]);
                  setStepOutcomes({});
                }}
              />
            </div>
          )}
          {selectedMilestone && (
            <div className="form-field">
              Which steps did you work through?
              <p className="small">
                Tick each one you worked on, then say whether this session met its criteria — that's what actually
                advances it, not the tick alone.
              </p>
              <div className="quick-log-steps">
                {selectedMilestone.steps.map((step) => {
                  const ticked = stepTitles.includes(step.title);
                  return (
                    <label key={step.title} className="quick-log-step">
                      <input
                        type="checkbox"
                        checked={ticked}
                        onChange={() => {
                          setStepTitles((prev) => (ticked ? prev.filter((entry) => entry !== step.title) : [...prev, step.title]));
                          if (ticked) {
                            setStepOutcomes((prev) => {
                              const { [step.title]: _removed, ...rest } = prev;
                              return rest;
                            });
                          }
                        }}
                      />
                      <span>
                        <strong>{step.title}</strong>
                        <small>
                          {/* Practice count is per dog, so show each selected dog's own
                              tally rather than one number true for neither of them. */}
                          {(dogIds.length > 0 ? dogIds : selectedMilestone.dogIds)
                            .map((dogId) => {
                              const name = dogs.items.find((dog) => dog.id === dogId)?.name ?? "";
                              return `${name} ${stepSessions(step, dogId)}× practiced${stepGatePassed(step, dogId) ? " · passed" : ""}`;
                            })
                            .join(" · ")}
                        </small>
                        <small>{step.successCriteria}</small>
                        {ticked && (
                          <StepOutcomePicker
                            step={step}
                            dogIds={dogIds}
                            fallbackDogIds={selectedMilestone.dogIds}
                            value={stepOutcomes[step.title]}
                            onChange={(outcome) => setStepOutcomes((prev) => ({ ...prev, [step.title]: outcome }))}
                          />
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          {!editingLog && !isAloneTime && !perDogMode && (
            <>
              {additionalTraining.map((entry) => {
                // A milestone already picked elsewhere in this session (the primary
                // block or a sibling entry) is hidden from this one's list — logging
                // the same training type twice as "different" entries would just
                // confuse which rating applies — but never hidden from *its own*
                // entry, or picking it here would blank out its own label.
                const chosenElsewhere = new Set(
                  [trainingType, ...additionalTraining.filter((other) => other.id !== entry.id).map((other) => other.trainingType)].filter(
                    Boolean,
                  ),
                );
                const pickerMilestones = relevantMilestones.filter(
                  (item) => item.id === entry.trainingType || !chosenElsewhere.has(item.id),
                );
                const entryMilestone = milestones.items.find((item) => item.id === entry.trainingType);
                const entryVisibleFields = spec.fields.filter((field) => quickLogFieldVisible(field, entry.selections));
                return (
                  <div className="quick-log-additional-training" key={entry.id}>
                    <div className="row between">
                      <p className="eyebrow">Also worked on</p>
                      <button
                        className="text-button small"
                        type="button"
                        onClick={() => removeAdditionalTraining(entry.id)}
                        aria-label="Remove this training type from the session"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="form-field">
                      {spec.primary.label}
                      <TrainingTypePicker
                        milestones={pickerMilestones}
                        dogIds={dogIds}
                        dogs={dogs.items}
                        value={entry.trainingType}
                        onChange={(id) => updateAdditionalTraining(entry.id, { trainingType: id, stepTitles: [], stepOutcomes: {} })}
                      />
                    </div>
                    {entryMilestone && (
                      <div className="form-field">
                        Which steps did you work through?
                        <div className="quick-log-steps">
                          {entryMilestone.steps.map((step) => {
                            const ticked = entry.stepTitles.includes(step.title);
                            return (
                              <label key={step.title} className="quick-log-step">
                                <input
                                  type="checkbox"
                                  checked={ticked}
                                  onChange={() => {
                                    const nextTitles = ticked
                                      ? entry.stepTitles.filter((title) => title !== step.title)
                                      : [...entry.stepTitles, step.title];
                                    if (ticked) {
                                      const { [step.title]: _removed, ...restOutcomes } = entry.stepOutcomes;
                                      updateAdditionalTraining(entry.id, { stepTitles: nextTitles, stepOutcomes: restOutcomes });
                                    } else {
                                      updateAdditionalTraining(entry.id, { stepTitles: nextTitles });
                                    }
                                  }}
                                />
                                <span>
                                  <strong>{step.title}</strong>
                                  <small>
                                    {(dogIds.length > 0 ? dogIds : entryMilestone.dogIds)
                                      .map((dogId) => {
                                        const name = dogs.items.find((dog) => dog.id === dogId)?.name ?? "";
                                        return `${name} ${stepSessions(step, dogId)}× practiced${stepGatePassed(step, dogId) ? " · passed" : ""}`;
                                      })
                                      .join(" · ")}
                                  </small>
                                  <small>{step.successCriteria}</small>
                                  {ticked && (
                                    <StepOutcomePicker
                                      step={step}
                                      dogIds={dogIds}
                                      fallbackDogIds={entryMilestone.dogIds}
                                      value={entry.stepOutcomes[step.title]}
                                      onChange={(outcome) =>
                                        updateAdditionalTraining(entry.id, {
                                          stepOutcomes: { ...entry.stepOutcomes, [step.title]: outcome },
                                        })
                                      }
                                    />
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {entryMilestone && (
                      <QuickLogFieldsGroup
                        spec={spec}
                        visibleFields={entryVisibleFields}
                        showPrimary={false}
                        selections={entry.selections}
                        setField={(name, value) =>
                          updateAdditionalTraining(entry.id, {
                            selections: { ...entry.selections, [name]: entry.selections[name] === value ? null : value },
                          })
                        }
                        setFieldValue={(name, value) =>
                          updateAdditionalTraining(entry.id, { selections: { ...entry.selections, [name]: value } })
                        }
                        rating={entry.rating}
                        setRating={(value) => updateAdditionalTraining(entry.id, { rating: value })}
                        notes={entry.notes}
                        setNotes={(value) => updateAdditionalTraining(entry.id, { notes: value })}
                      />
                    )}
                  </div>
                );
              })}
              <button className="text-button small" type="button" onClick={addAnotherTraining}>
                <Plus size={14} aria-hidden /> Add another training type to this session
              </button>
            </>
          )}
        </>
      ) : null}

      {!editingLog && dogIds.length > 1 && additionalTraining.length === 0 && (
        <label className="quick-log-per-dog-toggle">
          <input type="checkbox" checked={perDogMode} onChange={(event) => setPerDogMode(event.target.checked)} />
          These differ per dog
        </label>
      )}

      {!perDogMode && (
        <QuickLogFieldsGroup
          spec={spec}
          visibleFields={visibleFields}
          showPrimary={kind !== "training"}
          selections={selections}
          setField={setField}
          setFieldValue={setFieldValue}
          rating={rating}
          setRating={setRating}
          notes={notes}
          setNotes={setNotes}
        />
      )}

      {perDogMode &&
        dogIds.map((dogId) => {
          const dog = dogs.items.find((entry) => entry.id === dogId);
          const entry = perDog[dogId] ?? { selections: {}, rating: undefined, notes: "" };
          const dogVisibleFields = spec.fields.filter((field) => quickLogFieldVisible(field, entry.selections));
          return (
            <div className="quick-log-per-dog" key={dogId}>
              <p className="eyebrow">{dog?.name ?? dogId}</p>
              <QuickLogFieldsGroup
                spec={spec}
                visibleFields={dogVisibleFields}
                showPrimary={kind !== "training"}
                selections={entry.selections}
                setField={(name, value) =>
                  updatePerDog(dogId, { selections: { ...entry.selections, [name]: entry.selections[name] === value ? null : value } })
                }
                setFieldValue={(name, value) => updatePerDog(dogId, { selections: { ...entry.selections, [name]: value } })}
                rating={entry.rating}
                setRating={(value) => updatePerDog(dogId, { rating: value })}
                notes={entry.notes}
                setNotes={(value) => updatePerDog(dogId, { notes: value })}
              />
            </div>
          );
        })}

      {/* Propose, then ask. Sits inline right above Save so it reads as the last thing
          to confirm, never as a modal you have to clear before you can carry on — and
          leaving it alone is a valid answer (see `itemId` in submit). */}
      {!attachTo && (candidates.length > 0 || slotAnswered) && (
        <div className="quick-log-slot">
          {slotAnswered && !changingSlot ? (
            <div className="row between">
              <p className="small">
                {slotChoice && chosenSlotTitle ? (
                  <>
                    Counts as <strong>{chosenSlotTitle}</strong>
                    {chosenSlot?.timeLabel ? ` (${chosenSlot.timeLabel})` : ""}.
                  </>
                ) : (
                  "Logging this on its own — nothing scheduled."
                )}
              </p>
              {candidates.length > 0 && (
                <button className="text-button" type="button" onClick={() => setChangingSlot(true)}>
                  Change
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="small">
                {candidates.length === 1 ? (
                  <>
                    Looks like this is <strong>{candidates[0].item.title}</strong>
                    {candidates[0].timeLabel ? ` (${candidates[0].timeLabel})` : ""}, which hasn't been completed yet. Is it?
                  </>
                ) : (
                  `Is this one of these scheduled ${spec.label.toLowerCase()} items?`
                )}
              </p>
              <div className="subtabs" role="group" aria-label="Which scheduled item is this?">
                {candidates.map((entry) => (
                  <button
                    key={entry.item.id}
                    type="button"
                    className={slotChoice === entry.item.id ? "active" : ""}
                    onClick={() => {
                      setSlotChoice(entry.item.id);
                      setChangingSlot(false);
                    }}
                  >
                    {candidates.length === 1 ? "Yes" : entry.timeLabel ? `${entry.item.title} · ${entry.timeLabel}` : entry.item.title}
                  </button>
                ))}
                <button
                  type="button"
                  className={slotChoice === null ? "active" : ""}
                  onClick={() => {
                    setSlotChoice(null);
                    setChangingSlot(false);
                  }}
                >
                  No, log separately
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        <button className="text-button" type="button" onClick={onClose} disabled={submitting}>
          Cancel
        </button>
        <button className="primary-button" type="button" onClick={submit} disabled={submitting}>
          {submitting ? "Saving…" : editingLog ? "Save changes" : `Log ${spec.label.toLowerCase()}`}
        </button>
      </div>
    </div>
  );
}

export function ItemDetailModal({
  task,
  date,
  onClose,
  onEdit,
}: {
  task: Item;
  date: string;
  onClose: () => void;
  /** Opens the item's edit form. Without this the detail modal is a dead end — you
   * can run the item but never change what it is. */
  onEdit?: (item: Item) => void;
}) {
  const {
    dogs,
    milestones,
    locations,
    people,
    getInstance,
    startTask,
    endTask,
    reopenTask,
    unstartTask,
    rescheduleTask,
    skipTask,
    delegateTask,
    deleteItem,
    setOccurrenceDogs,
  } = useStore();
  const { navigate, timezone } = useNavigation();
  const [activePanel, setActivePanel] = useState<
    null | "start" | "end" | "reopen" | "unstart" | "reschedule" | "skip" | "delegate" | "log" | "dogs"
  >(null);
  const [error, setError] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [dogsDraft, setDogsDraft] = useState<string[]>([]);
  // A plain, always-visible preview of the checklist — same role it plays on the
  // Dashboard's TaskCard: something to glance at and tick while deciding, not the
  // record of what happened. The real, scored checklist is still `checklistDraft`,
  // filled in at Finish time. Without this, seeing the checklist at all meant
  // starting the item first or opening Edit — which is the actual bug being fixed
  // here, not a missing feature.
  const [checkedPreview, setCheckedPreview] = useState<Record<string, boolean>>({});

  const instance = getInstance(task.id, date);
  const state = instance?.state ?? "not_started";
  // Guards every lifecycle confirm below against a slow network response +
  // an impatient re-tap creating a duplicate task_instance for the same slot.
  const [submitting, setSubmitting] = useState(false);

  // "Just today" doesn't touch the series — it edits this occurrence's own dog
  // list, defaulting to whatever's already in effect (an existing override, or
  // else the item's dogs) so re-opening the panel shows what's really active today.
  function openDogs() {
    setError(false);
    setActivePanel("dogs");
    setDogsDraft(instance?.dogIds ?? task.dogIds ?? []);
  }

  async function confirmDogs() {
    if (submitting) return;
    setSubmitting(true);
    setError(false);
    const ok = await setOccurrenceDogs(task, date, dogsDraft);
    setSubmitting(false);
    if (!ok) setError(true);
    else setActivePanel(null);
  }

  const involvedDogs = dogs.items.filter((dog) => (task.dogIds ?? []).includes(dog.id));
  const dogName = (id: string) => dogs.items.find((dog) => dog.id === id)?.name ?? id;
  const location = locations.find((loc) => loc.id === task.location);
  const relatedMilestone = task.relatedMilestoneId ? milestones.items.find((item) => item.id === task.relatedMilestoneId) : undefined;
  // Set = this item is one of the five things Quick log already captures properly, so
  // it gets that form instead of the generic text-and-fields panel.
  const quickLogKind = quickLogKindForCategory(task.category);

  const [startManual, setStartManual] = useState(false);
  const [startDate, setStartDate] = useState(date);
  const [startClock, setStartClock] = useState("12:00");
  const [startZone, setStartZone] = useState(timezone);

  function openStart() {
    setError(false);
    setActivePanel("start");
    setStartManual(false);
    setStartDate(date);
    setStartClock(new Date().toTimeString().slice(0, 5));
    setStartZone(timezone);
  }

  async function confirmStartNow() {
    if (submitting) return;
    setSubmitting(true);
    setError(false);
    const ok = await startTask(task, date, new Date().toISOString(), timezone);
    if (!ok) setError(true);
    else setActivePanel(null);
    setSubmitting(false);
  }

  async function confirmStartManual() {
    if (submitting) return;
    setSubmitting(true);
    setError(false);
    const iso = zonedTimeToUtcIso(startDate, startClock, startZone);
    const ok = await startTask(task, date, iso, startZone);
    if (!ok) setError(true);
    else setActivePanel(null);
    setSubmitting(false);
  }

  const [endManual, setEndManual] = useState(false);
  const [endDate, setEndDate] = useState(date);
  const [endClock, setEndClock] = useState("12:00");
  const [endZone, setEndZone] = useState(timezone);
  const [checklistDraft, setChecklistDraft] = useState<ChecklistItemValue[]>([]);
  const [ratingDraft, setRatingDraft] = useState<number | undefined>(undefined);
  const [ratingNotesDraft, setRatingNotesDraft] = useState("");

  function openEnd() {
    setError(false);
    setActivePanel("end");
    setEndManual(false);
    setEndDate(date);
    setEndClock(new Date().toTimeString().slice(0, 5));
    setEndZone(instance?.startTimeZone ?? timezone);
    setChecklistDraft(
      instance?.checklist && instance.checklist.length > 0 ? instance.checklist : buildDefaultChecklist(task, milestones.items),
    );
    setRatingDraft(instance?.rating);
    setRatingNotesDraft(instance?.ratingNotes ?? "");
  }

  async function finishEnd(endIso: string, endTz: string) {
    if (submitting || !instance) return;
    setSubmitting(true);
    setError(false);
    const ok = await endTask(instance.id, endIso, endTz, checklistDraft, ratingDraft, ratingNotesDraft.trim());
    if (!ok) setError(true);
    else setActivePanel(null);
    setSubmitting(false);
  }

  async function quickComplete(rating: number) {
    if (submitting) return;
    setSubmitting(true);
    setError(false);
    const nowIso = new Date().toISOString();
    const started = await startTask(task, date, nowIso, timezone);
    if (!started) {
      setError(true);
      setSubmitting(false);
      return;
    }
    const fresh = getInstance(task.id, date);
    if (!fresh) {
      setError(true);
      setSubmitting(false);
      return;
    }
    const ok = await endTask(fresh.id, nowIso, timezone, buildDefaultChecklist(task, milestones.items), rating);
    if (!ok) setError(true);
    setSubmitting(false);
  }

  const [reopenReason, setReopenReason] = useState("");

  function openReopen() {
    setError(false);
    setActivePanel("reopen");
    setReopenReason("");
  }

  async function confirmReopen() {
    if (submitting || !instance) return;
    if (!reopenReason.trim()) {
      setError(true);
      return;
    }
    setSubmitting(true);
    setError(false);
    const ok = await reopenTask(instance.id, reopenReason.trim());
    if (!ok) setError(true);
    else setActivePanel(null);
    setSubmitting(false);
  }

  function openUnstart() {
    setError(false);
    setActivePanel("unstart");
  }

  async function confirmUnstart() {
    if (submitting || !instance) return;
    setSubmitting(true);
    setError(false);
    const ok = await unstartTask(instance.id);
    if (!ok) setError(true);
    else setActivePanel(null);
    setSubmitting(false);
  }

  const [rescheduleReason, setRescheduleReason] = useState("");
  const [rescheduleDate, setRescheduleDate] = useState(date);
  const [rescheduleClock, setRescheduleClock] = useState("12:00");

  function openReschedule() {
    setError(false);
    setActivePanel("reschedule");
    setRescheduleReason("");
    setRescheduleDate(date);
    setRescheduleClock("12:00");
  }

  async function confirmReschedule() {
    if (submitting) return;
    if (!rescheduleReason.trim()) {
      setError(true);
      return;
    }
    setSubmitting(true);
    setError(false);
    const ok = await rescheduleTask(task, date, rescheduleDate, to12Hour(rescheduleClock), rescheduleReason.trim());
    if (!ok) setError(true);
    else {
      setActivePanel(null);
      onClose();
    }
    setSubmitting(false);
  }

  const [skipReason, setSkipReason] = useState("");

  function openSkip() {
    setError(false);
    setActivePanel("skip");
    setSkipReason("");
  }

  async function confirmSkip() {
    if (submitting) return;
    if (!skipReason.trim()) {
      setError(true);
      return;
    }
    setSubmitting(true);
    setError(false);
    const ok = await skipTask(task, date, skipReason.trim());
    if (!ok) setError(true);
    else {
      setActivePanel(null);
      onClose();
    }
    setSubmitting(false);
  }

  const [delegateTo, setDelegateTo] = useState("");

  function openDelegate() {
    setError(false);
    setActivePanel("delegate");
    setDelegateTo("");
  }

  async function confirmDelegate() {
    if (submitting) return;
    if (!delegateTo) {
      setError(true);
      return;
    }
    setSubmitting(true);
    setError(false);
    const fromId = instance?.assignedTo ?? task.assignedTo;
    const ok = await delegateTask(task, date, fromId, delegateTo);
    if (!ok) setError(true);
    else {
      setActivePanel(null);
      onClose();
    }
    setSubmitting(false);
  }

  if (deleteModalOpen) {
    return (
      <DeleteTaskModal
        task={task}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={(scope, note) => deleteItem(task, scope, date, note)}
        onDone={onClose}
      />
    );
  }

  const durationMinutes = itemDurationMinutes(task);

  return (
    <Modal title={task.title} onClose={onClose}>
      <div className="task-detail">
        <div className="task-detail-meta">
          <span className={`priority ${task.priority}`}>{task.priority}</span>
          <span>{task.category}</span>
          <span>
            {instance?.scheduledTime || task.startTime || "No set time"}
            {durationMinutes > 0 ? ` · ${durationMinutes} min` : ""}
          </span>
          {task.assignedTo && (
            <span>
              <PersonName id={instance?.assignedTo ?? task.assignedTo} />
            </span>
          )}
          {task.requiresCompletion && <span className={`state-tag ${state}`}>{itemStateLabels[state]}</span>}
          {task.requiresLog && <span className="capability-tag">Logs data</span>}
        </div>

        <div className="task-detail-dogs">
          <p className="eyebrow">Dogs involved</p>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {involvedDogs.map((dog) => (
              <button
                key={dog.id}
                type="button"
                className="dog-chip"
                onClick={() => {
                  onClose();
                  navigate("profile", { dogId: dog.id });
                }}
              >
                {dog.name} <ChevronRight size={12} aria-hidden />
              </button>
            ))}
            {involvedDogs.length === 0 && <span className="small">No dogs tagged</span>}
          </div>
          <p className="small">
            Formation: {task.formation ? formationLabels[task.formation] : "Not specified"}
            {location ? ` · Location: ${location.name}` : ""}
          </p>
          {location?.availability && <p className="small">{location.availability}</p>}
        </div>

        {task.notes && <p>{task.notes}</p>}

        {task.checklist.length > 0 && (
          <div className="task-detail-checklist">
            <p className="eyebrow">Checklist</p>
            <div className="checklist">
              {task.checklist.map((item) => (
                <label
                  key={`${item.dogId ?? "all"}-${item.itemName}`}
                  className={checkedPreview[item.itemName] ? "checked" : ""}
                >
                  <input
                    type="checkbox"
                    checked={!!checkedPreview[item.itemName]}
                    onChange={() => setCheckedPreview((prev) => ({ ...prev, [item.itemName]: !prev[item.itemName] }))}
                  />
                  {item.dogId && <em className="checklist-dog-tag">{dogName(item.dogId)}</em>}
                  {item.itemName}
                </label>
              ))}
            </div>
          </div>
        )}

        {relatedMilestone && (
          <div className="task-detail-milestone">
            <p className="eyebrow">Training focus</p>
            <div className="row between">
              <div>
                <strong>{relatedMilestone.title}</strong>
                <p className="small">
                  {/* Per dog — this item's dogs if it names any, otherwise everyone the
                      milestone covers. One blended number would describe neither. */}
                  {(task.dogIds && task.dogIds.length > 0 ? task.dogIds : relatedMilestone.dogIds)
                    .map((dogId) => {
                      const name = dogs.items.find((dog) => dog.id === dogId)?.name ?? "";
                      return `${name} ${milestoneProgress(relatedMilestone, dogId)}% · ${milestoneStatusFor(relatedMilestone, milestones.items, dogId)}`;
                    })
                    .join(" — ")}
                </p>
              </div>
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  onClose();
                  navigate("milestones", { milestoneId: relatedMilestone.id });
                }}
              >
                Full milestone <ChevronRight size={14} aria-hidden />
              </button>
            </div>
            <p className="small">{relatedMilestone.why}</p>
            {relatedMilestone.sources.length > 0 && (
              <div className="source-list">
                {relatedMilestone.sources.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                    {source.publisher}: {source.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <p className="form-error">That didn't save — check any required fields (and the browser console) and try again.</p>}

        {/* Logging is available regardless of completion state — a vet visit gets
            logged after the fact, and a routine can accumulate several entries.

            A mapped category offers logging even when `requiresLog` is off. For a potty
            break or a meal, recording what happened isn't an extra capability you opt
            into — it *is* how you say the thing happened, and the seeds ship those
            routines with the flag false. Unmapped categories still respect the toggle. */}
        {activePanel === null && (task.requiresLog || quickLogKind) && (
          <div className="task-lifecycle-actions">
            <button className="primary-button" type="button" onClick={() => setActivePanel("log")}>
              Log
            </button>
          </div>
        )}

        {activePanel === "log" &&
          (quickLogKind ? (
            <QuickLogForm
              date={date}
              initialKind={quickLogKind}
              initialDogIds={task.dogIds}
              // A training item usually already names the milestone it's for; making you
              // re-pick it in the form would be asking a question the item answered.
              initialTrainingType={task.checklistSourceMilestoneId ?? task.relatedMilestoneId}
              attachTo={{ itemId: task.id, occurrenceDate: date, itemTitle: task.title }}
              onClose={() => setActivePanel(null)}
            />
          ) : (
            <LogEntryPanel item={task} occurrenceDate={date} onClose={() => setActivePanel(null)} />
          ))}

        {activePanel === null && task.requiresCompletion && (state === "not_started" || state === "reassigned" || state === "rescheduled") && (
          <div className="task-lifecycle-actions">
            <button className="primary-button" type="button" onClick={openStart}>
              Start
            </button>
            <button className="text-button" type="button" onClick={openDelegate}>
              Ask someone else to complete this
            </button>
            <button className="text-button" type="button" onClick={openReschedule}>
              Reschedule
            </button>
            <button className="text-button" type="button" onClick={openSkip}>
              Skip
            </button>
          </div>
        )}

        {activePanel === null && task.requiresCompletion && state === "in_progress" && (
          <div className="task-lifecycle-actions">
            <p className="small">
              Started{" "}
              {instance?.startTime && instance.startTimeZone ? formatInZone(instance.startTime, instance.startTimeZone) : "—"}
            </p>
            <button className="primary-button" type="button" onClick={openEnd}>
              Finish
            </button>
            <button className="text-button" type="button" onClick={openReschedule}>
              Reschedule
            </button>
            <button className="text-button" type="button" onClick={openSkip}>
              Skip
            </button>
            <button className="text-button danger" type="button" onClick={openUnstart}>
              Mark not as started
            </button>
          </div>
        )}

        {state === "assigned_pending" && (
          <p className="small">
            Waiting for <PersonName id={instance?.assignedTo ?? task.assignedTo} /> to accept or decline.
          </p>
        )}

        {state === "completed" && instance && (
          <div className="task-lifecycle-summary">
            <p className="small">
              {instance.startTime && instance.startTimeZone ? formatInZone(instance.startTime, instance.startTimeZone) : "—"}
              {" → "}
              {instance.endTime && instance.endTimeZone ? formatInZone(instance.endTime, instance.endTimeZone) : "—"}
              {instance.rating ? ` · Rated ${instance.rating}/5` : ""}
            </p>
            {instance.ratingNotes && <p className="small">{instance.ratingNotes}</p>}
            {instance.milestoneAdvanced && <p className="small">Counted toward its linked milestone.</p>}
            <div className="checklist">
              {instance.checklist.map((item) => (
                <div key={`${item.dogId ?? "all"}-${item.itemName}`} className="checklist-summary-item">
                  {item.dogId && <em className="checklist-dog-tag">{dogName(item.dogId)}</em>}
                  <strong>{item.itemName}:</strong> {item.dataType === "boolean" ? (item.value ? "Yes" : "No") : String(item.value)}
                  {item.rating ? ` · ${item.rating}/5` : ""}
                  {item.notes ? ` — ${item.notes}` : ""}
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: 12 }}>
              <button className="text-button" type="button" onClick={openEnd}>
                Edit this completion
              </button>
              <button className="text-button danger" type="button" onClick={openReopen}>
                Mark as not done
              </button>
            </div>
          </div>
        )}

        {activePanel === "reopen" && (
          <div className="task-lifecycle-panel">
            <p className="small">
              This goes back to not started. The checklist and scores you recorded are kept, so finishing again picks up
              where you left off.
              {instance?.milestoneAdvanced ? " The milestone progress it counted for will be rolled back." : ""}
            </p>
            <label>
              Why? (required)
              <textarea rows={2} value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} />
            </label>
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmReopen} disabled={submitting}>
                Confirm
              </button>
            </div>
          </div>
        )}

        {activePanel === "unstart" && (
          <div className="task-lifecycle-panel">
            <p className="small">This goes back to not started. The start time you set will be cleared.</p>
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmUnstart} disabled={submitting}>
                Confirm
              </button>
            </div>
          </div>
        )}

        {state === "skipped" && instance && (
          <p className="small">Skipped — {instance.history.filter((entry) => entry.type === "skip").slice(-1)[0]?.reason}</p>
        )}

        {activePanel === "start" && (
          <div className="task-lifecycle-panel">
            {!startManual ? (
              <>
                <p>Is now the correct time this task started?</p>
                <div className="form-actions">
                  <button className="text-button" type="button" onClick={() => setStartManual(true)} disabled={submitting}>
                    No, pick a time
                  </button>
                  <button className="primary-button" type="button" onClick={confirmStartNow} disabled={submitting}>
                    Yes, starting now
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="form-grid">
                  <label>
                    Start date
                    <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                  </label>
                  <label>
                    Start time
                    <input type="time" value={startClock} onChange={(event) => setStartClock(event.target.value)} />
                  </label>
                  <label>
                    Time zone
                    <TimezonePicker value={startZone} onChange={setStartZone} />
                  </label>
                </div>
                <div className="form-actions">
                  <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                    Cancel
                  </button>
                  <button className="primary-button" type="button" onClick={confirmStartManual}>
                    Confirm start
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {activePanel === "end" && (
          <div className="task-lifecycle-panel">
            {!endManual ? (
              <>
                <p>Is now the correct time this task ended?</p>
                <div className="form-actions">
                  <button className="text-button" type="button" onClick={() => setEndManual(true)} disabled={submitting}>
                    No, pick a time
                  </button>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => finishEnd(new Date().toISOString(), timezone)}
                    disabled={submitting}
                  >
                    Yes, ending now
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="form-grid">
                  <label>
                    End date
                    <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
                  </label>
                  <label>
                    End time
                    <input type="time" value={endClock} onChange={(event) => setEndClock(event.target.value)} />
                  </label>
                  <label>
                    Time zone
                    <TimezonePicker value={endZone} onChange={setEndZone} />
                  </label>
                </div>
                <div className="form-actions">
                  <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                    Cancel
                  </button>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => finishEnd(zonedTimeToUtcIso(endDate, endClock, endZone), endZone)}
                    disabled={submitting}
                  >
                    Confirm end
                  </button>
                </div>
              </>
            )}

            <p className="eyebrow" style={{ marginTop: 12 }}>
              Checklist review
            </p>
            {/* Grouped by dog when any step is dog-specific, so a session running
                different work for each dog reads as two short lists rather than one
                interleaved one. Falls back to a single unlabelled list otherwise. */}
            {groupChecklistByDog(checklistDraft).map((group) => (
              <div className="checklist-editor-list" key={group.dogId ?? "all"}>
                {group.dogId && <p className="checklist-dog-heading">{dogName(group.dogId)}</p>}
                {group.rows.map((row) => {
                  const index = checklistDraft.indexOf(row);
                  return (
                    <ChecklistItemEditor
                      key={`${row.dogId ?? "all"}-${row.itemName}`}
                      item={row}
                      onChange={(next) => setChecklistDraft((prev) => prev.map((existing, i) => (i === index ? next : existing)))}
                    />
                  );
                })}
              </div>
            ))}

            <p className="eyebrow" style={{ marginTop: 12 }}>
              Overall — how did the whole thing go?
            </p>
            <div className="rating-row">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  key={rating}
                  type="button"
                  className={ratingDraft === rating ? "selected" : ""}
                  onClick={() => setRatingDraft(rating)}
                >
                  {rating}
                </button>
              ))}
            </div>
            <label>
              Overall notes
              <textarea
                rows={2}
                value={ratingNotesDraft}
                onChange={(event) => setRatingNotesDraft(event.target.value)}
                placeholder="Anything worth remembering about the session as a whole"
              />
            </label>
          </div>
        )}

        {activePanel === "reschedule" && (
          <div className="task-lifecycle-panel">
            <label>
              Reason (required)
              <textarea rows={2} value={rescheduleReason} onChange={(event) => setRescheduleReason(event.target.value)} />
            </label>
            <div className="form-grid">
              <label>
                New date
                <input type="date" value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} />
              </label>
              <label>
                New time
                <input type="time" value={rescheduleClock} onChange={(event) => setRescheduleClock(event.target.value)} />
              </label>
            </div>
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmReschedule} disabled={submitting}>
                Confirm reschedule
              </button>
            </div>
          </div>
        )}

        {activePanel === "skip" && (
          <div className="task-lifecycle-panel">
            <label>
              Reason (required)
              <textarea rows={2} value={skipReason} onChange={(event) => setSkipReason(event.target.value)} />
            </label>
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmSkip} disabled={submitting}>
                Confirm skip
              </button>
            </div>
          </div>
        )}

        {activePanel === "delegate" && (
          <div className="task-lifecycle-panel">
            <label>
              Ask
              <select value={delegateTo} onChange={(event) => setDelegateTo(event.target.value)}>
                <option value="">Select a person…</option>
                {people.items
                  .filter((person) => person.id !== (instance?.assignedTo ?? task.assignedTo))
                  .map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmDelegate} disabled={submitting}>
                Send request
              </button>
            </div>
          </div>
        )}

        {/* Quick-complete only survives for items with nothing to work through.
            Once an item has a checklist, skipping straight to a score would bypass
            the per-row scores and notes that are now the point (backlog item 11). */}
        {activePanel === null &&
          task.requiresCompletion &&
          resolveChecklistDefs(task, milestones.items).length === 0 &&
          (state === "not_started" || state === "in_progress") && (
            <div className="rating-row" aria-label={`Quick-complete ${task.title}`} style={{ marginTop: 12 }}>
              <span className="small" style={{ marginRight: 8 }}>
                Quick complete:
              </span>
              {[1, 2, 3, 4, 5].map((rating) => (
                <button key={rating} type="button" onClick={() => quickComplete(rating)} disabled={submitting}>
                  {rating}
                </button>
              ))}
            </div>
          )}

        {activePanel === null && (
          <div className="row" style={{ marginTop: 12, gap: 12 }}>
            {onEdit && (
              <button className="text-button" type="button" onClick={() => onEdit(task)}>
                Edit item
              </button>
            )}
            {(task.dogIds ?? []).length > 0 && (
              <button className="text-button" type="button" onClick={openDogs}>
                Edit dogs for today
              </button>
            )}
            <button className="text-button danger" type="button" onClick={() => setDeleteModalOpen(true)}>
              Delete
            </button>
          </div>
        )}

        {activePanel === "dogs" && (
          <div className="form-field" style={{ marginTop: 12 }}>
            <p className="eyebrow">Dogs for today</p>
            <p className="small">Doesn't change the routine — just which dogs this occurrence needs today.</p>
            <div className="subtabs" role="group" aria-label="Dogs for today">
              {involvedDogs.map((dog) => (
                <button
                  key={dog.id}
                  type="button"
                  className={dogsDraft.includes(dog.id) ? "active" : ""}
                  onClick={() =>
                    setDogsDraft((prev) => (prev.includes(dog.id) ? prev.filter((id) => id !== dog.id) : [...prev, dog.id]))
                  }
                >
                  {dog.name}
                </button>
              ))}
            </div>
            {error && <p className="form-error">That didn't save — check the browser console and try again.</p>}
            <div className="form-actions">
              <button className="text-button" type="button" onClick={() => setActivePanel(null)}>
                Cancel
              </button>
              <button className="primary-button" type="button" onClick={confirmDogs} disabled={submitting}>
                Save
              </button>
            </div>
          </div>
        )}

        {instance && instance.history.length > 0 && (
          <div className="task-history">
            <p className="eyebrow">History</p>
            <ul>
              {instance.history
                .slice()
                .reverse()
                .map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.type}</strong> — {new Date(entry.timestamp).toLocaleString()}
                    {entry.reason ? `: ${entry.reason}` : ""}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}

function DeleteTaskModal({
  task,
  onCancel,
  onConfirm,
  onDone,
}: {
  task: Item;
  onCancel: () => void;
  onConfirm: (scope: ItemDeletionScope, note: string) => Promise<boolean>;
  onDone: () => void;
}) {
  const [scope, setScope] = useState<ItemDeletionScope>("instance");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleted, setDeleted] = useState(false);

  async function confirm() {
    if (!note.trim()) {
      setNoteError(true);
      return;
    }
    setSubmitting(true);
    setSaveError(false);
    const ok = await onConfirm(scope, note.trim());
    setSubmitting(false);
    if (ok) setDeleted(true);
    else setSaveError(true);
  }

  if (deleted) {
    return (
      <Modal title="Task deleted" onClose={onDone}>
        <p className="form-success">
          {scope === "instance" ? `Today's "${task.title}" was skipped.` : `"${task.title}" was removed from the routine.`}
        </p>
        <div className="form-actions">
          <button className="primary-button" type="button" onClick={onDone}>
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Delete "${task.title}"`} onClose={onCancel}>
      <div className="subtabs" role="radiogroup" aria-label="What to delete" style={{ marginBottom: 12 }}>
        <button type="button" className={scope === "instance" ? "active" : ""} onClick={() => setScope("instance")}>
          Just today
        </button>
        <button type="button" className={scope === "series" ? "active" : ""} onClick={() => setScope("series")}>
          Remove from the routine entirely
        </button>
      </div>
      <label>
        Why is this being deleted? (required)
        <textarea
          rows={2}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setNoteError(false);
          }}
        />
        {noteError && <small className="form-error">A note is required to delete a task.</small>}
      </label>
      {saveError && <p className="form-error">That didn't save — check the browser console and try again.</p>}
      <div className="form-actions">
        <button className="text-button" type="button" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button className="primary-button" type="button" onClick={confirm} disabled={submitting}>
          {submitting ? "Deleting…" : "Delete"}
        </button>
      </div>
    </Modal>
  );
}

export function WhyUnlocked({ milestone, allMilestones, dogId }: { milestone: Milestone; allMilestones: Milestone[]; dogId: string }) {
  const deps = resolveDependencies(milestone, allMilestones, dogId);
  if (deps.length === 0) {
    return <p className="why-line">No prerequisites — ready whenever the household is.</p>;
  }
  return (
    <ul className="why-list">
      {deps.map((dep) => (
        <li key={dep.id} className={dep.met ? "met" : "unmet"}>
          {dep.met ? <Check size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
          <span>{dep.title}</span>
          {!dep.met && <small>{dep.progress}% there</small>}
        </li>
      ))}
    </ul>
  );
}

/** A milestone as it stands for one dog. `dogId` is required rather than optional
 * because there is no honest dog-less answer any more: status, progress, which
 * prerequisites are met and whether a step is done all differ per dog. */
export function MilestoneCard({
  milestone,
  dogId,
  defaultCollapsed,
  onQuickLog,
}: {
  milestone: Milestone;
  dogId: string;
  /** Training page defaults every card to collapsed so the list of milestones for a
   * track fits on screen without scrolling past detail nobody asked to see yet. Other
   * callers (the Milestones roadmap) leave this unset and get the old always-open card. */
  defaultCollapsed?: boolean;
  /** Opens the full Quick log form pre-scoped to this milestone. Called with a step
   * title from the per-step button, so that step arrives ticked. This replaced a
   * fire-and-forget +1 that wrote no log entry: step progress is now always backed by a
   * real session with a rating, a time, notes and an undo. */
  onQuickLog?: (stepTitle?: string) => void;
}) {
  const { milestones, dogs, itemLogs } = useStore();
  const [collapsed, setCollapsed] = useState(defaultCollapsed ?? false);
  const progress = milestoneProgress(milestone, dogId);
  const effectiveStatus = milestoneStatusFor(milestone, milestones.items, dogId);
  const dogName = dogs.items.find((dog) => dog.id === dogId)?.name ?? "";
  // Everyone else on this milestone, so you can see where the other dog sits without
  // switching the whole page over to them.
  const otherDogs = milestone.dogIds.filter((id) => id !== dogId);
  const doneSteps = milestone.steps.filter((step) => stepGatePassed(step, dogId)).length;
  // Not transitive — just "this was one of theirs" — so the label reads "also needed
  // for", never "unlocks", in case the other side has more than one prerequisite.
  const dependents = directDependents(milestone, milestones.items);
  return (
    <article className="milestone-card">
      <div className="row between">
        <div>
          <p className="eyebrow">{milestone.track}</p>
          <h3>{milestone.title}</h3>
        </div>
        <div className="milestone-card-actions">
          {onQuickLog && (
            <button
              className="icon-button small"
              type="button"
              aria-label={`Quick log a session for ${milestone.title}`}
              onClick={() => onQuickLog()}
            >
              <GraduationCap size={14} aria-hidden />
            </button>
          )}
          <span className={`status ${effectiveStatus}`}>
            {effectiveStatus === "locked" && <Lock size={14} aria-hidden />}
            {effectiveStatus}
          </span>
        </div>
      </div>
      <ProgressBar value={progress} />
      {otherDogs.length > 0 && (
        <p className="milestone-other-dogs">
          {dogName} {progress}%
          {otherDogs.map((id) => {
            const other = dogs.items.find((dog) => dog.id === id);
            if (!other) return null;
            return (
              <span key={id}>
                {" · "}
                {other.name} {milestoneProgress(milestone, id)}%
              </span>
            );
          })}
        </p>
      )}
      {collapsed ? (
        <p className="milestone-card-summary small">
          {doneSteps}/{milestone.steps.length} steps mastered
        </p>
      ) : (
        <>
          <p className="eyebrow">Why isn't this unlocked?</p>
          <WhyUnlocked milestone={milestone} allMilestones={milestones.items} dogId={dogId} />
          {dependents.length > 0 && (
            <p className="small milestone-dependents">Also needed for: {dependents.map((entry) => entry.title).join(", ")}</p>
          )}
          <p>{milestone.why}</p>
          <div className="steps">
            {milestone.steps.map((step) => {
              const passed = stepGatePassed(step, dogId);
              const practice = stepPracticeStats(itemLogs.items, milestone.id, step, dogId);
              return (
                <div className="step" key={step.title}>
                  <span className={passed ? "dot done" : "dot"} />
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.successCriteria}</p>
                    {/* Times practiced / latest / average, not a fixed session count —
                        the count alone never said whether it was ready to advance;
                        whether a trainer confirmed the criteria (the dot) is what does. */}
                    <p className={`step-practice-tile ${passed ? "passed" : ""}`}>
                      {practice.timesPracticed > 0
                        ? `Practiced ${practice.timesPracticed}× · latest ${practice.latestRating ?? "—"}/5 · avg ${practice.averageRating ?? "—"}/5`
                        : "Not practiced yet"}
                      {passed && " · Passed"}
                    </p>
                  </div>
                  {onQuickLog && (
                    <button
                      className="icon-button small"
                      type="button"
                      aria-label={`Log a session for ${step.title} for ${dogName}`}
                      onClick={() => onQuickLog(step.title)}
                    >
                      <GraduationCap size={14} aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="source-list">
            {milestone.sources.map((source) => (
              <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                {source.publisher}: {source.title}
              </a>
            ))}
          </div>
        </>
      )}
      <button
        className="text-button small milestone-card-toggle"
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((prev) => !prev)}
      >
        {collapsed ? "Details" : "Collapse"}
        <ChevronDown size={14} aria-hidden className={collapsed ? "" : "rotated"} />
      </button>
    </article>
  );
}

export function DogProfile({ dog, onEdit, onDelete }: { dog: Dog; onEdit?: (dog: Dog) => void; onDelete?: (dog: Dog) => void }) {
  const { items } = useStore();
  const upcomingHealth = items.items.filter((entry) => isHealthItem(entry) && (entry.dogIds ?? []).includes(dog.id));
  const mastered = dog.masteredCommands.length ? dog.masteredCommands.join(", ") : "None yet";
  return (
    <article className="dog-card">
      <img src={dog.photo} alt="" />
      <div>
        <div className="row between">
          <p className="eyebrow">{dog.status}</p>
          <div className="row" style={{ gap: 8 }}>
            {onEdit && (
              <button className="text-button" type="button" onClick={() => onEdit(dog)}>
                Edit
              </button>
            )}
            {onDelete && (
              <button className="text-button" type="button" onClick={() => onDelete(dog)}>
                Remove
              </button>
            )}
          </div>
        </div>
        <h3>{dog.name}</h3>
        <p>
          {dog.breed} · {dog.weight} lb
        </p>
        <div className="profile-facts">
          <span>Sex: {dog.sex}</span>
          <span>Expected adult: {dog.expectedAdultWeight} lb</span>
          <span>Microchip: {dog.microchip}</span>
          <span>Vet: {dog.veterinarian}</span>
          <span>Insurance: {dog.insurance}</span>
          <span>Breeder: {dog.breeder}</span>
        </div>
        <div className="trait-grid">
          {[
            ["Confidence", dog.confidence],
            ["Energy", dog.energy],
            ["Dog social", dog.dogFriendliness],
            ["Noise comfort", 100 - dog.noiseSensitivity],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <ProgressBar value={Number(value)} />
            </div>
          ))}
        </div>
        <p>{dog.healthSummary}</p>
        <div className="profile-columns">
          <div>
            <strong>Health</strong>
            <ul>
              {dog.medicalHistory.map((item) => (
                <li key={item}>{item}</li>
              ))}
              {upcomingHealth.map((event) => (
                <li key={event.id}>{event.title}</li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Medications, supplements & injections</strong>
            <ul>
              {(dog.medicationEntries ?? []).length === 0 && <li>None logged</li>}
              {(dog.medicationEntries ?? []).map((entry) => (
                <li key={entry.id}>
                  <span className={`priority ${entry.kind === "medication" ? "essential" : entry.kind === "injection" ? "essential" : "optional"}`}>
                    {entry.kind}
                  </span>{" "}
                  {entry.name} — {entry.dosage}, {entry.frequency}
                  {entry.notes ? ` (${entry.notes})` : ""}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Weight history</strong>
            <ul>
              {dog.weightHistory.map((entry) => (
                <li key={entry.date}>
                  {entry.date}: {entry.pounds} lb
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="small">Rewards: {dog.favoriteRewards.join(", ")}</p>
        <p className="small">Toys: {dog.favoriteToys.join(", ")}</p>
        <p className="small">Commands: {mastered}</p>
        <p className="small">Exercise: {dog.exerciseNeed}</p>
      </div>
    </article>
  );
}

export function HumanProfile({ person }: { person: Person }) {
  const { items } = useStore();
  const assignedTasks = items.items.filter((entry) => entry.requiresCompletion && entry.assignedTo === person.id);
  return (
    <article className="human-card">
      <span style={{ background: person.color }} />
      <div>
        <p className="eyebrow">Human</p>
        <h3>{person.name}</h3>
        <p>{assignedTasks.length} items assigned</p>
        <div className="assigned-list">
          {assignedTasks.map((entry) => (
            <small key={entry.id}>
              {entry.startTime ?? "—"} · {entry.title}
            </small>
          ))}
        </div>
      </div>
    </article>
  );
}

export function Sparkline({ values, width = 220, height = 56 }: { values: number[]; width?: number; height?: number }) {
  if (values.length === 0) return <svg width={width} height={height} aria-hidden />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values.map((value, index) => `${index * step},${height - ((value - min) / range) * height}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Trend across ${values.length} points`}>
      <polyline points={points} fill="none" stroke="var(--teal)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const CHART_COLORS = ["var(--green)", "var(--teal)", "var(--gold)", "var(--coral)", "var(--blue)", "var(--muted)"];

/** A distribution as a ring instead of a stack of bars — the same information a
 * `ProgressBar` list gives, in a fraction of the vertical space once there are four
 * or five options to show (stool consistency, urine colour, appetite...). Same
 * hand-rolled-SVG, CSS-variable-color approach every other chart here uses. */
export function DonutChart({ rows, size = 96, thickness = 15 }: { rows: { label: string; count: number }[]; size?: number; thickness?: number }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let drawn = 0;
  const present = rows.filter((row) => row.count > 0);
  return (
    <div className="donut-chart">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={present.map((row) => `${row.label}: ${row.count}`).join(", ")}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {total === 0 ? (
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={thickness} />
          ) : (
            present.map((row, index) => {
              const dash = (row.count / total) * circumference;
              const el = (
                <circle
                  key={row.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-drawn}
                  strokeLinecap={present.length > 1 ? "butt" : "round"}
                />
              );
              drawn += dash;
              return el;
            })
          )}
        </g>
        <text x={size / 2} y={size / 2} textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.16} fill="var(--ink)">
          {total || ""}
        </text>
      </svg>
      <ul className="donut-legend">
        {present.map((row, index) => (
          <li key={row.label}>
            <span className="donut-swatch" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} aria-hidden />
            {row.label} <span className="small">({row.count})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A count per time-of-day bucket as vertical bars on a shared baseline — the same
 * `timeOfDayHistogram` data the old horizontal-bar list showed, laid out so the
 * shape across the day (morning cluster vs. evening cluster) reads in one glance
 * instead of requiring a top-to-bottom comparison of six separate bar lengths. */
export function TimeOfDayChart({
  buckets,
  width = 300,
  height = 100,
}: {
  buckets: { label: string; count: number }[];
  width?: number;
  height?: number;
}) {
  const max = Math.max(...buckets.map((bucket) => bucket.count), 1);
  const barWidth = width / buckets.length;
  const axisY = height - 16;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={buckets.map((bucket) => `${bucket.label}: ${bucket.count}`).join(", ")}>
      <line x1={0} y1={axisY} x2={width} y2={axisY} stroke="var(--line)" />
      {buckets.map((bucket, index) => {
        const barHeight = bucket.count === 0 ? 0 : Math.max(3, (bucket.count / max) * (axisY - 14));
        const x = index * barWidth;
        return (
          <g key={bucket.label}>
            {bucket.count > 0 && (
              <text x={x + barWidth / 2} y={axisY - barHeight - 4} textAnchor="middle" fontSize={9} fill="var(--muted)">
                {bucket.count}
              </text>
            )}
            <rect x={x + barWidth * 0.18} y={axisY - barHeight} width={barWidth * 0.64} height={barHeight} rx={3} fill="var(--teal)" />
            <text x={x + barWidth / 2} y={height - 3} textAnchor="middle" fontSize={8} fill="var(--muted)">
              {bucket.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** One day's sleep as a shape instead of two numbers — a shaded block per logged
 * down→wake segment across a plain 24-hour bar, so "when does she go down, when does
 * she wake up" is something you see at a glance across a week of rows. Same hand-
 * rolled-SVG, CSS-variable-color approach `Sparkline` uses; this app has no charting
 * library on purpose. */
export function DayTimeline({
  segments,
  width = 260,
  height = 20,
}: {
  segments: { startAt: string; endAt: string }[];
  width?: number;
  height?: number;
}) {
  const hourWidth = width / 24;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={segments.length === 0 ? "No sleep logged" : `${segments.length} sleep segment${segments.length === 1 ? "" : "s"}`}
    >
      <rect x={0} y={0} width={width} height={height} fill="var(--paper)" stroke="var(--line)" />
      {segments.map((segment, index) => {
        const start = new Date(segment.startAt);
        const startHour = start.getHours() + start.getMinutes() / 60;
        const end = new Date(segment.endAt);
        // Attributed whole to the day it started (see `napStats`) — clip the bar at
        // the row's right edge for a wake that lands the next calendar day, rather
        // than compute an end hour past 24 and draw off the row.
        const endHour = end.toDateString() === start.toDateString() ? end.getHours() + end.getMinutes() / 60 : 24;
        return (
          <rect
            key={index}
            x={startHour * hourWidth}
            y={2}
            width={Math.max(2, (endHour - startHour) * hourWidth)}
            height={height - 4}
            rx={3}
            fill="var(--teal)"
          />
        );
      })}
    </svg>
  );
}
