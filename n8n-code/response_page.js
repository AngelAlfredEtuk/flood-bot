// Builds the web page the coordinator sees after tapping a button in Telegram.
// Passes the item through unchanged (plus page_html) so "Select approved alerts" still reads the decision.
// Runs once for all items.
const item = $input.first().json;
const decision = (item.query && item.query.decision) || 'timeout';
const alerts = $('Parse Claude output').all().map(i => i.json);
const count = lvl => alerts.filter(a => a.level === lvl).length;
const danger = count('DANGER');
const total = alerts.length;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const VIEW = {
  approve: {
    icon: '✓', color: '#15803d', bg: '#dcfce7', title: 'Alerts approved',
    text: `${plural(total, 'alert')} will now go out by SMS, and community leaders will get their briefs in Telegram.`,
  },
  danger_only: {
    icon: '!', color: '#b91c1c', bg: '#fee2e2', title: 'Danger alerts approved',
    text: danger
      ? `${plural(danger, 'Danger alert')} will now go out. The other ${plural(total - danger, 'alert')} will not be sent.`
      : 'There were no Danger alerts in this batch, so nothing will be sent.',
  },
  reject: {
    icon: '✕', color: '#475569', bg: '#e2e8f0', title: 'All alerts rejected',
    text: `None of the ${plural(total, 'alert')} will be sent. Tomorrow's check will run as normal.`,
  },
};
const v = VIEW[decision] || VIEW.reject;
const time = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' });
const rows = ['DANGER', 'WARNING', 'WATCH']
  .filter(l => count(l))
  .map(l => `<div class="row"><span>${{ DANGER: '🔴 Danger', WARNING: '🟠 Warning', WATCH: '🟡 Watch' }[l]}</span><b>${count(l)}</b></div>`)
  .join('');

const page_html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${v.title} · Community flood alerts</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
       font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#f1f5f9;color:#0f172a;padding:20px}
  .card{background:#fff;max-width:440px;width:100%;border-radius:16px;box-shadow:0 10px 30px rgba(15,23,42,.08);overflow:hidden}
  .top{padding:32px 28px 8px;text-align:center}
  .badge{width:64px;height:64px;border-radius:50%;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;
         font-size:30px;font-weight:700;background:${v.bg};color:${v.color}}
  h1{font-size:22px;margin:0 0 10px}
  p{margin:0;line-height:1.55;color:#334155}
  .stats{margin:22px 28px 0;border:1px solid #e2e8f0;border-radius:12px;padding:6px 16px}
  .row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:15px}
  .row:last-child{border-bottom:0}
  .foot{padding:20px 28px 26px;text-align:center;font-size:13px;color:#64748b}
  .brand{background:#0f172a;color:#e2e8f0;font-size:13px;padding:12px 28px;letter-spacing:.3px}
</style></head>
<body><div class="card">
  <div class="brand">🌊 Community flood alerts · Coordinator</div>
  <div class="top">
    <div class="badge">${v.icon}</div>
    <h1>${v.title}</h1>
    <p>${v.text}</p>
  </div>
  ${rows ? `<div class="stats">${rows}<div class="row"><span>Total in this batch</span><b>${total}</b></div></div>` : ''}
  <div class="foot">Recorded ${time} (Lagos time).<br>You can close this page and return to Telegram.</div>
</div></body></html>`;

return [{ json: { ...item, page_html } }];
