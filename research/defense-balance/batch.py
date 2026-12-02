"""Run independent paired campaigns on up to three cores, store deterministic gzip."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, gzip, subprocess, os

os.chdir(Path(__file__).resolve().parent)
n = int(
    subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            "import {scenarios} from './design.mjs';console.log(scenarios().length)",
        ]
    )
)
jobs = [(i, seed) for i in range(n) for seed in [731, 7331, 41819]]


def run(job):
    i, seed = job
    subprocess.run(["node", "campaign.mjs", str(i), str(seed)], check=True)
    return json.loads(Path(f".cache/runs/{i}-{seed}.json").read_text())


with ThreadPoolExecutor(max_workers=3) as pool:
    rows = list(pool.map(run, jobs))
Path("results/campaigns.json.gz").write_bytes(
    gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
)
print(len(rows), "campaigns", sum(len(r["raids"]) for r in rows), "natural raids")
