"""Reuse #31's validated schema-5 population and inventory fixture factory."""

from pathlib import Path
import subprocess

root = Path(__file__).resolve().parent
pin = "4b71a0a28dd8fad088a348afbed76cbd792c7230"
text = subprocess.check_output(
    ["git", "show", pin + ":research/survival-balance/stress.mjs"],
    cwd=root.parents[1],
    text=True,
)
target = root / ".cache/research/survival-balance/stress.mjs"
target.write_text(
    text.replace(
        "'./.cache/32/research/economy/engine.mjs'",
        "'../../D/research/economy/engine.mjs'",
    )
)
# Read-only #34 model. Embed the exact sources at build time, with no patches.
import io, tarfile

raid_pin = "ffc1d2bd7ee9ff70a372786ce1942dd8080e4c5c"
dest = root / ".cache/34"
dest.mkdir(exist_ok=True)
src = subprocess.check_output(
    [
        "git",
        "archive",
        raid_pin,
        "src/core",
        "src/systems",
        "src/config",
        "src/storage",
    ],
    cwd=root.parents[1],
)
with tarfile.open(fileobj=io.BytesIO(src)) as tar:
    tar.extractall(dest, filter="data")
(dest / "entry.ts").write_text(
    "export * from './src/systems/game';export * from './src/systems/raids';export * from './src/systems/entrance';export * from './src/storage/codec';export * from './src/config/balance';"
)
subprocess.run(
    [
        root.parents[1] / "node_modules/.bin/esbuild",
        "entry.ts",
        "--bundle",
        "--platform=node",
        "--format=esm",
        "--outfile=engine.mjs",
    ],
    cwd=dest,
    check=True,
)
