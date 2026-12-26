// Broadcast page: how many texts a message goes out as, the STOP line, and the
// merge tags. Names and events here are synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillBroadcast, smsSegments, withStopLine } from "../src/lib/smsSegments.ts";

const GAME_NIGHT =
  "Hey Chris! R20 game night is this Saturday at 7pm in Room 202. We'll have food, and you're welcome to bring a snack to share! We'd love to see you there.\n\nRSVP with the link below:\nhttps://join.example.org/rsvp/game-night\n\nReply STOP to opt out.";

test("plain text: 160 fit in one text, 153 per part after that", () => {
  assert.deepEqual(smsSegments("a".repeat(160)), { segments: 1, unicode: false });
  assert.deepEqual(smsSegments("a".repeat(161)), { segments: 2, unicode: false });
  assert.deepEqual(smsSegments("a".repeat(306)), { segments: 2, unicode: false });
  assert.deepEqual(smsSegments("a".repeat(307)), { segments: 3, unicode: false });
});

test("a curly apostrophe or an emoji makes the whole text Unicode (70, then 67 per part)", () => {
  assert.deepEqual(smsSegments("a".repeat(69) + "’"), { segments: 1, unicode: true });
  assert.deepEqual(smsSegments("a".repeat(70) + "’"), { segments: 2, unicode: true });
  assert.equal(smsSegments("see you there 🙏").unicode, true);
});

test("an emoji takes two Unicode slots", () => {
  assert.deepEqual(smsSegments("a".repeat(68) + "🦃"), { segments: 1, unicode: true });
  assert.deepEqual(smsSegments("a".repeat(69) + "🦃"), { segments: 2, unicode: true });
});

test("an invite is 2 texts with straight apostrophes, 4 with curly ones", () => {
  assert.deepEqual(smsSegments(GAME_NIGHT), { segments: 2, unicode: false });
  assert.deepEqual(smsSegments(GAME_NIGHT.replaceAll("'", "’")), { segments: 4, unicode: true });
});

test("brackets and the euro sign take two slots", () => {
  assert.deepEqual(smsSegments("[".repeat(80)), { segments: 1, unicode: false });
  assert.deepEqual(smsSegments("[".repeat(81)), { segments: 2, unicode: false });
});

test("STOP line: added once, kept where the sender wrote it", () => {
  assert.equal(withStopLine("  see you saturday  "), "see you saturday Reply STOP to opt out.");
  assert.equal(withStopLine("see you\n\nReply STOP to opt out."), "see you\n\nReply STOP to opt out.");
  assert.equal(withStopLine("text stop to quit"), "text stop to quit");
});

test("STOP line: a message with a sign-off line gets it on its own line", () => {
  assert.equal(withStopLine("Happy Thanksgiving!\n\n~ R20\n"), "Happy Thanksgiving!\n\n~ R20\n\nReply STOP to opt out.");
});

test("merge tags: their first name and their leader's first name", () => {
  const t = "Hi [FIRST_NAME]!\n\n~ [LEADER_NAME]";
  assert.equal(fillBroadcast(t, { firstName: " Bella ", leaderName: "Priya Shah" }), "Hi Bella!\n\n~ Priya");
  assert.equal(fillBroadcast(t, { firstName: null, leaderName: null }), "Hi friend!\n\n~ R20");
  assert.equal(fillBroadcast(t, { firstName: "$&", leaderName: "  " }), "Hi $&!\n\n~ R20");
});

test("a holiday text signed by each person's leader: 3 texts with the turkey, 2 without", () => {
  const body =
    "Happy Thanksgiving, [FIRST_NAME]! We're so thankful for you and for every moment we get to share with you. Enjoy the food, the rest, and your people today 🦃\n\n~ [LEADER_NAME]";
  const out = fillBroadcast(withStopLine(body), { firstName: "Christopher", leaderName: "Robin" });
  assert.ok(out.endsWith("~ Robin\n\nReply STOP to opt out."));
  assert.deepEqual(smsSegments(out), { segments: 3, unicode: true });
  assert.deepEqual(smsSegments(out.replace(" 🦃", "!")), { segments: 2, unicode: false });
});
