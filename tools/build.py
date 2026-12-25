"""将包根文件写入 NSZ，不在 ZIP 中额外套目录。仅使用 Python 标准库。"""
from pathlib import Path
import json
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "script"
manifest = json.loads((SOURCE / "manifest.json").read_text(encoding="utf-8"))
output = ROOT / "outputs" / f"wechat-meow-{manifest['version']}.nsz"
output.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
    archive.write(ROOT / "LICENSE", "LICENSE")
    for path in sorted(SOURCE.rglob("*")):
        if path.is_file():
            archive.write(path, path.relative_to(SOURCE).as_posix())
with zipfile.ZipFile(output) as archive:
    assert "manifest.json" in archive.namelist()
    assert archive.testzip() is None
print(output)
