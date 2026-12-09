"""Export the exact #32 workload fixture after migration by the audited model."""
import subprocess
import sys
import tempfile
from pathlib import Path
tree, out = map(lambda x: Path(x).resolve(),sys.argv[1:])
ref = "2bef967ad241ec2396b1910d8ae3d8a83394270e"
target = "4a563b0f880d04b0443ddbb35d60ca769618b6e7"
assert subprocess.check_output(["git","rev-parse","HEAD"],text=True,cwd=tree).strip() == target
with tempfile.TemporaryDirectory(prefix=".audit-fixture-",dir=tree) as d:
    temp=Path(d)
    for name in ("fixtures.mjs","small-v4.json","large-v4.json"):
        (temp/name).write_bytes(subprocess.check_output(["git","show",f"{ref}:scripts/presentation-bench/{name}"],cwd=tree))
    script=temp/"export.mjs"
    script.write_text("""import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {fixtures} from './fixtures.mjs'
const save=(await fixtures())[96]
const s=JSON.parse(save).state
assert.equal(s.version,6)
assert.equal(s.residents.length,96)
assert.equal(s.rooms.length,183)
await writeFile(process.argv[2],save)
""")
    subprocess.run(["node",script,out],cwd=tree,check=True)
