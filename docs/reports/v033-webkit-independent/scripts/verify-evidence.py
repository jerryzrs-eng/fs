#!/usr/bin/env python3
"""Verify the v0.3.3 WebKit stability evidence chain without network access."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ARCHIVE_SHA = 'f8c1166510e39af02bfa7a467b4e9ad77c0f49adb6f4fb060ae524ad84b02368'
BUILD_SHA = 'a33e38aa661b3c7935d1f76b0c82053e23c4df48'
CAPTURE_SHA = 'a5566ce5b84e0937e1c8e326aec9a2ef4fc92393'
PROD_SHA = '137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d'
QA_SHA = '9d68c9d0990ca0f4f4d23d24e85e8107c63b7f7029bfe0b4f210d458d5dddbea'
SAVE_SHA = '794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997'
EXPECTED = {
    'production': (PROD_SHA, './assets/index-BMro6Plk.js', '0145619f752e1eff9997f4279f6a545f60ab4e59a80f5cbc5e504ad713136dd8'),
    'qa': (QA_SHA, './assets/index-Bm0XsEgE.js', '5629e8a1005bba5d81fe48a0212be33984b9a18b7913586862c8a2d28226b873'),
}

def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('--extracted', type=Path, help='Extracted evidence package for checkpoint comparison')
    a = p.parse_args()
    report: dict[str, object] = {}
    raw = a.archive.read_bytes()
    report['archiveSha256'] = digest(raw)
    assert report['archiveSha256'] == ARCHIVE_SHA, 'outer archive SHA mismatch'
    with ZipFile(a.archive) as z:
        names = set(z.namelist())
        sums = z.read('SHA256SUMS').decode('utf-8').splitlines()
        checked = 0
        for line in sums:
            if not line.strip():
                continue
            expected, name = line.split(None, 1)
            name = name.lstrip('*')
            assert digest(z.read(name)) == expected, 'SHA256SUMS mismatch: ' + name
            checked += 1
        report['internalFilesVerified'] = checked
        manifest = json.loads(z.read('delivery/v0.3.3-unified.json'))
        assert manifest['source'] == BUILD_SHA
        report['buildSource'] = manifest['source']
        for kind, (archive_sha, entry, entry_sha) in EXPECTED.items():
            package = z.read('delivery/ridgepost-v0.3.3-' + kind + '.zip')
            assert digest(package) == archive_sha, kind + ' ZIP SHA mismatch'
            with ZipFile(__import__('io').BytesIO(package)) as game:
                assert digest(game.read(entry.lstrip('./'))) == entry_sha
            assert manifest[kind]['sha256'] == archive_sha
            report[kind] = {'sha256': archive_sha, 'entry': entry, 'entrySha256': entry_sha}
        report['original96SaveSha256'] = digest(z.read('da-input/large96-save.json'))
        assert report['original96SaveSha256'] == SAVE_SHA

    if a.extracted:
        root = a.extracted / 'final-run'
        sets: dict[str, dict[tuple[str, str], dict]] = {}
        for name, folder in {
            'webkit-classic': 'parity-final-webkit',
            'webkit-v2': 'parity-final-webkit-v2',
            'linux-chromium': 'parity-final-chromium',
            'windows-chromium': 'parity-final-windows',
        }.items():
            points: dict[tuple[str, str], dict] = {}
            for f in (root / folder).glob('*.json'):
                doc = json.loads(f.read_text(encoding='utf-8'))
                for c in doc['checkpoints']:
                    points[(doc['scenario'], c['label'])] = c
            sets[name] = points
        base = sets['webkit-classic']
        comparisons = {}
        for name, points in sets.items():
            if name == 'webkit-classic':
                continue
            common = set(base) & set(points)
            diffs = [k for k in common if base[k]['sha256'] != points[k]['sha256']
                     or base[k]['lastTick'] != points[k]['lastTick']]
            comparisons[name] = {'common': len(common), 'differences': len(diffs)}
            assert not diffs, 'state parity mismatch vs webkit-classic: ' + repr(diffs[:3])
        report['stateCheckpoints'] = comparisons
    print(json.dumps(report, indent=2, ensure_ascii=False))

if __name__ == '__main__':
    main()
