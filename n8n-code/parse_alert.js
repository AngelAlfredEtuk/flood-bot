// Reads Claude's JSON. If anything goes wrong (API error, refusal, bad JSON) it falls back
// to a fixed English template, so an alert is never lost. Runs once for each item.
const res = $json;
const facts = $('Compute risk level').item.json;
let alert;
let writer = 'claude';

try {
  if (res.error) throw new Error('API error');
  if (res.stop_reason === 'refusal') throw new Error('refusal');
  const textBlock = (res.content || []).find(b => b.type === 'text');
  alert = JSON.parse(textBlock.text);
} catch (e) {
  writer = 'template';
  const when = facts.days_until > 0 ? `in about ${facts.days_until} days (${facts.expected_from})` : 'now';
  const action = {
    WATCH: 'Prepare: keep documents dry and know the way to',
    WARNING: 'Move children, elderly people and valuables to safety at',
    DANGER: 'Leave now for',
    NORMAL: 'The river is falling. Return carefully from',
  }[facts.level];
  const msg = `FLOOD ${facts.level} for ${facts.community} (${facts.landmark}) ${when}. ${action} ${facts.safe_point}. From ${facts.sender}`;
  alert = { sms_local: msg, sms_english: msg, leader_brief: msg, voice_script_local: msg };
}

const clip = s => String(s || '').slice(0, 300);
const prefix = facts.message_prefix || '';
const local = prefix + clip(alert.sms_local);
const english = prefix + clip(alert.sms_english);
const { claude_request, ...rest } = facts;

return {
  json: {
    ...rest,
    sms_local: local,
    sms_english: english,
    sms_text: writer === 'template' ? english : local + '\n' + english,
    leader_brief: alert.leader_brief,
    voice_script_local: alert.voice_script_local,
    writer,
  },
};
