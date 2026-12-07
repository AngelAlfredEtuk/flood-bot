// Groups every drafted alert by state and splits them into Telegram-sized messages,
// so the coordinator sees ALL drafts before approving. Formatted with Telegram HTML.
// Runs once for all items. Output: one item per Telegram message, in reading order.
const LIMIT = 3500; // Telegram allows 4096 characters per message; keep a margin
const ORDER = { DANGER: 0, WARNING: 1, WATCH: 2, NORMAL: 3 };
const ICON = { DANGER: '🔴', WARNING: '🟠', WATCH: '🟡', NORMAL: '🟢' };
const LABEL = { DANGER: 'DANGER', WARNING: 'WARNING', WATCH: 'WATCH', NORMAL: 'ALL CLEAR' };
const TYPE = { new: 'New alert', escalation: 'Raised level', downgrade: 'Lowered level', all_clear: 'All clear', reminder: 'Reminder' };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const day = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const noPrefix = (s, p) => (p && s.startsWith(p) ? s.slice(p.length) : s);

const alerts = $input.all().map(i => i.json);
const chatId = alerts[0].coordinator_chat_id;
const isTest = Boolean(alerts[0].message_prefix);

// Group by state, most serious states first
const byState = {};
for (const a of alerts) (byState[a.state] = byState[a.state] || []).push(a);
const states = Object.keys(byState).sort((x, y) =>
  Math.min(...byState[x].map(a => ORDER[a.level])) - Math.min(...byState[y].map(a => ORDER[a.level])) ||
  x.localeCompare(y)
);

// One block per alert; a state heading before the first alert of each state
const blocks = [];
let n = 0;
for (const s of states) {
  const list = byState[s].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
  list.forEach((a, k) => {
    n += 1;
    const p = a.message_prefix;
    const meta = [TYPE[a.alert_type] || a.alert_type, a.days_until ? `expected ${day(a.expected_from)}` : 'from today'];
    if (a.writer === 'template') meta.push('fallback template, Claude did not write this');
    blocks.push(
      (k === 0 ? `<b>━━━━━  ${esc(s.toUpperCase())} STATE  ━━━━━</b>\n\n` : '') +
      `${ICON[a.level]} <b>${n}. ${esc(a.community)}: ${LABEL[a.level]}</b>\n` +
      `<i>${esc(meta.join(' · '))}</i>\n\n` +
      (a.writer === 'template' ? '' : `<b>${esc(a.language)}</b>\n${esc(noPrefix(a.sms_local, p))}\n\n`) +
      `<b>English</b>\n${esc(noPrefix(a.sms_english, p))}`
    );
  });
}

// Pack blocks into messages without splitting an alert across two messages
const chunks = [];
let current = '';
for (const b of blocks) {
  if (current && current.length + b.length + 4 > LIMIT) {
    chunks.push(current);
    current = '';
  }
  current += (current ? '\n\n\n' : '') + b;
}
if (current) chunks.push(current);

return chunks.map((text, i) => ({
  json: {
    coordinator_chat_id: chatId,
    text:
      `<b>FLOOD ALERT DRAFTS</b>  (part ${i + 1} of ${chunks.length})\n` +
      (isTest ? '<i>Test mode: every SMS will start with "TEST:"</i>\n' : '') +
      `\n${text}`,
  },
}));
