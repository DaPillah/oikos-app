// The attendance rule that moves people between stages.
// Pure: no database, no clock. The app feeds it Night sign-ins and Hangout attendance.
//
//   Up:   Campus or Crowd -> Community at 2 or more of the last 4 Nights held.
//   Down: Community -> Crowd under 2 in those 4 AND in the 4 before them.
//   Down: Committed -> Community under 2 of the last 4 WEEKS in which a Bible
//         Hangout or a midweek event was held, AND under 2 in the 4 weeks before.
//
// Each of the three can be switched to automatic on its own, and all are OFF
// until a pastor turns them on. The door misses people, so a move back always
// needs two whole windows below the line, and a person moved by hand is left alone.

export const WINDOW = 4;
export const NEEDED = 2;
export const HOLD_TAG = "stage hold";

export type RulePerson = {
  id: string;
  stage: string;
  rested: boolean;
  held: boolean;
  nights: string[]; // YYYY-MM-DD of Nights signed in
  lastChange: string | null; // YYYY-MM-DD of the latest stage change by anyone
  lastManualChange: string | null; // ... by a person, not the app
};

export type StageSuggestion = { id: string; from: string; to: "Community" | "Crowd"; came: number };

// Midweek events count toward Committed. They are found by the start of the event
// slug, so name them that way when creating them (living-room-2027-02-03,
// worship-night-..., open-table-...). Bible Hangouts come from Hangout attendance.
export const MIDWEEK_PREFIXES = ["living-room", "worship-night", "open-table"];

/** The Sunday that starts the week (Sun to Sat) holding this YYYY-MM-DD date. */
export function weekOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

export type WeekPerson = Omit<RulePerson, "nights"> & { weeks: string[] }; // weeks attended, as week starts

/**
 * Committed -> Community. `heldWeeks` is newest first: every week in which any
 * Hangout or midweek event was held. A week counts once, however many a person goes to.
 */
export function committedSuggestions(heldWeeks: string[], people: WeekPerson[]): StageSuggestion[] {
  const recent = heldWeeks.slice(0, WINDOW);
  const before = heldWeeks.slice(WINDOW, WINDOW * 2);
  const out: StageSuggestion[] = [];
  if (before.length < WINDOW) return out; // not enough history to judge
  for (const p of people) {
    if (p.stage !== "Committed" || p.rested || p.held) continue;
    const weeks = new Set(p.weeks);
    const came = recent.filter((w) => weeks.has(w)).length;
    const cameBefore = before.filter((w) => weeks.has(w)).length;
    const changed = p.lastChange !== null && p.lastChange >= before[before.length - 1];
    if (came < NEEDED && cameBefore < NEEDED && !changed) out.push({ id: p.id, from: "Committed", to: "Community", came });
  }
  return out;
}

/** `heldNights` is newest first: every Night anyone signed in to. */
export function stageSuggestions(
  heldNights: string[],
  people: RulePerson[],
): { up: StageSuggestion[]; down: StageSuggestion[] } {
  const recent = heldNights.slice(0, WINDOW);
  const before = heldNights.slice(WINDOW, WINDOW * 2);
  const up: StageSuggestion[] = [];
  const down: StageSuggestion[] = [];
  for (const p of people) {
    if (p.rested || p.held) continue;
    const nights = new Set(p.nights);
    const came = recent.filter((n) => nights.has(n)).length;
    if (p.stage === "Campus" || p.stage === "Crowd") {
      // Never undo what a person did by hand inside the window.
      const byHand = p.lastManualChange !== null && p.lastManualChange >= recent[recent.length - 1];
      if (came >= NEEDED && !byHand) up.push({ id: p.id, from: p.stage, to: "Community", came });
    } else if (p.stage === "Community" && before.length === WINDOW) {
      const cameBefore = before.filter((n) => nights.has(n)).length;
      const changed = p.lastChange !== null && p.lastChange >= before[before.length - 1];
      if (came < NEEDED && cameBefore < NEEDED && !changed) down.push({ id: p.id, from: p.stage, to: "Crowd", came });
    }
  }
  return { up, down };
}
