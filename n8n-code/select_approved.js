// Applies the coordinator's decision:
//   approve     = send every alert
//   danger_only = send DANGER alerts only
//   reject      = send nothing
//   no answer within the wait limit = DANGER alerts only
// Runs once for all items.
const decision = ($json.query && $json.query.decision) || 'timeout';
const alerts = $('Parse Claude output').all().map(i => i.json);

const chosen =
  decision === 'approve' ? alerts :
  decision === 'danger_only' || decision === 'timeout' ? alerts.filter(a => a.level === 'DANGER') :
  [];

// Remember what was sent so tomorrow's run only messages people when something changes
const state = $getWorkflowStaticData('global');
state.sent = state.sent || {};
const today = new Date().toISOString().slice(0, 10);
for (const a of chosen) {
  if (!a.is_demo) state.sent[a.community] = { level: a.level_num, at: today };
}

// Formatted Telegram message (HTML) for the community leader
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ICON = { DANGER: '🔴', WARNING: '🟠', WATCH: '🟡', NORMAL: '🟢' };
const LABEL = { DANGER: 'DANGER', WARNING: 'WARNING', WATCH: 'WATCH', NORMAL: 'ALL CLEAR' };
const leaderMessage = a =>
  (a.message_prefix ? '<i>Test message</i>\n\n' : '') +
  `${ICON[a.level]} <b>FLOOD ${LABEL[a.level]}: ${esc(a.community.toUpperCase())}</b>\n` +
  `<i>Brief for ${esc(a.sender)}</i>\n\n` +
  `${esc(a.leader_brief)}\n\n` +
  `<b>Town-crier script (${esc(a.language)})</b>\n${esc(a.voice_script_local)}\n\n` +
  `<b>Please ask residents</b> to reply to the SMS with what they see: water rising, moved to safety, or need help.`;

return chosen.map(a => ({ json: { ...a, decision, leader_message_html: leaderMessage(a) } }));
