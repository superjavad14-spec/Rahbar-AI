#!/usr/bin/env python3
"""Import the prepared Nahj al-Balagha bundle into the private Supabase source table.

Required environment:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Usage:
  python scripts/import_nahj_sources.py --bundle nahj_assistant_integration_kit.zip
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile


TABLE_URL_PATH = "/rest/v1/nahj_source_chunks"


def request_json(url: str, headers: dict[str, str], payload=None, method=None):
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as response:
        body = response.read()
        return response.status, response.headers, json.loads(body) if body else None


def load_bundle(path: str) -> dict:
    with zipfile.ZipFile(path, "r") as archive:
        name = "nahj_sources.json.gz"
        if name not in archive.namelist():
            raise RuntimeError(f"{name} was not found inside the bundle.")
        raw = gzip.decompress(archive.read(name))
    payload = json.loads(raw.decode("utf-8"))
    if payload.get("assistant") != "nahj" or not isinstance(payload.get("sources"), list):
        raise RuntimeError("The bundle is not a valid Nahj assistant source package.")
    expected = int(payload.get("record_count") or 0)
    if expected != len(payload["sources"]) or expected < 7000:
        raise RuntimeError(f"Unexpected record count: expected={expected}, actual={len(payload['sources'])}")
    return payload


def to_row(item: dict) -> dict:
    text = item.get("text")
    if not isinstance(text, str) or not text.strip():
        raise RuntimeError(f"Empty source text for record {item.get('id')!r}")
    role = item.get("source_role")
    if role not in ("primary", "support"):
        raise RuntimeError(f"Invalid source role for record {item.get('id')!r}")
    metadata = {
        "source_role": role,
        "source_label": item.get("source_label", ""),
        "kind": item.get("kind", ""),
        "section_title": item.get("section_title"),
        "reference_id": item.get("reference_id"),
        "text_hash": item.get("text_hash"),
    }
    return {
        "id": item["id"],
        "reference": item.get("reference"),
        "kind": item.get("kind") or "unknown",
        "source_role": role,
        "source_label": item.get("source_label") or "منبع نامشخص",
        "section_title": item.get("section_title"),
        "content": text,
        "pages": item.get("pages") or [],
        "reference_id": item.get("reference_id"),
        "text_hash": item.get("text_hash"),
        "metadata": metadata,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Import Nahj al-Balagha sources into Supabase.")
    parser.add_argument("--bundle", required=True, help="Path to nahj_assistant_integration_kit.zip")
    parser.add_argument("--batch-size", type=int, default=40)
    args = parser.parse_args()

    base_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not base_url.startswith("https://") or not service_key:
        print("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.", file=sys.stderr)
        return 2
    if not 1 <= args.batch_size <= 100:
        print("--batch-size must be between 1 and 100.", file=sys.stderr)
        return 2

    payload = load_bundle(args.bundle)
    rows = [to_row(item) for item in payload["sources"]]
    primary = sum(row["source_role"] == "primary" for row in rows)
    support = len(rows) - primary
    print(f"Validated {len(rows)} records ({primary} primary, {support} supporting).")

    headers = {
        "apikey": service_key,
        "Authorization": "Bearer " + service_key,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    endpoint = base_url + TABLE_URL_PATH + "?on_conflict=id"
    for start in range(0, len(rows), args.batch_size):
        batch = rows[start:start + args.batch_size]
        for attempt in range(3):
            try:
                status, _, _ = request_json(endpoint, headers, batch, "POST")
                if status not in (200, 201, 204):
                    raise RuntimeError(f"Unexpected HTTP status {status}")
                break
            except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
                if attempt == 2:
                    raise
                print(f"Batch {start // args.batch_size + 1} retrying after error: {exc}", file=sys.stderr)
                time.sleep(2 ** attempt)
        done = min(start + len(batch), len(rows))
        print(f"Imported/upserted {done}/{len(rows)}")

    count_url = base_url + TABLE_URL_PATH + "?select=id&limit=1"
    count_headers = dict(headers)
    count_headers["Prefer"] = "count=exact"
    _, response_headers, _ = request_json(count_url, count_headers, method="GET")
    content_range = response_headers.get("Content-Range", "")
    total = int(content_range.rsplit("/", 1)[1]) if "/" in content_range else -1
    if total != len(rows):
        raise RuntimeError(f"Database row count mismatch: expected {len(rows)}, found {total}")
    print(f"Import verified: {total} records are present in public.nahj_source_chunks.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"Import failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
