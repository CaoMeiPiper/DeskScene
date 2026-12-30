"""Package the standalone DeskScene skill, or check the published ZIP."""

import argparse
import io
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "deskscene"
ARCHIVE = SKILL.with_suffix(".zip")
CONTENTS = ("SKILL.md", "LICENSE", "agents/openai.yaml", "assets/night-shift.json")


def package():
    output = io.BytesIO()
    with ZipFile(output, "w") as archive:
        for name in CONTENTS:
            # Stable timestamps, permissions and line endings on all platforms.
            info = ZipInfo(f"{SKILL.name}/{name}")
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (SKILL / name).read_text(encoding="utf-8"))
    return output.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    expected = package()
    if parser.parse_args().check:
        if not ARCHIVE.is_file() or ARCHIVE.read_bytes() != expected:
            raise SystemExit("Rebuild skills/deskscene.zip with python3 scripts/pack-skill.py")
    else:
        ARCHIVE.write_bytes(expected)
    print(ARCHIVE.relative_to(ROOT), len(expected), "bytes")
