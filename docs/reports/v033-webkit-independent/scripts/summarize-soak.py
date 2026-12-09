#!/usr/bin/env python3
"""Summarize the 15-minute soak artifacts produced by the pinned DA harness."""
from __future__ import annotations
import argparse
import gzip
import json
from pathlib import Path

def pct(values: list[float], p: float) -> float:
    return sorted(values)[max(0, -1 + round(len(values) * p))]

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('outputs', nargs='+', type=Path, help='Soak output directories')
    a = ap.parse_args()
    print('| run | mode | samples | draws | P50/P95/P99 ms | >50 ms | hidden chunks/voices | candidate cache at Classic release | errors |')
    print('|---|---|---:|---:|---:|---:|---|---:|---|')
    for folder in a.outputs:
        files = list(folder.glob('*-webkit-soak.json.gz'))
        if not files:
            print('|', folder.name, '| no result | | | | | | | |')
            continue
        doc = json.loads(gzip.open(files[0], 'rt', encoding='utf-8').read())
        result = doc['results'][0]
        samples = result['samples']
        drawn = [v for s in samples for v in s['raw']['drawn']]
        hidden = result.get('afterHide', {}).get('diagnostics', {}).get('resources', {})
        release = result.get('release') or {}
        cache = release.get('diagnostics', {}).get('memoryEstimate', {}).get('candidateCacheBytes')
        mode = result['mode']
        print('| {name} | {mode} | {samples} | {n} | {a}/{b}/{c} | {over:.2%} | {hc}/{hv} | {cache} | {err} |'.format(
            name=folder.name, mode=mode, samples=len(samples), n=len(drawn),
            a=pct(drawn, .5), b=pct(drawn, .95), c=pct(drawn, .99),
            over=sum(v > 50 for v in drawn) / max(1, len(drawn)),
            hc=hidden.get('scene', {}).get('chunks', 'n/a'),
            hv=hidden.get('audio', {}).get('voices', 'n/a'),
            cache=cache if cache is not None else 'n/a',
            err=len(doc.get('errors', []))))

if __name__ == '__main__':
    main()
