#!/usr/bin/env python3
"""Regenerate the Tomato King's Persian voice files with edge-tts.

Requires:  pip install edge-tts        (uses Microsoft's online neural voices)
Usage:     python scripts/generate-voices.py [line-id ...]

Voices (fa-IR, real Persian pronunciation):
  - King:     fa-IR-FaridNeural  (male)
  - Narrator: fa-IR-DilaraNeural (female) — lines with "speaker": "narrator"

Every line in src/game/dialogue.json is synthesized from its ``text`` field
and written to src/assets/voice/<id>.mp3. To use your own recordings instead,
just overwrite the mp3 files with the same names (they are inlined in the build).
"""
import asyncio
import json
import os
import sys

try:
    import edge_tts
except ImportError:
    print("edge-tts is not installed. Run:  pip install edge-tts", file=sys.stderr)
    raise SystemExit(1)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "src", "assets", "voice")

VOICES = {
    "king": "fa-IR-FaridNeural",
    "narrator": "fa-IR-DilaraNeural",
}

# Small rate/pitch tweaks so the same voice still fits each emotion.
STYLE = {
    "neutral": ("+0%", "+0Hz"),
    "narrator": ("-5%", "-2Hz"),
    "proud": ("-2%", "-2Hz"),
    "angry": ("+8%", "+3Hz"),
    "shock": ("+10%", "+12Hz"),
    "scared": ("+12%", "+10Hz"),
    "pain": ("+4%", "+6Hz"),
    "happy": ("+6%", "+4Hz"),
    "laugh": ("+4%", "+2Hz"),
    "sad": ("-8%", "-6Hz"),
}


async def synth(key: str, text: str, voice: str, rate: str, pitch: str, out: str) -> None:
    last = None
    for attempt in range(3):
        try:
            await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(out)
            return
        except Exception as exc:  # network hiccup: retry a couple of times
            last = exc
            await asyncio.sleep(1.5 * (attempt + 1))
    raise last  # type: ignore[misc]


async def main() -> int:
    lines = json.load(open(os.path.join(ROOT, "src", "game", "dialogue.json"), encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    failed = []
    for key, line in lines.items():
        if only and key not in only:
            continue
        speaker = line.get("speaker", "king")
        voice = VOICES.get(speaker, VOICES["king"])
        emotion = line.get("emotion", "neutral")
        rate, pitch = STYLE.get("narrator" if speaker == "narrator" else emotion, STYLE["neutral"])
        out = os.path.join(OUT, f"{key}.mp3")
        try:
            await synth(key, line["text"], voice, rate, pitch, out)
            print("generated", key, f"({voice})", os.path.getsize(out), "bytes")
        except Exception as exc:  # keep going so one failed line doesn't block the rest
            failed.append(key)
            print("FAILED", key, exc, file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
