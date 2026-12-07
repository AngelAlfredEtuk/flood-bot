// Formats the triaged SMS for the coordinator's Telegram (Telegram HTML). Runs once for each item.
const res = $json;
const sms = $('Build triage request').item.json;
let t;
try {
  if (res.error || res.stop_reason === 'refusal') throw new Error('no result');
  t = JSON.parse((res.content || []).find(b => b.type === 'text').text);
} catch (e) {
  t = { category: 'other', urgency: 'medium', place_mentioned: '', english_translation: '(Not translated. Please read the original.)' };
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const HEAD = { high: '🚨 <b>URGENT: flood-line report</b>', medium: '🟠 <b>Check: flood-line report</b>', low: '🟢 <b>FYI: flood-line report</b>' };
const CATEGORY = {
  need_help_now: 'Needs help now', water_inside_homes: 'Water inside homes', water_rising: 'Water rising',
  moved_to_safety: 'Moved to safety', question: 'Question', false_alarm: 'False alarm', other: 'Other',
};

const message =
  `${HEAD[t.urgency] || HEAD.medium}\n` +
  `<i>${esc(CATEGORY[t.category] || t.category)}</i>\n\n` +
  `<b>From:</b> ${esc(sms.from)}\n` +
  (t.place_mentioned ? `<b>Place:</b> ${esc(t.place_mentioned)}\n` : '') +
  `\n<b>Original message</b>\n${esc(sms.text)}\n\n` +
  `<b>English</b>\n${esc(t.english_translation)}` +
  (t.urgency === 'high' ? '\n\n<b>Action:</b> call this number back and alert the local emergency team.' : '');

return { json: { ...t, from: sms.from, coordinator_chat_id: sms.coordinator_chat_id, message } };
