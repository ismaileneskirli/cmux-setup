#!/usr/bin/env python3
"""Record the latest Claude Code or Codex prompt for the cmux sidebar.

Wired to Claude's UserPromptSubmit hook (~/.claude/settings.json) and Codex's
user_prompt_submit hook (~/.codex/hooks.json). It writes the prompt into
~/.config/cmux/agent-prompts.json keyed by surface id. The sidebar refreshes independently through launchd.
"""

from __future__ import annotations

import json
import os
import re
import fcntl
import tempfile
import subprocess
import sys
import time
from typing import Any, Mapping


DEFAULT_MAX_LENGTH = 4096
MAX_ENTRIES = 60
CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f-\x9f]")
WHITESPACE = re.compile(r"\s+")

STORE_PATH = os.path.expanduser("~/.config/cmux/agent-prompts.json")


def clean_prompt(payload: Mapping[str, Any], environ: Mapping[str, str]) -> str:
    prompt = payload.get("prompt") or payload.get("user_prompt") or ""
    if not isinstance(prompt, str):
        return ""

    prompt = WHITESPACE.sub(" ", CONTROL_CHARACTERS.sub(" ", prompt)).strip()
    if not prompt:
        return ""

    try:
        max_length = max(
            10, int(environ.get("AGENT_PROMPT_PIN_LENGTH", DEFAULT_MAX_LENGTH))
        )
    except ValueError:
        max_length = DEFAULT_MAX_LENGTH

    if len(prompt) > max_length:
        prompt = f"{prompt[: max_length - 1].rstrip()}…"

    return prompt


def agent_name(payload: Mapping[str, Any], environ: Mapping[str, str]) -> str:
    model = payload.get("model")
    if environ.get("CODEX_THREAD_ID") or (
        isinstance(model, str) and model.startswith("gpt-")
    ):
        return "Codex"
    if environ.get("CLAUDE_CODE_SESSION_ID"):
        return "Claude"
    return "Agent"


def load_store() -> dict:
    try:
        with open(STORE_PATH, encoding="utf-8") as handle:
            store = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return {}
    return store if isinstance(store, dict) else {}


def prune(store: dict) -> dict:
    entries = [(k, v) for k, v in store.items() if isinstance(v, dict)]
    entries.sort(key=lambda item: item[1].get("at", 0), reverse=True)
    return dict(entries[:MAX_ENTRIES])


def write_atomic(path: str, content: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=os.path.dirname(path), delete=False, encoding="utf-8") as handle:
        handle.write(content)
    os.replace(handle.name, path)


def main() -> int:
    try:
        payload = json.load(sys.stdin)
        prompt = clean_prompt(payload, os.environ)
        surface_id = os.environ.get("CMUX_SURFACE_ID")
        if not prompt or not surface_id:
            return 0

        os.makedirs(os.path.dirname(STORE_PATH), exist_ok=True)
        with open(STORE_PATH + ".lock", "a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            store = load_store()
            store[surface_id] = {
                "agent": agent_name(payload, os.environ),
                "prompt": prompt,
                "at": int(time.time()),
            }
            store = prune(store)

            write_atomic(STORE_PATH, json.dumps(store, ensure_ascii=False, indent=2))
        notes = os.path.expanduser("~/.config/cmux/notes.md")
        cache = os.path.join(os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache"),
                             "cmux-dashboard", "notes-preview.json")
        if os.path.isfile(notes) and (not os.path.isfile(cache) or os.path.getmtime(notes) > os.path.getmtime(cache)):
            subprocess.Popen([os.path.expanduser("~/.local/bin/cmux-sidebar-dashboard"), "--notes-only"],
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL, start_new_session=True)
    except (json.JSONDecodeError, OSError, ValueError):
        # A display helper must never interrupt or slow down the agent.
        pass

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
