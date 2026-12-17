"""Conserver les avis et versions, sans la configuration des conteneurs."""

import json
import os
import sys
from pathlib import Path

reports = Path(sys.argv[1])
destination = Path("security")
destination.mkdir(exist_ok=True)
fields = ("VulnerabilityID", "Severity", "PkgName", "InstalledVersion", "FixedVersion")
critical_images = 0

for name in ("front", "back", "npm"):
    report = json.loads((reports / f"{name}.json").read_text())
    if not report.get("Results"):
        sys.exit(f"Analyse Trivy absente pour {name}")
    alerts = [
        {key: alert.get(key) for key in fields}
        for result in report["Results"]
        for alert in result.get("Vulnerabilities", [])
    ]
    critical = sum(item["Severity"] == "CRITICAL" for item in alerts)
    if name != "npm":
        critical_images += critical
    (destination / f"{name}.json").write_text(json.dumps(alerts, indent=2))
    print(f"{name} · {critical} critiques et {len(alerts) - critical} élevées")

if critical_images:
    print("::warning::Alertes critiques sur les images, publication suspendue")
with open(os.environ["GITHUB_OUTPUT"], "a") as output:
    print(f"critical_images={critical_images}", file=output)
