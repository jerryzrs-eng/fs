"""Extract the failing replay's clock, visibility and model observations from a Playwright report ZIP."""
import hashlib
import io
import json
import sys
from pathlib import Path
from zipfile import ZipFile
archive, destination = map(Path,sys.argv[1:])
def decode(value):
    if value.get("v") == "null":
        return None
    if "o" in value:
        return {row["k"]:decode(row["v"]) for row in value["o"]}
    if "a" in value:
        return [decode(row) for row in value["a"]]
    for key in ("n","s","b","v"):
        if key in value:
            return value[key]
with ZipFile(archive) as outer:
    entry, = [p for p in outer.namelist() if p.startswith("playwright-report/data/") and p.endswith(".zip")]
    raw = outer.read(entry)
with ZipFile(io.BytesIO(raw)) as trace:
    def rows(n):
        return [json.loads(line) for line in trace.read(n).splitlines()]
    steps = rows("test.trace")
    start = next(x for x in steps if x.get("title")=="v2 · 抵达相邻房间 1")
    end = next(x for x in steps if x.get("type")=="after" and x.get("callId")==start["callId"])
    records=rows("1-trace.trace")
    after={x["callId"]:x for x in records if x["type"]=="after"}
    observed=[]
    for b in records:
        if b.get("type")!="before" or b.get("method")!="evaluateExpression" or not start["startTime"]-800<b["startTime"]<end["endTime"]:
            continue
        expr=b["params"]["expression"]
        a=after.get(b["callId"],{})
        value=decode(a.get("result",{}).get("value",{}))
        item={"offsetMs":round(b["startTime"]-start["startTime"]),"call":b["callId"]}
        if "Date.now =" in expr:
            item["setClock"]=b["params"]["arg"]["value"]["n"]
        elif "visibilityState" in expr:
            item["visibility"]=value
        elif "__shelterSnapshot" in expr:
            if isinstance(value,dict):
                item["lastTick"]=value["lastTick"]
                item["raid"]={k:value["raid"].get(k) for k in ("phase","roomId","targetId","remaining")}
            else:
                item["completed"]=bool(a)
        else: continue
        observed.append(item)
out={"githubArtifact":15696152795,"artifactSha256":hashlib.sha256(archive.read_bytes()).hexdigest(),"traceSha256":hashlib.sha256(raw).hexdigest(),
     "step":start["title"],"elapsedMs":round(end["endTime"]-start["startTime"]),"observed":observed}
destination.write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n")
