// The attendance rule: 2 of the last 4 Nights up, two windows below for down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { committedSuggestions, stageSuggestions, weekOf, type RulePerson, type WeekPerson } from "../src/lib/stageRules.ts";

const NIGHTS = ["2026-11-28", "2026-11-21", "2026-11-14", "2026-11-07", "2026-10-31", "2026-10-24", "2026-10-17", "2026-10-10"];

const person = (p: Partial<RulePerson>): RulePerson => ({
  id: "a", stage: "Crowd", rested: false, held: false, nights: [], lastChange: null, lastManualChange: null, ...p,
});
const run = (p: Partial<RulePerson>, nights = NIGHTS) => stageSuggestions(nights, [person(p)]);

test("two of the last four moves Crowd or Campus up to Community", () => {
  assert.deepEqual(run({ nights: ["2026-11-28", "2026-11-07"] }).up, [{ id: "a", from: "Crowd", to: "Community", came: 2 }]);
  assert.equal(run({ stage: "Campus", nights: ["2026-11-21", "2026-11-14"] }).up.length, 1);
  assert.equal(run({ nights: ["2026-11-28", "2026-10-31"] }).up.length, 0); // one in the window
});

test("down needs two whole windows below the line", () => {
  assert.deepEqual(run({ stage: "Community", nights: ["2026-11-28"] }).down, [{ id: "a", from: "Community", to: "Crowd", came: 1 }]);
  assert.equal(run({ stage: "Community", nights: ["2026-10-31", "2026-10-24"] }).down.length, 0); // fine last window
  assert.equal(run({ stage: "Community" }, NIGHTS.slice(0, 7)).down.length, 0); // not enough history
});

test("rested and held people, and other stages, are never moved", () => {
  const came = ["2026-11-28", "2026-11-21"];
  assert.equal(run({ nights: came, rested: true }).up.length, 0);
  assert.equal(run({ nights: came, held: true }).up.length, 0);
  assert.equal(run({ stage: "Core" }).down.length, 0);
  assert.equal(run({ stage: "Committed" }).down.length, 0);
});

test("a move made by hand inside the window stands", () => {
  const came = ["2026-11-28", "2026-11-21"];
  assert.equal(run({ nights: came, lastManualChange: "2026-11-09" }).up.length, 0);
  assert.equal(run({ nights: came, lastManualChange: "2026-11-01" }).up.length, 1); // older than the window
  assert.equal(run({ stage: "Community", lastChange: "2026-10-20" }).down.length, 0);
});

// ── Committed -> Community: weeks (Sunday start) with a Hangout or midweek event ──
const WEEKS = ["2027-03-14", "2027-03-07", "2027-02-28", "2027-02-21", "2027-02-14", "2027-02-07", "2027-01-31", "2027-01-24"];
const weekPerson = (p: Partial<WeekPerson>): WeekPerson => ({
  id: "a", stage: "Committed", rested: false, held: false, weeks: [], lastChange: null, lastManualChange: null, ...p,
});
const runC = (p: Partial<WeekPerson>, weeks = WEEKS) => committedSuggestions(weeks, [weekPerson(p)]);

test("weekOf gives the Sunday that starts the week", () => {
  assert.equal(weekOf("2027-03-14"), "2027-03-14"); // a Sunday
  assert.equal(weekOf("2027-03-17"), "2027-03-14"); // a Wednesday
  assert.equal(weekOf("2027-03-20"), "2027-03-14"); // the Saturday
  assert.equal(weekOf("2027-03-21"), "2027-03-21");
});

test("Committed goes back to Community only after two whole windows below the line", () => {
  assert.deepEqual(runC({ weeks: ["2027-03-14"] }), [{ id: "a", from: "Committed", to: "Community", came: 1 }]);
  assert.equal(runC({ weeks: ["2027-03-14", "2027-03-07"] }).length, 0); // 2 of the last 4: fine
  assert.equal(runC({ weeks: ["2027-02-07", "2027-01-31"] }).length, 0); // fine in the window before
  assert.equal(runC({}, WEEKS.slice(0, 7)).length, 0); // not enough weeks held to judge
});

test("the Committed rule leaves everyone else, rested, held and hand-moved people alone", () => {
  assert.equal(runC({ stage: "Community" }).length, 0);
  assert.equal(runC({ stage: "Core" }).length, 0);
  assert.equal(runC({ rested: true }).length, 0);
  assert.equal(runC({ held: true }).length, 0);
  assert.equal(runC({ lastChange: "2027-02-10" }).length, 0); // moved into Committed inside the window
  assert.equal(runC({ lastChange: "2026-12-24" }).length, 1); // long before it
});
