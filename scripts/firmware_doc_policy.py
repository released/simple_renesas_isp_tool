"""Shared public MCU build-copy policy; does not inspect internal build scripts."""
import json
from pathlib import Path
import re

_policy = json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
_patterns = [re.compile(pattern, re.IGNORECASE) for pattern in _policy['patterns']]


def check_firmware_build_copy(text, label):
    for number, line in enumerate(text.splitlines(), 1):
        if any(pattern.search(line) for pattern in _patterns):
            raise ValueError(label + ':' + str(number) + ': public firmware command-line build instruction')
