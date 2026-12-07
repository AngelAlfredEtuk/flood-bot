"""
Builds the two importable n8n workflow files from the readable pieces in n8n-code/
and the calibrated communities.csv.

    python build_workflows.py

Re-run it after you edit any .js/.txt file or re-calibrate communities.csv.
"""
import csv
import json
import uuid
from pathlib import Path

HERE = Path(__file__).parent
CODE = HERE / "n8n-code"
OUT = HERE / "workflows"
ANTHROPIC_VERSION = "2026-10-21"


def read(name):
    return (CODE / name).read_text(encoding="utf-8")


def communities_js():
    rows = []
    with (HERE / "communities.csv").open(newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            rows.append({
                "community": r["community"], "lga": r["lga"], "state": r["state"],
                "lat": float(r["lat"]), "lon": float(r["lon"]), "river": r["river"],
                "language": r["language"], "landmark": r["landmark"],
                "safe_point": r["safe_point"], "leader_name": r["leader_name"],
                "leader_telegram_chat_id": r["leader_telegram_chat_id"],
                "watch_m3s": float(r["watch_m3s"]), "warning_m3s": float(r["warning_m3s"]),
                "danger_m3s": float(r["danger_m3s"]),
                "phones": "+2348031234567",
                "demo_level": None,
            })
    return read("communities.js").replace("__COMMUNITIES__", json.dumps(rows, indent=2))


def code_node(name, js, pos, per_item=False):
    p = {"jsCode": js}
    if per_item:
        p["mode"] = "runOnceForEachItem"
    return {"parameters": p, "name": name, "type": "n8n-nodes-base.code",
            "typeVersion": 2, "position": pos, "id": str(uuid.uuid4())}


def http_get(name, url, pos):
    return {"parameters": {"url": url, "options": {"timeout": 60000}},
            "name": name, "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2,
            "position": pos, "id": str(uuid.uuid4())}


def claude_node(name, pos):
    return {
        "parameters": {
            "method": "POST",
            "url": "https://api.anthropic.com/v1/messages",
            "authentication": "genericCredentialType",
            "genericAuthType": "httpHeaderAuth",
            "sendHeaders": True,
            "headerParameters": {"parameters": [
                {"name": "anthropic-version", "value": ANTHROPIC_VERSION},
                {"name": "anthropic-beta", "value": "server-side-fallback-2026-07-01"},
            ]},
            "sendBody": True,
            "specifyBody": "json",
            "jsonBody": "={{ JSON.stringify($json.claude_request) }}",
            "options": {"timeout": 180000},
        },
        "name": name, "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2,
        "position": pos, "id": str(uuid.uuid4()),
        "onError": "continueRegularOutput",
        "notes": "Credential: Header Auth, name x-api-key, value = your Anthropic API key",
    }


def telegram_node(name, chat_expr, text_expr, pos):
    return {
        "parameters": {"chatId": chat_expr, "text": text_expr,
                       "additionalFields": {"appendAttribution": False}},
        "name": name, "type": "n8n-nodes-base.telegram", "typeVersion": 1.2,
        "position": pos, "id": str(uuid.uuid4()),
        "onError": "continueRegularOutput",
    }


def decision_url(decision):
    # n8n's resume link already carries a security token after "?", so the decision
    # must be added with "&" (adding a second "?" breaks the token: "Invalid token").
    return ("={{ $execution.resumeUrl + ($execution.resumeUrl.includes('?') ? '&' : '?') + "
            f"'decision={decision}' }}}}")


def approve_node():
    def button(text, decision):
        return {"text": text, "additionalFields": {"url": decision_url(decision)}}
    node = telegram_node("Ask coordinator to approve", "={{ $json.coordinator_chat_id }}",
                         "={{ $json.summary }}", [2400, 100])
    node["parameters"]["replyMarkup"] = "inlineKeyboard"
    node["parameters"]["inlineKeyboard"] = {"rows": [
        {"row": {"buttons": [button("✅ Approve all", "approve")]}},
        {"row": {"buttons": [button("🔴 Send Danger only", "danger_only")]}},
        {"row": {"buttons": [button("❌ Reject all", "reject")]}},
    ]}
    return node


def link(*names):
    return {a: {"main": [[{"node": b, "type": "main", "index": 0}]]} for a, b in zip(names, names[1:])}


def daily_check():
    alerts_prompt = json.dumps(read("system_prompt_alerts.txt").strip())
    nodes = [
        {"parameters": {"rule": {"interval": [{"field": "days", "triggerAtHour": 6}]}},
         "name": "Every day 6am", "type": "n8n-nodes-base.scheduleTrigger", "typeVersion": 1.2,
         "position": [0, 0], "id": str(uuid.uuid4())},
        {"parameters": {}, "name": "Test run", "type": "n8n-nodes-base.manualTrigger",
         "typeVersion": 1, "position": [0, 200], "id": str(uuid.uuid4())},
        code_node("Communities", communities_js(), [240, 100]),
        http_get("River forecast",
                 "=https://flood-api.open-meteo.com/v1/flood?latitude={{ $json.lat }}&longitude={{ $json.lon }}"
                 "&daily=river_discharge,river_discharge_max&forecast_days=8", [480, 100]),
        http_get("Rain forecast",
                 "=https://api.open-meteo.com/v1/forecast?latitude={{ $('Communities').item.json.lat }}"
                 "&longitude={{ $('Communities').item.json.lon }}&daily=precipitation_sum&forecast_days=3"
                 "&timezone=Africa%2FLagos", [720, 100]),
        code_node("Compute risk level", read("compute_risk.js").replace("__SYSTEM_PROMPT__", alerts_prompt), [960, 100]),
        claude_node("Claude: write alert", [1200, 100]),
        code_node("Parse Claude output", read("parse_alert.js"), [1440, 100], per_item=True),
        code_node("Build draft messages", read("approval_summary.js"), [1680, 100]),
        telegram_node("Send drafts to coordinator", "={{ $json.coordinator_chat_id }}",
                      "={{ $json.text }}", [1920, 100]),
        code_node("Build approval request", read("approval_request.js"), [2160, 100]),
        approve_node(),
        {"parameters": {"resume": "webhook", "limitWaitTime": True, "limitType": "afterTimeInterval",
                        "resumeAmount": 2, "resumeUnit": "hours",
                        "responseMode": "responseNode", "options": {}},
         "name": "Wait for approval", "type": "n8n-nodes-base.wait", "typeVersion": 1.1,
         "position": [2640, 100], "id": str(uuid.uuid4()), "webhookId": str(uuid.uuid4())},
        code_node("Build confirmation page", read("response_page.js"), [2760, 100]),
        {"parameters": {"respondWith": "text", "responseBody": "={{ $json.page_html }}",
                        "options": {"responseHeaders": {"entries": [
                            {"name": "Content-Type", "value": "text/html; charset=utf-8"}]}}},
         "name": "Show confirmation page", "type": "n8n-nodes-base.respondToWebhook", "typeVersion": 1.1,
         "position": [2880, 100], "id": str(uuid.uuid4())},
        code_node("Select approved alerts", read("select_approved.js"), [3000, 100]),
        {"parameters": {
            "method": "POST",
            "url": "https://api.sandbox.africastalking.com/version1/messaging",
            "authentication": "genericCredentialType",
            "genericAuthType": "httpHeaderAuth",
            "sendHeaders": True,
            "headerParameters": {"parameters": [{"name": "Accept", "value": "application/json"}]},
            "sendBody": True,
            "contentType": "form-urlencoded",
            "bodyParameters": {"parameters": [
                {"name": "username", "value": "sandbox"},
                {"name": "to", "value": "={{ $json.phones }}"},
                {"name": "message", "value": "={{ $json.sms_text }}"},
            ]},
            "options": {}},
         "name": "Send SMS (Africa's Talking)", "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2,
         "position": [3240, 0], "id": str(uuid.uuid4()), "onError": "continueRegularOutput",
         "notes": "Credential: Header Auth, name apiKey, value = your Africa's Talking sandbox API key"},
        telegram_node(
            "Brief community leader",
            "={{ $json.leader_telegram_chat_id || $json.coordinator_chat_id }}",
            "={{ $json.leader_message_html }}",
            [3240, 200]),
    ]
    # All coordinator/leader messages are built as Telegram HTML (bold headings, spacing).
    # Telegram's default Markdown also broke on the "_" in danger_only ("can't parse entities").
    for n in nodes:
        if n["type"] == "n8n-nodes-base.telegram":
            n["parameters"]["additionalFields"]["parse_mode"] = "HTML"
    conns = link("Every day 6am", "Communities")
    conns.update(link("Test run", "Communities"))
    conns.update(link("Communities", "River forecast", "Rain forecast", "Compute risk level",
                      "Claude: write alert", "Parse Claude output", "Build draft messages",
                      "Send drafts to coordinator", "Build approval request", "Ask coordinator to approve", "Wait for approval",
                      "Build confirmation page", "Show confirmation page", "Select approved alerts"))
    conns["Select approved alerts"] = {"main": [[
        {"node": "Send SMS (Africa's Talking)", "type": "main", "index": 0},
        {"node": "Brief community leader", "type": "main", "index": 0},
    ]]}
    return {"name": "Flood alerts: daily check", "nodes": nodes, "connections": conns,
            "settings": {"executionOrder": "v1", "timezone": "Africa/Lagos"}, "pinData": {}}


def replies():
    replies_prompt = json.dumps(read("system_prompt_replies.txt").strip())
    nodes = [
        {"parameters": {"httpMethod": "POST", "path": "flood-replies", "options": {}},
         "name": "Incoming SMS", "type": "n8n-nodes-base.webhook", "typeVersion": 2,
         "position": [0, 0], "id": str(uuid.uuid4()), "webhookId": str(uuid.uuid4())},
        code_node("Build triage request",
                  read("build_classify_request.js").replace("__SYSTEM_PROMPT__", replies_prompt),
                  [240, 0], per_item=True),
        claude_node("Claude: triage reply", [480, 0]),
        code_node("Format for coordinator", read("parse_reply.js"), [720, 0], per_item=True),
        telegram_node("Notify coordinator", "={{ $json.coordinator_chat_id }}", "={{ $json.message }}", [960, 0]),
    ]
    nodes[-1]["parameters"]["additionalFields"]["parse_mode"] = "HTML"
    conns = link("Incoming SMS", "Build triage request", "Claude: triage reply",
                 "Format for coordinator", "Notify coordinator")
    return {"name": "Flood alerts: SMS replies", "nodes": nodes, "connections": conns,
            "settings": {"executionOrder": "v1", "timezone": "Africa/Lagos"}, "pinData": {}}


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for fname, wf in [("1-daily-flood-check.json", daily_check()), ("2-sms-replies.json", replies())]:
        (OUT / fname).write_text(json.dumps(wf, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"wrote workflows/{fname} ({len(wf['nodes'])} nodes)")
