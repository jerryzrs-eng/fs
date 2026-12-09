"""Match both published ZIPs to the pinned manifest and optional clean local rebuild."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile

p = argparse.ArgumentParser()
p.add_argument("tree", type=Path)
p.add_argument("--rebuilt", type=Path, help="fresh 9a08a64 worktree after building both flavors")
p.add_argument("--extract", type=Path, help="new, empty directory for the verified Production ZIP")
args = p.parse_args()
tree = args.tree.resolve()
head = "4a563b0f880d04b0443ddbb35d60ca769618b6e7"
source = "9a08a64dd8d8ae650c910bf2983092bf85f07312"
def revision(root):
    return subprocess.check_output(["git", "rev-parse", "HEAD"],cwd=root,text=True).strip()
def digest(data):
    return hashlib.sha256(data).hexdigest()
assert revision(tree) == head
assert not subprocess.check_output(["git", "diff", source, head, "--", "src", "public", "package.json", "package-lock.json", "vite.config.ts", "index.html"],cwd=tree)
manifest = json.loads((tree / "delivery/v0.3.3-unified.json").read_text())
assert manifest["source"] == source and manifest["schema"] == 6
if args.rebuilt:
    assert revision(args.rebuilt) == source
for flavor, directory in [("production","dist"),("qa","dist-test-console")]:
    info = manifest[flavor]
    path = tree / "delivery" / info["filename"]
    assert digest(path.read_bytes()) == info["sha256"]
    with ZipFile(path) as zipfile:
        names = [i.filename for i in zipfile.infolist() if not i.is_dir()]
        assert len(names) == len(set(names)) == info["files"]
        assert all(not Path(n).is_absolute() and ".." not in Path(n).parts for n in names)
        assert digest(zipfile.read(info["entry"].removeprefix("./"))) == info["entrySha256"]
        if args.rebuilt:
            root = args.rebuilt / directory
            files = {f.relative_to(root).as_posix() for f in root.rglob("*") if f.is_file()}
            assert files == set(names), (flavor, files ^ set(names))
            assert all(zipfile.read(n) == (root/n).read_bytes() for n in names)
            info["independentlyMatchedFiles"] = len(names)
        if args.extract and flavor == "production":
            args.extract.mkdir(exist_ok=True,parents=True)
            if any(args.extract.iterdir()):
                raise SystemExit("Use an empty extraction directory in a new worktree")
            zipfile.extractall(args.extract)
print(json.dumps(manifest,indent=2))
