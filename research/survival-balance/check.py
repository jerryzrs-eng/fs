"""Check patch applicability against clean archives, then exercise the compiled modules."""

import json, subprocess, tarfile, io
from pathlib import Path

root = Path(__file__).resolve().parent
pin = json.loads((root / "pins.json").read_text())["candidate"]
for name, patches in [
    ("original", []),
    ("full", ["full-storage"]),
    ("rescue", ["last-adult"]),
    ("combined", ["full-storage", "last-adult"]),
]:
    dest = root / ".cache" / "checks" / name
    dest.mkdir(parents=True, exist_ok=True)
    data = subprocess.check_output(
        ["git", "archive", pin, "src/core", "src/systems", "src/config", "src/storage"],
        cwd=root.parents[1],
    )
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(dest, filter="data")
    if patches:
        # Standalone temporary repo makes git apply resolve paths at the archive root.
        subprocess.run(["git", "init", "-q", str(dest)], check=True)
        for args in [["--check"], []]:
            subprocess.run(
                [
                    "git",
                    "apply",
                    *args,
                    *[str(root / "patches" / (patch + ".patch")) for patch in patches],
                ],
                cwd=dest,
                check=True,
            )
    (dest / "index.ts").write_text(
        "export * from './src/systems/game';export * from './src/systems/combat';export * from './src/storage/codec'"
    )
    subprocess.run(
        [
            str(root.parents[1] / "node_modules/.bin/esbuild"),
            "index.ts",
            "--bundle",
            "--platform=node",
            "--format=esm",
            "--outfile=index.mjs",
        ],
        cwd=dest,
        check=True,
    )
subprocess.run(["node", "verify.mjs"], cwd=root, check=True)
