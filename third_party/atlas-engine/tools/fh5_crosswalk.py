#!/usr/bin/env python3
"""Audit FH5 identity-source coverage; build-time evidence tooling only."""
import json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

def official(path):
    rows=[]
    for line in Path(path).read_text(errors="replace").splitlines():
        if not (line.startswith("|") and line.count("|") >= 6): continue
        if "|Car Model|" in line or "| ---" in line: continue
        cells=[x.strip() for x in line.strip("|").split("|")]
        if len(cells) >= 6 and cells[-1].isdigit(): rows.append({"name":cells[0],"id":cells[-1]})
    return rows

def independent(path):
    lines=Path(path).read_text(errors="replace").splitlines()
    start=next(i for i,x in enumerate(lines) if x.startswith("* **Abarth**"))
    return [x.strip()[2:].strip() for x in lines[start:] if x.strip().startswith("+ ")]

def norm(value):
    value=unicodedata.normalize("NFKC",value).lower().replace("’","'").replace("“","\"").replace("”","\"")
    return re.sub(r"[^a-z0-9]+", "", value)

def main():
    if len(sys.argv) != 4:
        raise SystemExit("usage: fh5_crosswalk.py official.md independent.md output.json")
    official_rows=official(sys.argv[1]); independent_rows=independent(sys.argv[2])
    oc=Counter(norm(x["name"]) for x in official_rows); ic=Counter(norm(x) for x in independent_rows)
    report={
        "official_rows":len(official_rows),
        "official_unique_ids":len({x["id"] for x in official_rows}),
        "independent_bullets":len(independent_rows),
        "independent_unique_names":len(ic),
        "independent_duplicate_entries":sum(n-1 for n in ic.values() if n>1),
        "lexical_official_only":sorted({x["name"] for x in official_rows if norm(x["name"]) not in ic}),
        "lexical_independent_only":sorted({x for x in independent_rows if norm(x) not in oc}),
        "status":"blocked_pending_manual_variant_mapping_and_duplicate_block_removal"
    }
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
if __name__ == "__main__": main()
