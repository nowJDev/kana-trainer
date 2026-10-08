# 사용자 실행 시에만 고정 버전 로컬 모델을 내려받아 해시 검증 후 설치한다.
from __future__ import annotations

import argparse
import hashlib
import os
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

REVISION = '761b726dd34fb83930e26aab4e9ac3899aa1fa78'
BASE_URL = f'https://huggingface.co/Xenova/multilingual-e5-small/resolve/{REVISION}/'
FILES = {
    'tokenizer.json': '0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39',
    'onnx/model_quantized.onnx': 'f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193',
}


def file_hash(path):
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def download_file(url, target, expected_hash):
    target = Path(target)
    if target.is_file() and file_hash(target) == expected_hash:
        print(f'검증된 파일을 재사용합니다. {target.name}')
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        print(f'다운로드합니다. {target.name}', flush=True)
        digest = hashlib.sha256()
        received = 0
        with tempfile.NamedTemporaryFile(dir=target.parent, prefix=target.name + '.', suffix='.tmp', delete=False) as output:
            temporary = Path(output.name)
            with urlopen(url, timeout=60) as response:
                for chunk in iter(lambda: response.read(1024 * 1024), b''):
                    output.write(chunk)
                    digest.update(chunk)
                    received += len(chunk)
        if digest.hexdigest() != expected_hash:
            raise ValueError(f'{target.name} SHA-256 검증 실패. 기존 파일을 유지합니다.')
        temporary.replace(target)
        print(f'설치했습니다. {target.name} ({received:,} bytes).', flush=True)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def main(argv=None):
    parser = argparse.ArgumentParser(description='고정 버전 multilingual-e5-small 로컬 모델 설치.')
    parser.add_argument('--model-dir', type=Path, default=Path(os.environ.get('KANA_TRAINER_MODEL_DIR', Path.home() / '.kana-trainer' / 'models' / 'multilingual-e5-small')))
    args = parser.parse_args(argv)
    try:
        for name, expected_hash in FILES.items():
            download_file(BASE_URL + name, args.model_dir / name, expected_hash)
    except (OSError, ValueError) as error:
        print(f'모델 설치 실패. {error}', file=sys.stderr)
        return 1
    print('로컬 모델 설치 및 해시 검증을 완료했습니다.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
