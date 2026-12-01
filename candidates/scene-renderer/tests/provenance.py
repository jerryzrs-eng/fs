"""Verify the editable source art and vendored code against three pinned commits."""
import hashlib, json, subprocess
from pathlib import Path
root = Path(__file__).resolve().parents[1]
repo = root.parents[1]
stable = '4a5f20f6339ca25584d47c4d4e3744cb8c68a35e'
art = '746c930c0bed81fa934959a69d669e82e10c2a85'
rig = '7869df763d2aaa7bdb3355fef9abad8bdd8420dc'
records = []
for path in sorted([*root.joinpath('assets').glob('*.svg'), *root.joinpath('people').glob('*'), *root.joinpath('vendor').glob('*')]):
    here = path.relative_to(root).as_posix()
    if path.name == 'tileback.svg':
        rev, origin = art, 'candidates/future-art/svg/fauna-tileback.svg'
    elif here.startswith('assets/') and path.name != 'parts.svg':
        rev, origin = stable, 'public/assets/art/' + path.name
    else:
        suffix = path.name if here.startswith('people/') else here
        rev, origin = rig, 'candidates/character-renderer/' + suffix
    blob = subprocess.check_output(['git', '-C', str(repo), 'show', rev + ':' + origin])
    assert blob == path.read_bytes(), here
    records.append(dict(file=here, commit=rev, source=origin, sha256=hashlib.sha256(blob).hexdigest(), bytes=len(blob)))
(root / 'sources.json').write_text(json.dumps(records, indent=2) + '\n')
print(len(records), 'pinned files verified')
