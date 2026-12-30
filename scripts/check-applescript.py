"""Compile the Finder handlers as AppleScript without sending either handler to Finder."""
import ast
import pathlib
import re
import subprocess
import tempfile

source = (pathlib.Path(__file__).resolve().parents[1] / "src-tauri/native/mac.m").read_text()
handlers = re.findall(r'NSString\s*\*\s*script\s*=\s*@((?:"(?:[^"\\]|\\.)*"\s*)+);', source)
assert len(handlers) == 2, 'Finder handlers missing'
with tempfile.TemporaryDirectory() as root:
    for index, code in enumerate(handlers):
        path = pathlib.Path(root) / f'finder-{index}.applescript'
        path.write_text(ast.literal_eval('(' + code + ')'))
        subprocess.run(['/usr/bin/osacompile', '-o', str(path.with_suffix('.scpt')), str(path)], check=True)
        print("Compiled", path.name)
