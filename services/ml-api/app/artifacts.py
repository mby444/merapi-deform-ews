"""Memuat bundel artefak pipeline setelah memverifikasi SHA-256 dan versi pustaka."""

import hashlib
import json
import os
import pickle
import sys
from dataclasses import dataclass
from importlib import metadata
from pathlib import Path

# Nama distribusi di kontainer berbeda dari pipeline (roda tanpa GPU), modulnya sama.
DISTRIBUTION_ALIASES = {"xgboost": ("xgboost", "xgboost-cpu")}


class ArtifactError(RuntimeError):
    pass


@dataclass(frozen=True)
class Bundle:
    directory: Path
    manifest: dict
    packages: dict[str, dict]


def artifact_dir() -> Path:
    return Path(os.environ.get("ARTIFACT_DIR", "/artifacts"))


def _installed_version(name: str) -> str | None:
    for candidate in DISTRIBUTION_ALIASES.get(name, (name,)):
        try:
            return metadata.version(candidate)
        except metadata.PackageNotFoundError:
            continue
    return None


def load_bundle(directory: Path) -> Bundle:
    manifest_path = directory / "manifest.json"
    if not manifest_path.is_file():
        raise ArtifactError(f"manifest.json tidak ada di {directory}. Jalankan scripts/export_web_bundle.py.")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    for relative, expected in manifest["files"].items():
        file_path = directory / relative
        if not file_path.is_file():
            raise ArtifactError(f"Artefak hilang: {relative}")
        if hashlib.sha256(file_path.read_bytes()).hexdigest() != expected:
            raise ArtifactError(f"SHA-256 tidak cocok: {relative}")

    for name, expected in manifest["libraries"].items():
        installed = _installed_version(name)
        if installed != expected:
            raise ArtifactError(f"Versi {name} {installed} berbeda dari pipeline ({expected}).")

    # Modul bersama pipeline diperlukan saat unpickling; hanya berkas yang sudah diverifikasi.
    if str(directory) not in sys.path:
        sys.path.insert(0, str(directory))

    packages = {}
    for sector, model in manifest["models"].items():
        if model["file"] not in manifest["files"]:
            raise ArtifactError(f"Model {sector} tidak tercantum dalam daftar SHA-256.")
        with open(directory / model["file"], "rb") as handle:
            packages[sector] = pickle.load(handle)
    return Bundle(directory=directory, manifest=manifest, packages=packages)
