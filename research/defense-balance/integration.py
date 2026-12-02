"""Compile an untouched integration revision and run the strict black-box scenarios."""

import io, tarfile, re, subprocess, sys
from pathlib import Path

root = Path(__file__).resolve().parent
sha = sys.argv[1]
if not re.fullmatch(r"[0-9a-f]{40}", sha):
    raise ValueError("Pass the full integration SHA")
dest = root / ".cache" / sha
data = subprocess.check_output(["git", "archive", sha, "src"], cwd=root.parents[1])
with tarfile.open(fileobj=io.BytesIO(data)) as archive:
    archive.extractall(dest, filter="data")
(dest / "entry.ts").write_text(
    ";".join(
        "export * from './src/" + p + "'"
        for p in [
            "systems/game",
            "systems/raids",
            "systems/combat",
            "storage/codec",
            "storage/save",
            "config/balance",
            "systems/people",
        ]
    )
)
subprocess.run(
    [
        root.parents[1] / "node_modules/.bin/esbuild",
        "entry.ts",
        "--bundle",
        "--format=esm",
        "--platform=node",
        "--outfile=model.mjs",
    ],
    cwd=dest,
    check=True,
)
subprocess.run(
    [
        "node",
        "checks.mjs",
        dest / "model.mjs",
        root / "results" / ("integration-" + sha + ".json"),
    ],
    cwd=root,
    check=True,
)
