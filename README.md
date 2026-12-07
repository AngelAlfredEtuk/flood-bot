# FLOOD-BOT: local-language flood alerts for Nigeria's riverine communities

![A-E ORLA Automations · FLOOD-BOT](docs/banner.jpg)

**Built by Godly Alfred (A-E ORLA Automations) for the Claude Builders Club at Miva Open University** · Climate and sustainability · n8n + Claude

▶ **Watch the 3-minute video:** https://youtu.be/3wf39U86PPs

FLOOD-BOT turns free river and rainfall forecasts into alerts for one community at a time, in Pidgin, Hausa, Igbo, Yoruba and English. Each alert says what to do now, names a local landmark and gives the nearest safe point. Fixed rules decide the alert level, Claude writes the message, and a human approves every alert before it reaches any basic phone by SMS. Community leaders get a town-crier script, and replies from residents are translated and sorted so that urgent calls for help reach responders first. Replayed against the 2022 floods, it would have given lower-Niger communities about **30 days' warning** before the peak.

### Screenshots

| Pidgin SMS | Hausa SMS | Igbo SMS |
|---|---|---|
| ![](docs/screenshots/01_sms_pidgin.jpg) | ![](docs/screenshots/02_sms_hausa.jpg) | ![](docs/screenshots/03_sms_igbo.jpg) |
| **Coordinator approves in Telegram** | **Approval confirmed** | **Town-crier script for leaders** |
| ![](docs/screenshots/04_approval.jpg) | ![](docs/screenshots/05_approved.jpg) | ![](docs/screenshots/06_crier_pidgin.jpg) |
| **A resident replies in Pidgin** | **Claude translates and flags it URGENT** | |
| ![](docs/screenshots/07_reply_sim.jpg) | ![](docs/screenshots/08_urgent.jpg) | |

![The two n8n workflows](docs/screenshots/09_n8n_full.jpg)

All screenshots come from test runs in the Africa's Talking sandbox. Every message starts with `TEST:` and the phone number is the sandbox's test number.

### How Claude was used

- **Claude Code** for researching Nigeria's flood problem, writing the calibration and 2022 backtest script, generating the n8n workflows from readable code (`build_workflows.py`), and making the explainer video.
- **Claude API**, inside the workflow, to write each alert in the local language and to translate and sort SMS replies.
- **Checked by a person, not just accepted:** the replay exposed missed floods on smaller rivers (Hadejia, Ayamelum), so a rainfall trigger was added. Landmarks and safe points are marked unverified until local partners confirm them.

## The problem, in one paragraph

Nigeria already forecasts floods. The 2026 national flood outlook (NIHSA's Annual Flood Outlook) lists about 14,118 high-risk communities in 266 local government areas. The gap is what happens after the forecast. A 2025 study of riverside communities in Kogi found that most households *receive* warnings through radio, Facebook or chiefs, but few *act* on them. NEMA has said the same about communities along the Niger. The warnings that reach people are state-wide, vague and from distant sources. This project turns open river forecasts into **community-specific, local-language, action-focused** alerts. A human approves every alert, the alerts go out through trusted local leaders, and an SMS reply line tells responders what is happening on the ground.

## What it does

**Workflow 1: daily check** (`workflows/1-daily-flood-check.json`)

1. Every morning at 6am, the workflow reads the list of communities (in the *Communities* node).
2. For each community, it gets the 8-day river flow forecast and the 3-day rain forecast from Open-Meteo. Open-Meteo is free and needs no API key; its river forecasts come from GloFAS, the global flood model run by the EU's Copernicus programme.
3. **Fixed rules, not AI, decide the level** (*Compute risk level*):
   - The forecast flow is compared with that community's own thresholds: WATCH (a flood about every 2 years), WARNING (about every 5 years) or DANGER (about every 20 years).
   - Heavy rain (50 mm or more in a day) can also raise the level, which catches flash floods.
   - A message goes out only when the level changes; DANGER is repeated every 2 days. This avoids alert fatigue.
4. **Claude writes the message** from those facts. It produces an SMS in the local language (Pidgin, Hausa, Igbo or Yoruba), an English SMS, a brief for the community leader and a town-crier script. Each one names the landmark, the date, what to do *now* at that level, the safe point to go to, and who it is from. If Claude fails, a fixed English template is used, so an alert is never lost.
5. **A human approves.** The coordinator gets every draft in Telegram, grouped by state with the most serious states first and split across as many messages as needed, so nothing is cut off. A final message gives the counts (for example "15 alerts in 6 states: 9 DANGER, 6 WARNING") and three links: **Approve all**, **Send DANGER only** and **Reject all**. If nobody answers within 2 hours, only DANGER alerts go out.
6. Approved SMS go to subscribers through Africa's Talking. The community leader gets the brief and the town-crier script in Telegram.

**Workflow 2: SMS replies** (`workflows/2-sms-replies.json`)

Residents reply to the alert SMS in any language ("water don enter our house for Ganaja"). Claude translates each reply and sorts it as URGENT, Check or FYI, and it reaches the coordinator in Telegram. This gives responders on-the-ground information that the forecast can't.

### Why this isn't a generic AI project

Claude is one step in a pipeline: forecast data → fixed rules → Claude writes → human approves → SMS and leaders → replies → Claude triages. Claude never decides whether there's a flood; it does the part rules can't do well, which is writing a specific, local-language message that people will act on, and understanding replies in mixed languages.

## Evidence it works: replaying the 2022 floods

The list covers **28 communities in 16 states** along the Niger, the Benue, the Niger Delta, the Sokoto-Rima, the Hadejia and the Ogun rivers. `calibrate_and_backtest.py` set each community's thresholds from river data (2000–2025 for the first five, 2005–2025 for the rest), then replayed the 2022 season, Nigeria's worst floods in a decade. The replay uses the river model's recorded values as if they had been the forecast, so real lead times will be somewhat shorter. Full results for every community are in [backtest_2022.md](backtest_2022.md).

| Stretch of river | Communities | Warning before the 2022 peak |
|---|---|---|
| Lower Niger: Kogi, Edo, Anambra, Delta, Rivers, Bayelsa | Lokoja, Ajaokuta, Idah, Ibaji, Agenebode, Onitsha, Anambra West, Ogbaru, Asaba, Aboh, Ndoni, Ahoada West, Patani, Sagbama, Yenagoa | WATCH 30–31 days, WARNING 22–23 days, DANGER 7–12 days |
| Middle Benue: Benue | Makurdi, Agatu | WATCH 20–21 days, DANGER 7–8 days |
| Upper Benue: Taraba, Adamawa | Ibi, Numan, Yola | 7–8 days (the river rose fast) |
| Upper and middle Niger: Kebbi, Niger, Kwara | Bagudo, Mokwa riverine, Pategi | WATCH 21–22 days, WARNING 9–16 days, never reached DANGER |
| Smaller rivers | Argungu, Abeokuta, Isheri-Olofin | WATCH 7–8 days |
| Missed | Hadejia, Ayamelum | No alert |

The misses show a real limit: on smaller rivers, the 5 km global model can miss a flood. That is why the rain trigger exists, and why local reports (through the SMS reply line) matter.

## Setup (about 1–2 hours)

### 1. Get n8n running
- **Easiest:** an n8n Cloud free trial at n8n.io. The approval links work from any phone straight away.
- **Free, on your laptop:** install Node.js, then run `npx n8n start --tunnel`. The `--tunnel` part gives you a public web address, so the Approve and Reject links in Telegram work from a phone. It is for testing only.

### 2. Import the workflows
In n8n: **Workflows → Import from file**, then pick `workflows/1-daily-flood-check.json`, then `workflows/2-sms-replies.json`.

### 3. Create three credentials
| Credential | Where to get it | n8n type | Fields |
|---|---|---|---|
| Claude | Claude Console (console.anthropic.com) → API keys | Header Auth | Name `x-api-key`, Value = your key |
| Africa's Talking (sandbox) | africastalking.com → sign up → Sandbox → Settings → API Key | Header Auth | Name `apiKey`, Value = your key |
| Telegram bot | Message @BotFather in Telegram → `/newbot` | Telegram API | Access token |

Select the matching credential on these nodes: *Claude: write alert*, *Claude: triage reply*, *Send SMS (Africa's Talking)*, and every Telegram node.

To find your Telegram chat ID, send your new bot any message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `chat.id`. Put it in `coordinator_chat_id` at the top of the *Communities* node and in `COORDINATOR_CHAT_ID` in *Build triage request*.

### 4. Run a demo (works even in the dry season)
1. In the *Communities* node, set `"demo_level": 3` for Lokoja and `"demo_level": 2` for Ogbaru.
2. Open the Africa's Talking **simulator** (Sandbox → Launch Simulator) with the number `+2348031234567`.
3. Click **Test workflow** in n8n. Approve in Telegram. Watch the SMS arrive in the simulator and the leader brief arrive in Telegram.
4. For the reply line: in Africa's Talking go to Sandbox → SMS → Callback URLs → Incoming messages, and paste the *production* URL of the *Incoming SMS* node. Activate workflow 2, then reply from the simulator.

Set `demo_level` back to `null` before you activate the daily schedule.

### 5. Adding communities
Add a row to `communities.csv` with the community name, coordinates, language, landmark and safe point (leave the threshold columns at 0). Then run:

```powershell
python calibrate_and_backtest.py
```
```powershell
python build_workflows.py
```

Re-import `workflows/1-daily-flood-check.json`. The calibration script only processes new rows (add `--all` to redo every row). It moves each point to the main river channel nearby, so check the coordinates it prints on a map. The free Open-Meteo service sometimes times out on the long history downloads; the script retries and saves after each community, so if it stops, just run it again.

Communities that speak a language Claude doesn't cover well (Igala, Idoma, Ijaw, Nupe and others) are set to Nigerian Pidgin or Hausa.

## Files

| Path | What it is |
|---|---|
| `workflows/*.json` | The workflows to import into n8n (generated; don't edit by hand) |
| `n8n-code/` | Readable code and Claude instructions for each node. Edit these, then run `build_workflows.py` |
| `communities.csv` | Communities, languages, landmarks, safe points and calibrated thresholds |
| `calibrate_and_backtest.py` | Sets thresholds from past river data and replays a past season |
| `backtest_2022.md` | The 2022 replay results for every community |
| `build_workflows.py` | Builds the workflow files from the two items above |
| `communities-node-demo.js` | A ready-made *Communities* node with demo levels set, for a quick test run |
| `docs/` | Banner and screenshots used in this README |

## Costs

- **Weather and river data:** free.
- **Claude:** the workflows use `claude-opus-5-5` (about $4 per million input tokens and $20 per million output tokens). One alert costs a few US cents, and a quiet day costs nothing because Claude isn't called. To cut cost further, change the model to `claude-haiku-5-5` in `compute_risk.js` and `build_classify_request.js`, but test the quality of the local-language text first.
- **SMS:** the sandbox is free. Real SMS in Nigeria cost money per message and need a registered sender ID; check Africa's Talking's pricing and the NCC rules before going live.

## Risks and limits

- **Not an official warning.** Every SMS starts with `TEST:` until an official body signs off, such as your State Emergency Management Agency (SEMA), NEMA or NIHSA. Unofficial alerts can cause panic or be ignored. Partnering with a SEMA is the real path to impact.
- **Landmarks and safe points are placeholders.** Every row in `communities.csv` has `details_verified = no`. The landmarks, safe points (mostly "LGA secretariat") and leader names were filled in for the demo. They must be confirmed with the SEMA or ward leaders before any real alert, because a safe point that floods is worse than no safe point.
- **Shared river points.** Communities on the same stretch of river were moved to the same or neighbouring model points. On the lower Niger about 15 communities rise together, so a bad day produces many alerts at once (the coordinator sees them all, across several Telegram messages). Check these placements on a map: Abeokuta's point has very low flow, and Ahoada West was placed on the Niger rather than its own river, the Orashi.
- **Model, not river gauges.** The river forecasts come from a 5 km global model, not Nigerian gauges. It replays 2022 well on big rivers but misses small ones such as Hadejia. A stretch goal is to add NIHSA gauge data or a cheap ESP32 water-level sensor.
- **Language quality.** Claude's Pidgin and Hausa should be good, but Igbo, Yoruba and especially minority languages need a native speaker to check them. That is why a human approves every alert. Measure it: have native speakers rate 20 sample alerts.
- **Data protection.** Phone numbers are personal data under the Nigeria Data Protection Act 2023. Collect consent when people subscribe, store as little as possible, and let people opt out.
- **Saved state.** Workflow 1 remembers the last level it sent only when it runs on its schedule (active), not on manual test runs.

## Stretch goals
- Voice calls for people who can't read, using Africa's Talking Voice to play the town-crier script.
- A news watcher that flags Lagdo Dam release announcements from Cameroon, a major cause of the 2022 Benue flooding.
- Reading the official NIHSA flood outlook PDF so communities can be added automatically from its high-risk list.
