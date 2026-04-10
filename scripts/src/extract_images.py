"""
Extracts full voter cards (text + photo) from a part's page scans
using OpenCV contour detection.

Why contours: each voter card is a clearly bordered rectangle. OpenCV's
findContours after a binary threshold finds all 30 cards on a page in
one shot, regardless of header height or any other per-page variation.
This means a single script handles all 192 parts forever, with no
manual calibration ever.

Algorithm per page:
  1. Read page as grayscale
  2. Binary threshold (card borders become foreground)
  3. findContours -> all closed shapes
  4. Filter to card-sized rectangles by w/h/aspect
  5. Sort into reading order (top-to-bottom, then left-to-right)
  6. Crop each bounding box and save as <voter_id>.jpg

Input:  pages/<n>.jpeg          (page scans)
        data/voter_140.json     (voter list, must be in serial order)
Output: mobile/assets/voter-images/<voter_id>.jpg
"""

from __future__ import annotations
import json
import shutil
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
JSON_PATH = ROOT / "data" / "voter_140.json"
PAGES_DIR = ROOT / "pages"
OUT_DIR = ROOT / "mobile" / "assets" / "voter-images"

# --- Detection thresholds ---
# Cards are roughly 290x117 px on these scans, aspect ~2.5:1.
# We give generous bounds so the same script tolerates small variations
# in scan resolution / dpi across different parts.
MIN_W, MAX_W = 250, 320
MIN_H, MAX_H = 100, 140
MIN_ASPECT, MAX_ASPECT = 2.0, 3.0

# --- Pages to skip ---
# Pages 1-2 are the polling station info / map. Page 16 is the summary.
# Page 3 onwards is voter data. We auto-skip pages where 0 card-shaped
# contours are found, so this is just an optimization, not a hard rule.
SKIP_PAGES = {1, 2, 16}

JPEG_QUALITY = 60


def find_cards(page_path: Path) -> list[tuple[int, int, int, int]]:
    """Return bounding boxes of voter cards in reading order."""
    img = cv2.imread(str(page_path), cv2.IMREAD_GRAYSCALE)
    if img is None:
        return []
    _, binary = cv2.threshold(img, 200, 255, cv2.THRESH_BINARY_INV)
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    boxes: list[tuple[int, int, int, int]] = []
    for c in contours:
        x, y, w, h = cv2.boundingRect(c)
        if MIN_W <= w <= MAX_W and MIN_H <= h <= MAX_H:
            aspect = w / h
            if MIN_ASPECT <= aspect <= MAX_ASPECT:
                boxes.append((x, y, w, h))

    if not boxes:
        return []

    # Sort into reading order: cluster by y (rows), then by x within each row.
    # Rows are ~120px tall. We round y down to a row index using a coarse bin.
    boxes.sort(key=lambda b: b[1])  # sort by y first
    row_height = 60  # half of card height: any 2 cards within 60px are same row
    grouped: list[list[tuple[int, int, int, int]]] = []
    current_row: list[tuple[int, int, int, int]] = []
    current_y = -10_000
    for b in boxes:
        if b[1] - current_y > row_height:
            if current_row:
                grouped.append(current_row)
            current_row = [b]
            current_y = b[1]
        else:
            current_row.append(b)
    if current_row:
        grouped.append(current_row)

    # Within each row, sort left to right by x
    ordered: list[tuple[int, int, int, int]] = []
    for row in grouped:
        row.sort(key=lambda b: b[0])
        ordered.extend(row)
    return ordered


def main() -> None:
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    data = json.loads(JSON_PATH.read_text())
    voters = data["voters"]
    voters_in_order = sorted(voters, key=lambda v: v["serial_no"])

    # Walk pages, collect card boxes, assign to voters in order
    page_files = sorted(PAGES_DIR.glob("*.jpeg"), key=lambda p: int(p.stem))
    all_boxes: list[tuple[Path, tuple[int, int, int, int]]] = []
    page_card_counts: dict[int, int] = {}
    for pf in page_files:
        page_num = int(pf.stem)
        if page_num in SKIP_PAGES:
            continue
        boxes = find_cards(pf)
        page_card_counts[page_num] = len(boxes)
        for b in boxes:
            all_boxes.append((pf, b))

    print(f"Voters in JSON: {len(voters_in_order)}")
    print(f"Cards detected: {len(all_boxes)}")
    print("Per-page detected counts:")
    for p, n in sorted(page_card_counts.items()):
        print(f"  page {p:2d}: {n}")

    if len(all_boxes) != len(voters_in_order):
        raise RuntimeError(
            f"Mismatch: {len(all_boxes)} cards detected vs "
            f"{len(voters_in_order)} voters in JSON. Aborting."
        )

    total_bytes = 0
    page_cache: dict[Path, Image.Image] = {}
    for voter, (page_path, (x, y, w, h)) in zip(voters_in_order, all_boxes):
        if page_path not in page_cache:
            page_cache[page_path] = Image.open(page_path).convert("L")
        page_img = page_cache[page_path]
        crop = page_img.crop((x, y, x + w, y + h))
        out_path = OUT_DIR / f"{voter['voter_id']}.jpg"
        crop.save(out_path, "JPEG", quality=JPEG_QUALITY, optimize=True)
        total_bytes += out_path.stat().st_size

    n = len(voters_in_order)
    avg = total_bytes / n
    print()
    print(f"Wrote {n} card images")
    print(f"Total: {total_bytes / 1024:.1f} KB")
    print(f"Average: {avg:.0f} bytes per card")
    print(f"Projected for 117k voters: ~{(avg * 117_000) / (1024 * 1024):.0f} MB")


if __name__ == "__main__":
    main()
