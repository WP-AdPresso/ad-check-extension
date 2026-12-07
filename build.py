"""Builds store packages for Chrome/Edge/Opera and Firefox from ad-check-extension/."""
import json, os, zipfile, sys
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'extension')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dist')
os.makedirs(OUT, exist_ok=True)
base = json.load(open(os.path.join(SRC, 'manifest.json')))
ver = base['version']
FIREFOX = {
    "gecko": {
        "id": "ad-check@wpadpresso.com",
        "strict_min_version": "140.0",
        "data_collection_permissions": {"required": ["none"]},
    },
    # Android supports data_collection_permissions only from 142 (AMO warning 2026-12-07)
    "gecko_android": {"strict_min_version": "142.0"},
}
def build(name, manifest):
    path = os.path.join(OUT, f'ad-check-{name}-{ver}.zip')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(SRC):
            for f in files:
                if f in ('manifest.json', 'LIESMICH.md'):
                    continue
                full = os.path.join(root, f)
                z.write(full, os.path.relpath(full, SRC))
        z.writestr('manifest.json', json.dumps(manifest, indent=2))
    print(path, os.path.getsize(path))
build('chrome', base)
ff = dict(base); ff['browser_specific_settings'] = FIREFOX
build('firefox', ff)
