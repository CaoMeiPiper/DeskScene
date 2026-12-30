"""Create a local, deduplicated inventory from the two locked dependency graphs."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
licenses = {}
entries = {}


def register(tag, package, path, declared, source):
    key = f'{tag} {package}'
    license_keys = []
    for doc in sorted(path.iterdir()):
        if not doc.name.upper().startswith(('LICENSE', 'COPYING', 'NOTICE', 'LICENCE', 'COPYRIGHT')) or not doc.is_file():
            continue
        text = doc.read_text(errors='replace').strip().replace('\r\n', '\n')
        if text and len(text) < 150000:
            licenses.setdefault(text, len(licenses)+1)
            license_keys.append(str(licenses[text]))
    refs = ', '.join(license_keys)
    note = f'  [texts {refs}]' if refs else ''
    entries[key] = f'{key}  {declared or ""}{note}\n    {source}'


def rust(target):
    output = subprocess.check_output([
        'cargo', 'metadata', '--format-version=1', '--offline', '--locked',
        '--filter-platform', target, '--features', 'custom-protocol'
    ], cwd=ROOT/'src-tauri')
    metadata = json.loads(output)
    nodes = {n['id']: n for n in metadata['resolve']['nodes']}
    stack = [metadata['resolve']['root']]
    seen = set()
    while stack:
        node = stack.pop()
        if node in seen:
            continue
        seen.add(node)
        for dep in nodes[node]['deps']:
            if any(k['kind'] is None for k in dep['dep_kinds']):
                stack.append(dep['pkg'])
    for pkg in metadata['packages']:
        if pkg['id'] not in seen or not pkg['source']:
            continue
        package = pkg['name'] + '@' + pkg['version']
        if 'Rust '+package not in entries:
            register('Rust', package, Path(pkg['manifest_path']).parent, pkg['license'], 'https://crates.io/crates/'+pkg['name']+'/'+pkg['version'])


for triple in ['aarch64-apple-darwin', 'x86_64-apple-darwin', 'x86_64-pc-windows-gnullvm','aarch64-pc-windows-gnullvm']:
    rust(triple)
for path, item in json.loads((ROOT/'package-lock.json').read_text())['packages'].items():
    if not path or item.get('dev') or not (ROOT/path).exists():
        continue
    name = path.split('node_modules/')[-1]
    register('npm', name+'@'+item['version'], ROOT/path, item.get('license'), 'https://www.npmjs.com/package/'+name)

lines = [
    'DeskScene — third-party notices',
    'This index covers direct and transitive runtime dependencies of the desktop builds. Some packages are platform-specific. License documents published with the packages are deduplicated below.',
    'Windows builds also include the Microsoft WebView2 Loader. See WebView2-LICENSE.txt.',
    *[entries[k] for k in sorted(entries)],
    *[f'----- License text {i} -----\n\n{text}' for text, i in licenses.items()]
]
doc = ROOT / 'docs' / 'THIRD_PARTY_NOTICES.txt'
doc.write_text('\n\n'.join(lines)+'\n')
print(f'{len(entries)} dependencies, {len(licenses)} unique documents. {doc.stat().st_size} bytes.')
