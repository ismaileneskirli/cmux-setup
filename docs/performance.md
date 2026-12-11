# Terminal latency and sidebar troubleshooting

## What changed on December 11, 2026

On one Mac running cmux 0.65.2, a new terminal ran its first command **462 ms sooner** and a focused terminal closed **32 ms sooner** after tuning. Each column reports the median of seven trials in a disposable workspace. The runs measured the combined shell and sidebar changes.

| Operation | Before | After | How it was timed |
|---|---:|---:|---|
| New terminal ready | 989 ms | 527 ms | From creating a focused tab until its shell ran a command that wrote a marker file |
| Command in a ready terminal | 28 ms | 25 ms | From sending a second command until its marker appeared |
| Close focused terminal | 108 ms | 76 ms | From invoking close until the cmux workspace tree confirmed the surface was gone |

The **Close Tab** menu took 130 ms median across six trials, including the accessibility action and disappearance check. A terminal with 14,000 lines of scrollback closed in 123 ms. Closing an idle Codex terminal after confirmation took 149 ms. The reported multi-second close did not reproduce. An intermediate run had one 2.24 s startup, and the final seven startups took 502–602 ms. [Raw trial timings in milliseconds](measurements/2026-12-11.json)

## Where to look next time

| Symptom | First check |
|---|---|
| A new terminal takes time to accept input | Inspect the NVM initialization in the login shell. The tuned profile reuses an installed Node version inside cmux and falls back to normal NVM resolution for aliases or other setups. It deduplicates completion directories. Verify both a clean login and a nested shell with an active Node version. [Shell excerpt](../config/cmux-nvm.zsh) |
| Submitting a prompt stalls | The old hook could wait two seconds for a dashboard refresh that took 6.46 s in one measurement. The current hook writes the prompt under its surface ID with a lock and atomic replacement. Feed it a local fixture to time it independently. [Prompt hook](../scripts/agent_prompt_pin.py) · [Regression tests](../scripts/tests/test_agent_prompt_pin.py) |
| The prompt follows the wrong tab or the working count sticks | The sidebar reads the focused tab, filters sessions to open surfaces, and compares the native status timestamp with the matching session’s hook timestamp. A completed Codex turn once still appeared as working until its newer Stop record was used. Switch between an agent tab and an empty terminal to verify the prompt. [Sidebar source](../config/productivity.js) |
| Limits are missing or look old | Check each provider’s last successful refresh and reset time. The worker polls each provider about every two minutes and merges Claude’s partial status-line updates per window. Codex identifies windows by duration. If the provider returns only a weekly window, the sidebar shows `5h n/a`. [Collector](../scripts/cmux-sidebar-dashboard) · [Claude status line](../claude/statusline-command.sh) |
| The sidebar works from a shell but stops refreshing on its own | The old launch agent could exit successfully when it failed to find the cmux CLI on its PATH. The current collector reads local state, limits transcript reads to a bounded tail of changed open sessions, and listens for prompt and note changes. Check that the provider timestamps advance across two polling cycles. [Launch agent](../launchd/com.eneskirli.cmux-sidebar-dashboard.plist.template) |

## Verify an installation

```sh
cmux config doctor
cmux sidebar validate productivity --json
launchctl print "gui/$(id -u)/com.eneskirli.cmux-sidebar-dashboard"
jq '{Claude: .Claude.at, Codex: .Codex.at}' ~/.cache/cmux-dashboard/sidebar-state.json
```

The installer deploys the sidebar and collector. The login-shell excerpt, prompt hook and Claude status line are separate workstation integrations. On a fresh machine, source the excerpt in place of the existing NVM initialization in `~/.zprofile`, point the Claude and Codex `UserPromptSubmit` hooks at `python3 /path/to/checkout/scripts/agent_prompt_pin.py`, and use or integrate the provided Claude status-line script. Change the source template in `config/productivity.js` when editing the layout. The collector regenerates the installed sidebar with local display data.

To repeat the timings, create a disposable workspace, keep one shell open, and open, exercise and close a second shell seven times. Record startup, ready-shell input, and confirmed closure separately. Use the same focus state and project directory in both runs, and keep the individual trials so occasional stalls stay visible.
