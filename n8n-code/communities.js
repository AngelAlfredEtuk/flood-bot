// ===== EDIT ME: settings for the whole workflow =====
const SETTINGS = {
  coordinator_chat_id: 'YOUR_TELEGRAM_CHAT_ID', // who approves alerts
  message_prefix: 'TEST: ', // keep until an official partner (SEMA/NEMA) signs off; set '' after
};

// Generated from communities.csv by build_workflows.py.
// phones: comma-separated subscriber numbers (+234...). Use Africa's Talking sandbox numbers for testing.
// demo_level: set 1 (WATCH), 2 (WARNING) or 3 (DANGER) to force an alert for a demo; null for real data.
const COMMUNITIES = __COMMUNITIES__;

return COMMUNITIES.map(c => ({ json: { ...c, ...SETTINGS } }));
