// After all draft messages are sent, builds ONE approval request with counts (Telegram HTML).
// The buttons themselves are added by the "Ask coordinator to approve" node. Runs once for all items.
const alerts = $('Parse Claude output').all().map(i => i.json);
const parts = $('Build draft messages').all().length;
const count = lvl => alerts.filter(a => a.level === lvl).length;
const states = [...new Set(alerts.map(a => a.state))];
const ICON = { DANGER: '🔴', WARNING: '🟠', WATCH: '🟡', NORMAL: '🟢' };
const LABEL = { DANGER: 'Danger', WARNING: 'Warning', WATCH: 'Watch', NORMAL: 'All clear' };

const levelLines = ['DANGER', 'WARNING', 'WATCH', 'NORMAL']
  .filter(l => count(l))
  .map(l => `${ICON[l]} ${LABEL[l]}: <b>${count(l)}</b>`)
  .join('\n');

return [{
  json: {
    coordinator_chat_id: alerts[0].coordinator_chat_id,
    summary:
      `<b>APPROVAL NEEDED</b>\n\n` +
      `<b>${alerts.length}</b> flood alert${alerts.length > 1 ? 's' : ''} in <b>${states.length}</b> state${states.length > 1 ? 's' : ''}:\n` +
      `${levelLines}\n\n` +
      `Please read the ${parts > 1 ? `${parts} draft messages` : 'draft message'} above and check the local-language text, then choose below.\n\n` +
      `<i>If no one answers within 2 hours, only Danger alerts are sent.</i>`,
    danger_count: count('DANGER'),
  },
}];
