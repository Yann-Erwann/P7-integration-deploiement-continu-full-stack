"""Valider les rapports produits depuis la copie du composant testé."""

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def check_front():
    cases = json.loads(Path("reports/karma.json").read_text())
    if len(cases) < 8 or any(not c["success"] or c["skipped"] for c in cases):
        sys.exit("Suite Angular incomplète ou en échec")
    lines = Path("coverage/microcrm/lcov.info").read_text().splitlines()
    sources = [Path(line[3:]) for line in lines if line.startswith("SF:")]
    if not sources or not all((Path("..") / src).is_file() for src in sources):
        sys.exit("Sources du rapport LCOV introuvables")
    if not any(line.startswith("DA:") for line in lines):
        sys.exit("Aucune ligne mesurée dans LCOV")
    print(f"Jasmine · {len(cases)} tests réussis, {len(sources)} fichiers mesurés")


def check_back():
    count = 0
    for report in Path("build/test-results/test").glob("TEST-*.xml"):
        suite = ET.parse(report).getroot()
        if any(int(suite.attrib[key]) for key in ("errors", "failures", "skipped")):
            sys.exit("Suite JUnit incomplète ou en échec")
        count += len(suite.findall("testcase"))
    if count < 2:
        sys.exit("Moins de deux tests Java exécutés")
    report = ET.parse("build/reports/jacoco/test/jacocoTestReport.xml")
    counter = report.find("./counter[@type='LINE']")
    if counter is None or int(counter.get("covered")) + int(counter.get("missed")) == 0:
        sys.exit("Aucune ligne mesurée dans JaCoCo")
    print(f"JUnit · {count} tests réussis, rapport JaCoCo disponible")


if __name__ == "__main__":
    {"front": check_front, "back": check_back}[sys.argv[1]]()
