// Turns an incoming SMS (posted by Africa's Talking) into a Claude triage request. Runs once for each item.
const COORDINATOR_CHAT_ID = 'YOUR_TELEGRAM_CHAT_ID'; // EDIT ME

const b = $json.body || {};
const SYSTEM = __SYSTEM_PROMPT__;
const SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ['need_help_now', 'water_inside_homes', 'water_rising', 'moved_to_safety', 'question', 'false_alarm', 'other'],
    },
    urgency: { type: 'string', enum: ['high', 'medium', 'low'] },
    place_mentioned: { type: 'string' },
    english_translation: { type: 'string' },
  },
  required: ['category', 'urgency', 'place_mentioned', 'english_translation'],
  additionalProperties: false,
};

return {
  json: {
    from: b.from || 'unknown',
    text: b.text || '',
    received: b.date || new Date().toISOString(),
    coordinator_chat_id: COORDINATOR_CHAT_ID,
    claude_request: {
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: 'SMS received:\n' + (b.text || '') }],
    },
  },
};
