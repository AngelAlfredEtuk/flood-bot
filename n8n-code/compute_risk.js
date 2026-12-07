// Decides each community's alert level with fixed rules. Claude never decides the level;
// it only writes the message. Runs once for all items.
const communities = $('Communities').all();
const rivers = $('River forecast').all();
const rains = $input.all();
const state = $getWorkflowStaticData('global'); // remembers the last level sent (active workflows only)
state.sent = state.sent || {};

const NAMES = ['NORMAL', 'WATCH', 'WARNING', 'DANGER'];
const today = new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

const SYSTEM = __SYSTEM_PROMPT__;
const SCHEMA = {
  type: 'object',
  properties: {
    sms_local: { type: 'string' },
    sms_english: { type: 'string' },
    leader_brief: { type: 'string' },
    voice_script_local: { type: 'string' },
  },
  required: ['sms_local', 'sms_english', 'leader_brief', 'voice_script_local'],
  additionalProperties: false,
};

const out = [];
for (let i = 0; i < communities.length; i++) {
  const c = communities[i].json;
  const d = rivers[i].json.daily;
  const r = rains[i].json.daily;

  // River: next 8 days (today + 7) of forecast flow vs the community's calibrated thresholds
  const q = d.river_discharge.slice(0, 8).map(v => v ?? 0);
  const qMax = (d.river_discharge_max || d.river_discharge).slice(0, 8).map(v => v ?? 0);
  const levelOf = v => (v >= c.danger_m3s ? 3 : v >= c.warning_m3s ? 2 : v >= c.watch_m3s ? 1 : 0);
  const riverLevel = Math.max(...q.map(levelOf));
  const worstCaseLevel = Math.max(...qMax.map(levelOf));
  const firstIdx = riverLevel > 0 ? q.findIndex(v => levelOf(v) === riverLevel) : -1;

  // Rain: flash-flood trigger for the next 3 days (mm per day)
  const rainMax = Math.max(0, ...r.precipitation_sum.map(v => v ?? 0));
  const rainLevel = rainMax >= 80 ? 2 : rainMax >= 50 ? 1 : 0;

  let level = Math.max(riverLevel, rainLevel);
  if (c.demo_level) level = Number(c.demo_level);

  // Only message people when something changes, to avoid alert fatigue
  const prev = state.sent[c.community] || { level: 0, at: null };
  let alertType = null;
  if (level > prev.level) alertType = prev.level === 0 ? 'new' : 'escalation';
  else if (level < prev.level && level >= 1) alertType = 'downgrade';
  else if (level === 0 && prev.level >= 2) alertType = 'all_clear';
  else if (level === 3 && prev.at && daysBetween(prev.at, today) >= 2) alertType = 'reminder';
  if (c.demo_level && !alertType) alertType = 'new';

  if (!alertType) {
    if (level !== prev.level) state.sent[c.community] = { level, at: prev.at }; // silent change, e.g. WATCH -> NORMAL
    continue;
  }

  const trend = q[7] > q[0] * 1.05 ? 'rising' : q[7] < q[0] * 0.95 ? 'falling' : 'steady';
  const facts = {
    alert_type: alertType,
    level: NAMES[level],
    community: c.community,
    lga: c.lga,
    state: c.state,
    river: c.river,
    language: c.language,
    landmark: c.landmark,
    safe_point: c.safe_point,
    sender: c.leader_name,
    reason: rainLevel > riverLevel ? 'heavy_rain' : 'river_rising',
    river_trend_next_7_days: trend,
    expected_from: firstIdx >= 0 ? d.time[firstIdx] : today,
    days_until: firstIdx >= 0 ? firstIdx : 0,
    worst_case_level: NAMES[Math.max(level, worstCaseLevel)],
    heaviest_rain_next_3_days_mm: Math.round(rainMax),
  };

  out.push({
    json: {
      ...facts,
      level_num: level,
      is_demo: Boolean(c.demo_level),
      phones: c.phones,
      leader_telegram_chat_id: c.leader_telegram_chat_id,
      coordinator_chat_id: c.coordinator_chat_id,
      message_prefix: c.message_prefix,
      claude_request: {
        model: 'claude-opus-5-5',
        max_tokens: 4000,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        fallbacks: 'default',
        system: SYSTEM,
        messages: [{ role: 'user', content: 'Write the alert for these facts:\n' + JSON.stringify(facts, null, 2) }],
      },
    },
  });
}
return out;
