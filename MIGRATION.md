# Moving Trainer Desk to another Claude organization

Three things make up Trainer Desk, and each moves differently:

| Part | Where it lives | How it moves |
|---|---|---|
| **Code** | GitHub `ericsonpanganiban/own-training-dashboard`, branch `claude/redesign-taskbar` (latest) | Connect GitHub in the new org, or use the built file `trainer-desk.html` |
| **Saved data** (cohorts, trainees, quizzes, spot checks…) | The published artifact's own database | **Data → Export all data** here, **Data → Import** there |
| **Capabilities** (Slack, Drive, Claude, database rules) | Declared when the artifact is first published | Declared again on the first publish in the new org (list below) |

The repo has no trainee data in it. The export file does, so **check with your manager/admin that moving it to the Ops org is OK**
before you take it with you, and keep it private.

## 1. Before you leave (old org)
1. Open the live artifact (Trainer Desk Copy) → menu bar **Data** → **Export all data**. It saves `trainer-desk-export-YYYY-MM-DD.json`.
2. Keep `trainer-desk.html` (the built app) and this file, `MIGRATION.md`.
3. Note the Google Sheets/Docs the app points at (QA sheet, Speed sheet, Question Bank, Knowledge Base). They stay in Google Drive and
   keep working if your Google account can still open them.

## 2. Publish the app (new org)
Start a Claude Code chat in the Ops org (with GitHub connected to this repo if you can), paste the **handoff prompt** below, and attach
`trainer-desk.html` if GitHub isn't connected. Claude publishes it as a **new** artifact and must declare these capabilities on that
first publish (an update keeps them; a new artifact doesn't):

- **mcp**: Google Drive (`create_file`, `download_file_content`, `read_file_content`, `trash_file`) and Slack
  (`slack_read_channel`, `slack_read_thread`, `slack_search_users`, `slack_send_message`). The Ops org needs the Google Drive and
  Slack connectors enabled.
- **sample** (Claude), **assets**, **downloads**, **user**
- **db** with these access rules: `(root)` read view / write admin; `config` read view / write admin; `workspaces` read interact /
  write admin; `workspaces/{self}` write interact; `trainers` read interact / write admin; `courseware`, `added`, `assignments`
  read interact / write interact.

Then share it from the Share menu with the people who need it.

## 3. Import the data (new org)
Open the new artifact as its owner → **Data** → choose the export file → **Import them now**. Reload afterwards.
Documents with the same name are replaced; nothing is deleted.

## Set up again by hand (not in the export)
- **Settings → Team Leads, Training Managers, Viewers**: they point at accounts in the old org. Add them again.
- **Connector permissions**: allow Google Drive and Slack for the new artifact (a prompt appears on first use).
- **Other Trainers' workspaces**: each Trainer exports and imports their own.
- **Slack and Drive content** (DMs, threads, sheets, docs made by exports) stays where it is. Trainee replies to old spot checks are
  read from Slack, so they work only if the same Slack workspace is connected.
- **Scheduled tasks and Claude chats** from the old org.

## What the export holds
Cohorts (with attendance and break/lunch logs), trainees (with notes and coaching sent), quizzes and runs, quiz settings (weights,
Question Bank link), spot checks (ticket details, feedback, replies) and analyses, QA and Speed weeks, HR Docs, reminders,
notifications, Ops Updates history, Courseware tiles and settings.

## Handoff prompt (paste into a new Claude Code chat in the Ops org)

```
I'm moving my "Trainer Desk" artifact (training metrics and coaching for trainers) from another Claude org.
Code: GitHub ericsonpanganiban/own-training-dashboard, branch claude/redesign-taskbar (or the attached trainer-desk.html).
Read README.md and MIGRATION.md first. They explain every app, the database layout and the publish steps.

Please:
1. Build with `python3 build.py` (outputs dist/trainer-desk.html), or use the attached file as is.
2. Publish it as a NEW artifact titled "Trainer Desk" with the capabilities listed in MIGRATION.md section 2:
   mcp (Google Drive + Slack tools listed there), sample, assets, downloads, user, and db with those access rules.
3. Tell me when it's live so I can import my export file through Data → Import.

How I work with it:
- Commit to the repo branch and push after each change, then rebuild and republish the SAME artifact URL.
- Test changes in a browser with a mocked window.claude before publishing.
- Privacy: the org wants minimal personal details. Show trainees as first name + last initial ("Laura A."),
  never show work emails or CRM names (they're stored only for Slack/QA matching), no photos or personal fields.
- Spot Check: "Ticket details" is for me only. Only "Feedback" is sent to the trainee on Slack.
- Views: I'm the owner (Trainer view). Team Leads listed in Settings get the Team Lead view. Everyone else sees "No access".
```
