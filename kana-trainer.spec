# Kana Trainer GUI 실행 파일을 PyInstaller로 빌드하는 설정이다.
# -*- mode: python ; coding: utf-8 -*-

import os
from pathlib import Path


project_root = Path(SPECPATH).resolve()
system_directory = Path(os.environ["SystemRoot"]) / "System32"
# PATH의 오래된 JDK 런타임보다 같은 시스템 VC 런타임을 먼저 수집한다.
runtime_binaries = [(str(system_directory / name), ".") for name in
                    ("msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll")]

a = Analysis(
    ["kana_trainer/gui_main.py"],
    pathex=[str(project_root)],
    binaries=runtime_binaries,
    datas=[(str(project_root / "일본어.md"), "."),
           (str(project_root / "config" / "nlp.ko.json"), "config")],
    hiddenimports=["onnxruntime", "tokenizers", "numpy"],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="KanaTrainer",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
