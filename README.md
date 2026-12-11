# cmux setup

Portable cmux configuration for a macOS agent-focused terminal environment.
The latency measurements below used cmux 0.65.2 on macOS.

For slow terminal interaction, stale prompts, missing quota windows, or incorrect agent counts, start with the [performance measurements and troubleshooting guide](docs/performance.md).

This repository contains:

- the cmux workspace actions and layouts;
- Ghostty appearance settings used by cmux;
- Claude/Codex cmux hooks;
- the dynamic productivity sidebar dashboard, including a Notes card;
- the small custom notification sounds used by the setup;
- a launchd template and an installation script.

The checked-in configuration intentionally does not include live session state,
transcripts, agent prompt history, credentials, or machine-specific paths. The
Link Hub layout is preserved, but its private work URLs are represented as
`about:blank` placeholders.

## Install

Requirements:

- macOS;
- [cmux](https://cmux.com/);
- `jq`;
- Claude Code and/or Codex, if you want their hooks and agent surfaces;
- [glab](https://gitlab.com/gitlab-org/cli), authenticated, for the MR Review
  diff pane.

From a cloned checkout:

```sh
git clone https://github.com/ismaileneskirli/cmux-setup.git
cd cmux-setup
./scripts/install.sh
```

The installer backs up existing cmux and Ghostty configuration before copying
these files. It installs the dashboard as a user launch agent and reloads the
cmux configuration. Edit `config/cmux.json` after installation if you want to
replace the Link Hub placeholders with your own URLs.

## Workspace actions

The setup currently defines:

- `Coding Grid` — Claude, Codex, shell, and browser;
- `Product Delivery` — product manager, dev lead, and UAT browser;
- `Adcelerate CLI` — Claude, Pro CLI, and standard CLI surfaces;
- `Link Hub` — a multi-pane browser dashboard with safe blank placeholders;
- `MR Review` (ctrl+cmd+r) — Claude, MR page, and diff for the GitLab MR URL on
  the clipboard;
- a cmux built-in browser action.

Workspace actions use commands such as `claude`, `codex`, and `cmux-deliver`.
Install those tools separately or edit the commands for your machine.

Diffs are reviewed on demand in the built-in cmux diff viewer rather than a
live pane: press ctrl+cmd+shift+d, or run `cmux diff --last-turn` (what the
agent just changed) or `cmux diff --branch` (the whole branch against main).

## MR Review

Copy a GitLab merge request URL, then press ctrl+cmd+r, or pick MR Review from
the new-workspace menu or Command Palette. `scripts/cmux-mr-review` opens a
workspace named like `MR !42 server` in the matching local repository:

- Claude, focused, running `claude --permission-mode auto "code review and
  /babysit-mr <MR URL>"`;
- the MR page in a browser pane;
- the MR diff in the cmux diff viewer, fetched with
  `glab api projects/<project>/merge_requests/<iid>/raw_diffs`.

Map GitLab projects to local checkouts in `~/.config/cmux/mr-review.conf` (the
installer copies `config/mr-review.conf.example` there if it is missing), or
point `CMUX_MR_REVIEW_CONFIG` at another file:

```text
# <host/project-path glob>       <label>  <local repo path>
gitlab.com/my-group/*/my-server  server   ~/code/my-server
```

Anything that is not an MR URL for a listed project is rejected with a cmux
notification and an error in the launcher tab. If `glab` is missing, not
authenticated, or the diff fetch fails, the workspace still opens with Claude
and the MR page, and a notification explains why the diff is missing.
`cmux-mr-review <MR URL>` also works from any cmux terminal. Edit the script to
change the Claude prompt.

## Agents row

The sidebar shows the number of working agents across open terminals, including active subagents reported by cmux. Click the count or a group to jump to a session. Three groups cover the other sessions.

- `waiting` shows sessions waiting for your input in the last 48 hours, oldest first.
- `done` shows sessions that finished a turn in the last 48 hours, newest first.
- `stale` shows sessions idle or waiting for more than 48 hours, with their estimated memory use.

Use ctrl+cmd+j to jump to the next waiting agent and ctrl+cmd+k for the next finished one.
Use `cmux-agents list` to inspect those sessions from a terminal.

Agent hibernation is on (`terminal.agentHibernation`): with more than 12 live
agent terminals, background agents idle for 30 minutes are paused to free
memory and resume when their tab is opened again.

The focused tab supplies the latest prompt. Claude and Codex remaining limits refresh independently of terminal activity, about every two minutes. The sidebar shows each window the provider returns. A missing window is marked `n/a`, expired readings are withheld, and older readings are marked cached.

## Notes card

The sidebar shows a Notes card fed by `~/.config/cmux/notes.md` (one note per
line, blank lines ignored, first 12 lines shown). The dashboard creates the file
if it is missing and refreshes its preview when it changes. Expand Notes to read it or click Edit to open the file in
your default editor. To keep the notes in an Obsidian vault, replace the file
with a symlink into the vault; the card then opens the note through Obsidian's
`obsidian://open` URI instead of a plain file URL.

## Dock and Pomodoro

`dock/pomodoro.html` is an offline Pomodoro timer sized for about a third of the
Dock (Space start/pause, R reset, S skip, 1/2/3 mode, arrow keys change the
minutes). The installer copies it to `~/.config/cmux/dock/` and, only if you do
not have one yet, writes `~/.config/cmux/dock.json` from `dock/dock.json.example`.
The Dock is a cmux beta feature: turn it on in Settings > Beta Features. cmux
uses `dock.json` to seed an empty Dock; after that it restores the saved Dock.

## Claude Code spinner words

`claude/spinner-verbs.json` holds the Turkish spinner words (Demleniyor,
Kervan yolda düzülüyor, Hayırlısı bekleniyor…). It is not installed
automatically; merge its `spinnerVerbs` key into `~/.claude/settings.json`.

## Updating the setup

After changing cmux settings, back up the local files and copy the desired
configuration into this repository. Do not commit session files, API tokens,
OAuth credentials, private URLs, or absolute home-directory paths.

See [SECURITY.md](SECURITY.md) for the dashboard's local credential and
session-data behavior.
