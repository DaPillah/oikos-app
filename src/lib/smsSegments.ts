// How many texts (SMS segments) a message goes out as. Plain characters (the
// GSM-7 set) fit 160 in one text, 153 per part when split. One character
// outside that set (a curly apostrophe from a phone keyboard, an emoji) makes
// the whole message Unicode: 70 in one text, 67 per part.
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€"; // each takes two slots

export function smsSegments(text: string): { segments: number; unicode: boolean } {
  let units = 0;
  let unicode = false;
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) units += 1;
    else if (GSM_EXTENDED.includes(ch)) units += 2;
    else { unicode = true; break; }
  }
  if (unicode) {
    const n = text.length; // UTF-16 units: an emoji like 🦃 takes two
    return { segments: n <= 70 ? 1 : Math.ceil(n / 67), unicode };
  }
  return { segments: units <= 160 ? 1 : Math.ceil(units / 153), unicode };
}

// The text as it will actually go out: "Reply STOP to opt out." is added when
// the sender didn't write a STOP line (the server uses the same function).
// A message written in lines (a sign-off like "~ R20") gets it on a line of
// its own instead of tacked onto the sign-off.
export function withStopLine(body: string): string {
  const t = body.trim();
  if (/\bstop\b/i.test(t)) return t;
  return t.includes("\n") ? `${t}\n\nReply STOP to opt out.` : `${t} Reply STOP to opt out.`;
}

// A broadcast's merge tags, filled for one person. [LEADER_NAME] is the first
// name of the leader they're assigned to, so a text can be signed by their
// own person; "R20" when nobody is. A function replacer, so a name containing
// "$&" is inserted as written.
export function fillBroadcast(text: string, p: { firstName?: string | null; leaderName?: string | null }): string {
  const first = p.firstName?.trim() || "friend";
  const leader = p.leaderName?.trim().split(/\s+/)[0] || "R20";
  return text.replaceAll("[FIRST_NAME]", () => first).replaceAll("[LEADER_NAME]", () => leader);
}
