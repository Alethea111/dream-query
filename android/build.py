"""Build the Windows Android release using JDK 17 and Android SDK 35."""
from pathlib import Path
import hashlib
import os
import secrets
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile


def tool_paths():
    if "DREAM_ANDROID_TOOLS" in os.environ:
        tools = Path(os.environ["DREAM_ANDROID_TOOLS"]).resolve()
        java = next((tools / "jdk").glob("*/bin/javac.exe")).parent
        sdk = tools / "sdk"
        return java, next((sdk / "build-tools").rglob("aapt2.exe")).parent, next((sdk / "platform").rglob("android.jar"))
    sdk = Path(os.environ["ANDROID_HOME"]).resolve()
    return Path(os.environ["JAVA_HOME"]) / "bin", sdk / "build-tools/35.0.0", sdk / "platforms/android-35/android.jar"


def build(source, destination, signing):
    java, bt, platform = tool_paths()
    signing.mkdir(parents=True, exist_ok=True)
    key = signing / "campus-records.p12"
    password = signing / "signing-password.txt"
    env = os.environ.copy()
    if key.exists() != password.exists():
        raise SystemExit("签名文件不完整，请恢复同一套密钥和密码备份。")
    if not key.exists():
        with password.open("x", encoding="ascii") as f:
            f.write(secrets.token_urlsafe(36))
        env["RELEASE_STORE_PASS"] = password.read_text("ascii")
        subprocess.run([java / "keytool.exe", "-genkeypair", "-keystore", key,
                        "-storetype", "PKCS12", "-alias", "campus-records",
                        "-keyalg", "RSA", "-keysize", "3072", "-validity", "10000",
                        "-dname", "CN=Campus Records", "-storepass:env", "RELEASE_STORE_PASS",
                        "-keypass:env", "RELEASE_STORE_PASS"], env=env, check=True)
    env["RELEASE_STORE_PASS"] = password.read_text("ascii").strip()
    with tempfile.TemporaryDirectory(prefix="campus_records_") as temp:
        root = Path(temp)

        def run(*args):
            subprocess.run([str(a) for a in args], cwd=root, env=env, check=True)

        for folder in ("src", "res", "assets"):
            shutil.copytree(source / folder, root / folder)
        shutil.copyfile(source / "AndroidManifest.xml", root / "AndroidManifest.xml")
        shutil.copyfile(platform, root / "android.jar")
        run(bt / "aapt2.exe", "compile", "--dir", "res", "-o", "res.zip")
        run(bt / "aapt2.exe", "link", "-o", "res.apk", "--manifest", "AndroidManifest.xml",
            "-I", "android.jar", "-A", "assets", "res.zip")
        (root / "classes").mkdir()
        sources = sorted((root / "src").rglob("*.java"))
        run(java / "javac.exe", "-encoding", "UTF-8", "-source", "8", "-target", "8",
            "-classpath", "android.jar", "-d", "classes", *sources)
        with zipfile.ZipFile(root / "classes.jar", "w") as classes:
            for item in sorted((root / "classes").rglob("*.class")):
                classes.write(item, item.relative_to(root / "classes"))
        (root / "dex").mkdir()
        run(java / "java.exe", "-cp", bt / "lib/d8.jar", "com.android.tools.r8.D8",
            "--release", "--min-api", "26", "--lib", "android.jar", "--output", "dex", "classes.jar")
        with zipfile.ZipFile(root / "res.apk") as resources, zipfile.ZipFile(root / "unsigned.apk", "w") as apk:
            for member in resources.infolist():
                apk.writestr(member, resources.read(member))
            for dex in sorted((root / "dex").glob("*.dex")):
                apk.write(dex, dex.name, compress_type=zipfile.ZIP_DEFLATED)
        run(bt / "zipalign.exe", "-f", "4", "unsigned.apk", "aligned.apk")
        signer = bt / "lib/apksigner.jar"
        run(java / "java.exe", "-jar", signer, "sign", "--ks", key, "--ks-key-alias", "campus-records",
            "--ks-pass", "env:RELEASE_STORE_PASS", "--v4-signing-enabled", "false",
            "--out", "release.apk", "aligned.apk")
        run(java / "java.exe", "-jar", signer, "verify", "--verbose", "--print-certs", "release.apk")
        run(bt / "zipalign.exe", "-c", "4", "release.apk")
        destination.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as staged:
            staged_path = Path(staged.name)
        try:
            shutil.copyfile(root / "release.apk", staged_path)
            staged_path.replace(destination)
        finally:
            staged_path.unlink(missing_ok=True)
    print(destination, hashlib.sha256(destination.read_bytes()).hexdigest())


if __name__ == "__main__":
    source = Path(__file__).resolve().parent
    version = ET.parse(source / "AndroidManifest.xml").getroot().get("{http://schemas.android.com/apk/res/android}versionName")
    build(source, source.parent / "build" / f"campus-records-{version}.apk",
          Path(os.environ["CAMPUS_RECORDS_SIGNING_DIR"]).resolve())
