"""Task 2 spike: configure the scottturner-dev sandbox so the Tall Text control
renders on a real work item form.

Steps (idempotent; safe to re-run):
  1. Independently verify the extension is installed (extmgmt API).
  2. Ensure an inherited process 'Agile-TallText' exists (system Agile is locked).
  3. Move project 'sandbox' onto it; if migration is rejected, create project 'lab'
     on the inherited process instead.
  4. Ensure plainText field 'Tall Text Probe' (Custom.TallTextProbe) exists and is
     attached to the inherited User Story type.
  5. Place the Tall Text CONTRIBUTION control on the User Story Details layout.
     This verifies the contribution-control payload shape flagged in the plan risks.
  6. Create a User Story pre-filled with multiline probe text and print its URL.

Sandbox org only. Never point this at a production org.
"""
from __future__ import annotations

import base64
import json
import os
import sys
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=True)
sys.stdout.reconfigure(encoding="utf-8")

ORG = "scottturner-dev"
PROJECT = "sandbox"
FALLBACK_PROJECT = "lab"
PROCESS_NAME = "Agile-TallText"
FIELD_REF = "Custom.TallTextProbe"
FIELD_NAME = "Tall Text Probe"
CONTRIBUTION_ID = "scott-turner.tall-text.tall-text-control"
GROUP_LABEL = "Tall Text Probe"

PAT = os.environ["TALLTEXT_DEV_PAT"]
TOK = base64.b64encode(f":{PAT}".encode()).decode()
H = {"Authorization": f"Basic {TOK}", "Content-Type": "application/json"}
BASE = f"https://dev.azure.com/{ORG}"

PROBE_TEXT = (
    "Line one: Tall Text probe content.\n"
    "Line two: this text exists to prove multiline rendering.\n"
    "Line three: a URL for later linkify work: https://example.com/probe\n"
    "Line four: if you can read this without an ellipsis, the control works."
)


def die(msg: str) -> None:
    print(f"  [FAIL] {msg}")
    sys.exit(1)


def step1_verify_extension() -> None:
    url = (f"https://extmgmt.dev.azure.com/{ORG}/_apis/extensionmanagement/"
           f"installedextensionsbyname/scott-turner/tall-text?api-version=7.1-preview.1")
    r = requests.get(url, headers=H, timeout=30)
    if r.status_code != 200:
        die(f"extension not installed (HTTP {r.status_code}); install it first")
    flags = r.json().get("installState", {}).get("flags", "")
    print(f"  [ok] extension installed (flags: {flags or 'none'})")


def step2_inherited_process() -> str:
    r = requests.get(f"{BASE}/_apis/work/processes?api-version=7.1-preview.2", headers=H, timeout=30)
    r.raise_for_status()
    procs = {p["name"]: p for p in r.json()["value"]}
    if PROCESS_NAME in procs:
        print(f"  [ok] inherited process exists ({procs[PROCESS_NAME]['typeId']})")
        return procs[PROCESS_NAME]["typeId"]
    agile = procs.get("Agile")
    if not agile:
        die("system Agile process not found")
    r = requests.post(f"{BASE}/_apis/work/processes?api-version=7.1-preview.2", headers=H,
                      data=json.dumps({"name": PROCESS_NAME,
                                       "parentProcessTypeId": agile["typeId"],
                                       "description": "Inherited Agile for Tall Text testing"}),
                      timeout=30)
    if r.status_code not in (200, 201):
        die(f"create inherited process: HTTP {r.status_code} {r.text[:200]}")
    type_id = r.json()["typeId"]
    print(f"  [created] inherited process {PROCESS_NAME} ({type_id})")
    return type_id


def step3_project_on_process(proc_id: str) -> str:
    r = requests.get(f"{BASE}/_apis/projects/{PROJECT}?includeCapabilities=true&api-version=7.1",
                     headers=H, timeout=30)
    if r.status_code == 200:
        proj = r.json()
        current = proj.get("capabilities", {}).get("processTemplate", {}).get("templateTypeId")
        if current == proc_id:
            print(f"  [ok] project '{PROJECT}' already on {PROCESS_NAME}")
            return PROJECT
        patch = requests.patch(f"{BASE}/_apis/projects/{proj['id']}?api-version=7.1", headers=H,
                               data=json.dumps({"capabilities": {"processTemplate": {"templateTypeId": proc_id}}}),
                               timeout=30)
        if patch.status_code in (200, 202):
            time.sleep(3)
            print(f"  [ok] project '{PROJECT}' migrated to {PROCESS_NAME}")
            return PROJECT
        print(f"  [warn] migration rejected (HTTP {patch.status_code}); falling back to project '{FALLBACK_PROJECT}'")
    r = requests.get(f"{BASE}/_apis/projects/{FALLBACK_PROJECT}?api-version=7.1", headers=H, timeout=30)
    if r.status_code == 200:
        print(f"  [ok] fallback project '{FALLBACK_PROJECT}' exists")
        return FALLBACK_PROJECT
    body = {"name": FALLBACK_PROJECT, "description": "Tall Text test bench", "visibility": "private",
            "capabilities": {"versioncontrol": {"sourceControlType": "Git"},
                             "processTemplate": {"templateTypeId": proc_id}}}
    r = requests.post(f"{BASE}/_apis/projects?api-version=7.1", headers=H, data=json.dumps(body), timeout=30)
    if r.status_code not in (200, 202):
        die(f"create fallback project: HTTP {r.status_code} {r.text[:200]}")
    for _ in range(30):
        time.sleep(2)
        chk = requests.get(f"{BASE}/_apis/projects/{FALLBACK_PROJECT}?api-version=7.1", headers=H, timeout=30)
        if chk.status_code == 200 and chk.json().get("state") == "wellFormed":
            print(f"  [created] project '{FALLBACK_PROJECT}' on {PROCESS_NAME}")
            return FALLBACK_PROJECT
    die("fallback project never reached wellFormed state")
    return FALLBACK_PROJECT


def step4_field_and_type(proc_id: str) -> str:
    r = requests.get(f"{BASE}/_apis/wit/fields/{FIELD_REF}?api-version=7.1", headers=H, timeout=30)
    if r.status_code == 200:
        print(f"  [ok] field {FIELD_REF} exists ({r.json().get('type')})")
    else:
        r = requests.post(f"{BASE}/_apis/wit/fields?api-version=7.1", headers=H,
                          data=json.dumps({"name": FIELD_NAME, "referenceName": FIELD_REF,
                                           "type": "plainText", "usage": "workItem"}),
                          timeout=30)
        if r.status_code not in (200, 201):
            die(f"create field: HTTP {r.status_code} {r.text[:200]}")
        print(f"  [created] field {FIELD_REF} (plainText)")

    r = requests.get(f"{BASE}/_apis/work/processes/{proc_id}/workitemtypes?api-version=7.1-preview.2",
                     headers=H, timeout=30)
    r.raise_for_status()
    types = r.json()["value"]
    derived = next((t for t in types if t["name"] == "User Story" and t.get("customization") == "inherited"), None)
    if derived:
        wit_ref = derived["referenceName"]
        print(f"  [ok] inherited User Story exists ({wit_ref})")
    else:
        system = next(t for t in types if t["name"] == "User Story")
        body = {"inheritsFrom": system["referenceName"], "color": system.get("color", "009CCC"),
                "icon": system.get("icon", "icon_book"), "isDisabled": False}
        r = requests.post(f"{BASE}/_apis/work/processes/{proc_id}/workitemtypes?api-version=7.1-preview.2",
                          headers=H, data=json.dumps(body), timeout=30)
        if r.status_code not in (200, 201):
            body["name"] = "User Story"
            r = requests.post(f"{BASE}/_apis/work/processes/{proc_id}/workitemtypes?api-version=7.1-preview.2",
                              headers=H, data=json.dumps(body), timeout=30)
        if r.status_code not in (200, 201):
            die(f"derive User Story: HTTP {r.status_code} {r.text[:200]}")
        wit_ref = r.json()["referenceName"]
        print(f"  [created] inherited User Story ({wit_ref})")

    r = requests.get(f"{BASE}/_apis/work/processes/{proc_id}/workItemTypes/{wit_ref}/fields?api-version=7.1-preview.2",
                     headers=H, timeout=30)
    r.raise_for_status()
    if FIELD_REF in {f["referenceName"] for f in r.json()["value"]}:
        print(f"  [ok] field attached to {wit_ref}")
    else:
        r = requests.post(f"{BASE}/_apis/work/processes/{proc_id}/workItemTypes/{wit_ref}/fields?api-version=7.1-preview.2",
                          headers=H, data=json.dumps({"referenceName": FIELD_REF, "required": False}), timeout=30)
        if r.status_code not in (200, 201):
            die(f"attach field: HTTP {r.status_code} {r.text[:200]}")
        print(f"  [attached] {FIELD_REF} -> {wit_ref}")
    return wit_ref


def step5_place_contribution_control(proc_id: str, wit_ref: str) -> None:
    lay_url = f"{BASE}/_apis/work/processes/{proc_id}/workItemTypes/{wit_ref}/layout?api-version=7.1-preview.1"
    r = requests.get(lay_url, headers=H, timeout=30)
    r.raise_for_status()
    layout = r.json()
    details = next(p for p in layout["pages"] if p.get("pageType") == "custom")
    for s in details.get("sections", []):
        for g in s.get("groups", []):
            for c in g.get("controls", []):
                contrib = (c.get("contribution") or {}).get("contributionId")
                if contrib == CONTRIBUTION_ID:
                    print(f"  [ok] contribution control already on layout (group '{g['label']}')")
                    return
    section1 = details["sections"][0]
    group = next((g for g in section1.get("groups", []) if g.get("label") == GROUP_LABEL), None)
    if group is None:
        r = requests.post(
            f"{BASE}/_apis/work/processes/{proc_id}/workItemTypes/{wit_ref}/layout/pages/{details['id']}/sections/{section1['id']}/groups?api-version=7.1-preview.1",
            headers=H, data=json.dumps({"label": GROUP_LABEL, "visible": True}), timeout=30)
        if r.status_code not in (200, 201):
            die(f"create group: HTTP {r.status_code} {r.text[:200]}")
        group = r.json()
        print(f"  [created] group '{GROUP_LABEL}'")
    body = {
        "label": FIELD_NAME,
        "visible": True,
        "isContribution": True,
        "contribution": {
            "contributionId": CONTRIBUTION_ID,
            "inputs": {"Field": FIELD_REF},
        },
    }
    r = requests.post(
        f"{BASE}/_apis/work/processes/{proc_id}/workItemTypes/{wit_ref}/layout/groups/{group['id']}/controls?api-version=7.1-preview.1",
        headers=H, data=json.dumps(body), timeout=30)
    if r.status_code not in (200, 201):
        die(f"place contribution control: HTTP {r.status_code} {r.text[:300]}")
    print(f"  [placed] {CONTRIBUTION_ID} with Field={FIELD_REF}")


def step6_sample_work_item(project: str) -> None:
    wiql = {"query": f"SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = '{project}' AND [System.Title] = 'Tall Text spike target'"}
    r = requests.post(f"{BASE}/{requests.utils.quote(project)}/_apis/wit/wiql?api-version=7.1",
                      headers=H, data=json.dumps(wiql), timeout=30)
    if r.status_code == 200 and r.json().get("workItems"):
        wid = r.json()["workItems"][0]["id"]
        print(f"  [ok] sample work item exists: {BASE}/{project}/_workitems/edit/{wid}")
        return
    patch = [
        {"op": "add", "path": "/fields/System.Title", "value": "Tall Text spike target"},
        {"op": "add", "path": f"/fields/{FIELD_REF}", "value": PROBE_TEXT},
    ]
    r = requests.post(
        f"{BASE}/{requests.utils.quote(project)}/_apis/wit/workitems/$User Story?api-version=7.1",
        headers={**H, "Content-Type": "application/json-patch+json"}, data=json.dumps(patch), timeout=30)
    if r.status_code not in (200, 201):
        die(f"create sample work item: HTTP {r.status_code} {r.text[:200]}")
    wid = r.json()["id"]
    print(f"  [created] sample work item: {BASE}/{project}/_workitems/edit/{wid}")


def main() -> int:
    print(f"=== Tall Text dev-org setup ({ORG}) ===")
    print("--- 1. extension installed? ---")
    step1_verify_extension()
    print("--- 2. inherited process ---")
    proc_id = step2_inherited_process()
    print("--- 3. project on inherited process ---")
    project = step3_project_on_process(proc_id)
    print("--- 4. plainText field + inherited User Story ---")
    wit_ref = step4_field_and_type(proc_id)
    print("--- 5. contribution control on layout ---")
    step5_place_contribution_control(proc_id, wit_ref)
    print("--- 6. sample work item ---")
    step6_sample_work_item(project)
    print("\nDONE. Open the sample work item URL above in dark mode.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
