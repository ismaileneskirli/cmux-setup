#!/usr/bin/env python3
"""Regression checks for the cmux UserPromptSubmit hook."""
import concurrent.futures
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import agent_prompt_pin as pin


class PromptPinTest(unittest.TestCase):
    def test_clean_and_bound_display_text(self):
        self.assertEqual(pin.clean_prompt({"prompt": "Fix the\n\tcheckout"}, {}), "Fix the checkout")
        self.assertEqual(pin.clean_prompt({"user_prompt": "safe\x07 title"}, {}), "safe title")
        self.assertEqual(pin.clean_prompt({"prompt": " "}, {}), "")
        self.assertEqual(pin.clean_prompt({"prompt": "abcdefghijklmnopqrstuvwxyz"},
                                          {"AGENT_PROMPT_PIN_LENGTH": "12"}), "abcdefghijk…")

    def test_parallel_prompts_are_recorded_without_waiting_for_dashboard(self):
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            worker = home / ".local/bin/cmux-sidebar-dashboard"
            worker.parent.mkdir(parents=True)
            worker.write_text('#!/bin/sh\ntouch "$HOME/worker-called"\n')
            worker.chmod(0o700)

            def submit(index):
                subprocess.run([sys.executable, pin.__file__], input=json.dumps({"prompt": f"prompt {index}"}),
                               env=dict(os.environ, HOME=folder, CMUX_SURFACE_ID=f"surface-{index}"),
                               text=True, check=True)

            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(submit, range(8)))
            store = home / ".config/cmux/agent-prompts.json"
            saved = json.loads(store.read_text())
            self.assertEqual({key: item["prompt"] for key, item in saved.items()},
                             {f"surface-{i}": f"prompt {i}" for i in range(8)})
            self.assertEqual(store.stat().st_mode & 0o077, 0)
            self.assertFalse((home / "worker-called").exists())


if __name__ == "__main__":
    unittest.main()
