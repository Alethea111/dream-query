"""Build the offline Android device tests with their own identity and test key."""
from pathlib import Path
import sys
import shutil
import tempfile
import xml.etree.ElementTree as ET

source = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(source))
from build import build

output = source.parent / "build"
package = "io.github.alethea111.campusrecords"
with tempfile.TemporaryDirectory() as working:
    fixture = Path(working)
    for folder in ("res", "assets", "src"):
        shutil.copytree(source / folder, fixture / folder)
    manifest = ET.parse(source / "AndroidManifest.xml")
    name = "{http://schemas.android.com/apk/res/android}name"
    root = manifest.getroot()
    root.set("package", package + ".vaulttest")
    for permission in root.findall("uses-permission"):
        if permission.get(name) == "android.permission.INTERNET":
            root.remove(permission)
    root.find("application/activity").set(name, package + ".CredentialVaultTestActivity")
    root.find("application/service").set(name, package + ".WatchService")
    manifest.write(fixture / "AndroidManifest.xml", encoding="utf-8")
    for java in (source / "tests").glob("*.java"):
        shutil.copy(java, fixture / "src" / java.name)
    build(fixture, output / "offline-tests.apk", output / "test-signing")
