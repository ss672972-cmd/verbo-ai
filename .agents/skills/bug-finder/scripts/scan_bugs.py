"""Automated static bug, DOM-ID, route-contract, syntax, and mobile-sync scanner."""

from __future__ import annotations

import hashlib
import py_compile
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]

JS_FILES = ["app.js", "avatars.js", "engine.js", "home.js", "onboarding.js", "config.js", "sw.js"]
PY_FILES = [
    "main.py",
    "backend/__init__.py",
    "backend/gemini_service.py",
    "backend/quota_service.py",
    "backend/schemas.py",
    "backend/supabase_service.py",
    "backend/tts_service.py",
    "scripts/prepare_mobile_www.py",
]
WWW_SYNC_FILES = [
    "index.html",
    "styles.css",
    "avatars.js",
    "engine.js",
    "home.js",
    "onboarding.js",
    "app.js",
    "manifest.webmanifest",
]


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_syntax() -> list[str]:
    issues: list[str] = []
    node_bin = shutil.which("node")
    if node_bin:
        for rel in JS_FILES:
            p = ROOT / rel
            if not p.is_file():
                issues.append(f"[syntax] Missing JS file: {rel}")
                continue
            res = subprocess.run([node_bin, "--check", str(p)], capture_output=True, text=True)
            if res.returncode != 0:
                issues.append(f"[syntax] node --check failed for {rel}: {res.stderr.strip()}")

    for rel in PY_FILES:
        p = ROOT / rel
        if not p.is_file():
            issues.append(f"[syntax] Missing Python file: {rel}")
            continue
        try:
            py_compile.compile(str(p), doraise=True)
        except py_compile.PyCompileError as exc:
            issues.append(f"[syntax] py_compile failed for {rel}: {exc}")
    return issues


def check_dom_ids() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    html_text = (ROOT / "index.html").read_text(encoding="utf-8")
    js_text = (ROOT / "app.js").read_text(encoding="utf-8")

    html_ids = set(re.findall(r'\bid=["\']([A-Za-z0-9_-]+)["\']', html_text))

    # Static references via $('id') or document.getElementById('id')
    referenced = set(re.findall(r'(?:\$|document\.getElementById)\(\s*["\']([A-Za-z0-9_-]+)["\']\s*\)', js_text))
    missing = sorted(referenced - html_ids)
    for dom_id in missing:
        errors.append(f"[dom] app.js references missing HTML id: #{dom_id}")

    # Direct .addEventListener calls without optional chaining on missing IDs already fail,
    # also warn when dynamic selectors might collide or if unused IDs are worth checking
    unsafe_listeners = re.findall(r'\$\(["\']([A-Za-z0-9_-]+)["\']\)\.addEventListener\(', js_text)
    for dom_id in sorted(set(unsafe_listeners)):
        if dom_id not in html_ids:
            errors.append(f"[dom] Unchecked addEventListener on missing id #{dom_id}")

    return errors, warnings


def check_api_routes() -> list[str]:
    errors: list[str] = []
    main_text = (ROOT / "main.py").read_text(encoding="utf-8")
    js_text = (ROOT / "app.js").read_text(encoding="utf-8")

    backend_routes = set(
        re.findall(r'@app\.(?:get|post|put|delete|patch|head)\(\s*["\'](/[^"\']+)["\']', main_text)
    )
    frontend_calls = set(re.findall(r'apiUrl\(\s*["\'](/[^"\'?]+)', js_text))

    for route in sorted(frontend_calls):
        if route not in backend_routes:
            errors.append(f"[route] app.js calls apiUrl('{route}') not found in main.py")
    return errors


def check_www_sync() -> list[str]:
    warnings: list[str] = []
    www_dir = ROOT / "www"
    if not www_dir.is_dir():
        warnings.append("[sync] www/ directory missing — run scripts/prepare_mobile_www.py")
        return warnings

    for rel in WWW_SYNC_FILES:
        src = ROOT / rel
        dst = www_dir / rel
        if not dst.is_file():
            warnings.append(f"[sync] Missing www/{rel} — run scripts/prepare_mobile_www.py && npx cap copy")
        elif _sha256(src) != _sha256(dst):
            warnings.append(f"[sync] Stale www/{rel} differs from root {rel} — run prepare_mobile_www.py")
    return warnings


def check_hygiene() -> list[str]:
    warnings: list[str] = []
    for rel in ["index.html", "app.js", "config.js"]:
        text = (ROOT / rel).read_text(encoding="utf-8")
        if re.search(r"AIza[0-9A-Za-z_-]{20,}", text):
            warnings.append(f"[security] Possible Google API key literal detected in {rel}!")

    # Guard against leaking internal AI/infra jargon in visible consumer UI text
    html_text = re.sub(r"<!--.*?-->", "", (ROOT / "index.html").read_text(encoding="utf-8"), flags=re.S)
    # Strip tags hidden by class="... hidden ..." for practiceMode/geminiConfigGroup only if needed,
    # while checking all visible text nodes outside <script>/<style>
    html_no_hidden = re.sub(
        r'<div[^>]*(?:id="geminiConfigGroup"|class="hidden")[^>]*>.*?</div>',
        "",
        html_text,
        flags=re.S,
    )
    visible_text = re.sub(r"<[^>]+>", " ", html_no_hidden)
    forbidden = re.findall(
        r"\b(gemini|supabase|postgres|revenuecat|capacitor|localstorage|heuristic|neural tts|edge tts|export \.md|\.env)\b",
        visible_text,
        flags=re.I,
    )
    if forbidden:
        uniq = ", ".join(sorted(set(w.lower() for w in forbidden)))
        warnings.append(f"[ux-copy] Internal tech jargon exposed in visible index.html copy: {uniq}")

    return warnings


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    errors.extend(check_syntax())
    dom_errors, dom_warnings = check_dom_ids()
    errors.extend(dom_errors)
    warnings.extend(dom_warnings)
    errors.extend(check_api_routes())
    warnings.extend(check_www_sync())
    warnings.extend(check_hygiene())

    print("=== Verbo AI Bug Finder Scan ===")
    if errors:
        print(f"ERRORS ({len(errors)}):")
        for err in errors:
            print(f"  - {err}")
    else:
        print("ERRORS (0): Clean")

    if warnings:
        print(f"WARNINGS ({len(warnings)}):")
        for warn in warnings:
            print(f"  - {warn}")
    else:
        print("WARNINGS (0): Clean")

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
