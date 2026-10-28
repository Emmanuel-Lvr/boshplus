"""Makes a scanned page clearer without changing what is on it.

Steps, all conservative:
  1. Straighten: the skew is measured from the lines of text (projection profile) and corrected only between 0.3 and 5
     degrees; anything outside that is left alone (it is more likely a measuring mistake than a crooked scan).
  2. Even the paper: the paper's own brightness is estimated with the print removed (dilate + median on a small copy),
     and every pixel is divided by it. Shadows, yellowing and the grey cast of phone scans go; print keeps its strength.
  3. Contrast: only when print is faint, its darkest tones are stretched towards black. Thin lines, dots, superscripts
     and symbols are kept: no sharpening, no thresholding to black and white, no blur.
  4. Specks: isolated dark specks of at most a couple of pixels, far from any print, are removed.

The page stays a colour image (handwritten marks, coloured figures and stamps stay as they were).
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

MIN_SKEW = 0.3
MAX_SKEW = 5.0


@dataclass
class EnhanceInfo:
    skew: float = 0.0
    straightened: bool = False
    background_before: float = 0.0
    background_after: float = 0.0
    contrast_before: float = 0.0
    contrast_after: float = 0.0
    faint: bool = False
    specks_removed: int = 0
    paper_share: float = 1.0
    notes: list[str] = field(default_factory=list)
    mask: np.ndarray | None = field(default=None, repr=False)


def _ink(gray: np.ndarray) -> np.ndarray:
    """Print, found locally (so shadows are not mistaken for it): True where a pixel is clearly darker than around it."""
    return cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 15) > 0


def paper_mask(gray: np.ndarray) -> np.ndarray:
    """Where the sheet of paper is in a photo (a table, cloth or hand around it is not the paper). The whole page when
    the paper cannot be told apart, or fills nearly all of it."""
    h, w = gray.shape
    scale = 0.25
    small = cv2.resize(gray, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    blur = cv2.GaussianBlur(small, (9, 9), 0)
    _, bright = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))  # print inside the paper is still paper
    count, labels, stats, _ = cv2.connectedComponentsWithStats(bright, connectivity=8)
    full = np.ones((h, w), bool)
    if count < 2:
        return full
    biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    sheet = (labels == biggest).astype(np.uint8)
    # Fill holes (dark diagrams, stamps): everything not reachable from outside the sheet belongs to it.
    pad = cv2.copyMakeBorder(1 - sheet, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1)
    flood = pad.copy()
    cv2.floodFill(flood, None, (0, 0), 2)
    sheet = (flood[1:-1, 1:-1] != 2).astype(np.uint8)
    share = sheet.mean()
    if share < 0.4 or share > 0.97:
        return full
    sheet = cv2.erode(sheet, np.ones((5, 5), np.uint8))
    return cv2.resize(sheet, (w, h), interpolation=cv2.INTER_NEAREST) > 0


def estimate_skew(gray: np.ndarray, mask: np.ndarray | None = None) -> float:
    """The turn, in degrees counter-clockwise, that makes the text lines level (so a page turned 1 degree counter-clockwise
    gives -1). Found where the rows of text line up most sharply (projection profile)."""
    h, w = gray.shape
    scale = 900 / max(h, w)
    small = cv2.resize(gray, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    ink = _ink(small).astype(np.float32)
    if mask is not None:
        ink *= cv2.resize(mask.astype(np.uint8), (ink.shape[1], ink.shape[0]), interpolation=cv2.INTER_NEAREST)
    if ink.mean() < 0.002:
        return 0.0
    center = (ink.shape[1] / 2, ink.shape[0] / 2)

    def score(angle: float) -> float:
        m = cv2.getRotationMatrix2D(center, angle, 1.0)
        rotated = cv2.warpAffine(ink, m, (ink.shape[1], ink.shape[0]), flags=cv2.INTER_NEAREST, borderValue=0)
        return float(np.var(rotated.sum(axis=1)))

    coarse = max(np.arange(-MAX_SKEW, MAX_SKEW + 0.01, 0.25), key=score)
    fine = max(np.arange(coarse - 0.25, coarse + 0.26, 0.05), key=score)
    return round(float(fine), 2)


def rotate(rgb: np.ndarray, angle: float) -> np.ndarray:
    h, w = rgb.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(rgb, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))


def paper_level(gray: np.ndarray) -> np.ndarray:
    """The brightness of the bare paper at every pixel, print removed."""
    h, w = gray.shape
    scale = 0.25
    small = cv2.resize(gray, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    bg = cv2.dilate(small, np.ones((7, 7), np.uint8))
    bg = cv2.medianBlur(bg, 21)
    bg = cv2.resize(bg, (w, h), interpolation=cv2.INTER_LINEAR)
    return np.maximum(bg.astype(np.float32), 1.0)


def enhance_scan(rgb: np.ndarray) -> tuple[np.ndarray, EnhanceInfo]:
    """Returns the clearer page (same size, RGB uint8) and what was done."""
    info = EnhanceInfo()
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    info.background_before = round(float(np.percentile(gray, 90)), 1)
    info.contrast_before = round(float(gray.std()), 1)

    sheet = paper_mask(gray)
    info.paper_share = round(float(sheet.mean()), 3)
    angle = estimate_skew(gray, sheet)
    info.skew = angle
    if MIN_SKEW <= abs(angle) <= MAX_SKEW:
        rgb = rotate(rgb, angle)
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        sheet = rotate(sheet.astype(np.uint8)[..., None].repeat(3, 2) * 255, angle)[..., 0] > 127
        info.straightened = True
    info.mask = sheet
    original = rgb

    # Even the paper: divide by its own brightness, so it becomes white and print keeps its strength.
    bg = paper_level(gray)
    flat = (rgb.astype(np.float32) / bg[..., None]) * 255.0
    flat = flat.clip(0, 255)

    # Faint print: stretch the darkest tones towards black, leaving the paper and mid-tones as they are.
    fgray = cv2.cvtColor(flat.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    ink = _ink(fgray) & sheet
    if ink.any():
        # Faint only when even the darkest print is faint: on a mostly blank page, faint show-through from the back of the
        # sheet outnumbers the real print, and darkening it would bring the back page through.
        dark = float(np.percentile(fgray[ink], 2))
        if dark > 60:
            info.faint = True
            gain = 255.0 / (255.0 - (dark - 40.0))
            flat = 255.0 - (255.0 - flat) * gain
            flat = flat.clip(0, 255)
            info.notes.append(f"faint print darkened (darkest tones were {dark:.0f}/255)")
    out = flat.round().astype(np.uint8)
    # Only the paper is cleaned: whatever is around it in the photo is left exactly as it was.
    if not sheet.all():
        out = np.where(sheet[..., None], out, original)
        info.notes.append(f"only the sheet of paper was cleaned ({100 * info.paper_share:.0f}% of the image)")

    # Isolated specks: dark blobs of at most 2 pixels with no print within 6 pixels.
    ogray = cv2.cvtColor(out, cv2.COLOR_RGB2GRAY)
    dark_mask = (ogray < 110).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(dark_mask, connectivity=8)
    tiny = np.zeros(count, bool)
    tiny[1:] = stats[1:, cv2.CC_STAT_AREA] <= 2
    if tiny.any():
        big = dark_mask.copy()
        big[tiny[labels]] = 0
        near_print = cv2.dilate(big, np.ones((13, 13), np.uint8)) > 0
        remove = tiny[labels] & ~near_print & sheet
        if remove.any():
            out[remove] = 255
            info.specks_removed = int(cv2.connectedComponents(remove.astype(np.uint8))[0] - 1)

    ogray = cv2.cvtColor(out, cv2.COLOR_RGB2GRAY)
    info.background_after = round(float(np.percentile(ogray, 90)), 1)
    info.contrast_after = round(float(ogray.std()), 1)
    return out, info


def ink_agreement(source_gray: np.ndarray, output_gray: np.ndarray, turned: float = 0.0, mask: np.ndarray | None = None) -> tuple[float, float]:
    """How faithfully the output keeps the source's print, on two images of the same size and alignment.
    recall: share of the source's print still present in the output (1 = nothing lost);
    precision: share of the output's clearly dark print that was in the source (1 = nothing added). One-pixel tolerance."""
    src = _ink(source_gray)
    out = _ink(output_gray)
    # The outermost strip of the page is scan edge and shadow, not print: it is left out of the comparison. A page that was
    # straightened by `turned` degrees has its old edges swept that much further in.
    h, w = src.shape
    e = max(6, int(round(min(h, w) * 0.008))) + int(np.ceil(max(h, w) * abs(np.sin(np.radians(turned)))))
    for m in (src, out):
        m[:e, :] = m[-e:, :] = False
        m[:, :e] = m[:, -e:] = False
    if mask is not None and not mask.all():
        # Only the paper is exam content; a margin inside its edge is left out too (shadows along the sheet's edge).
        inner = cv2.erode(mask.astype(np.uint8), np.ones((2 * e + 1, 2 * e + 1), np.uint8)) > 0
        src &= inner
        out &= inner
    k = np.ones((3, 3), np.uint8)
    out_d = cv2.dilate(out.astype(np.uint8), k) > 0
    src_d = cv2.dilate(src.astype(np.uint8), k) > 0
    recall = float((src & out_d).sum() / max(1, src.sum()))
    # "Added" counts only clearly dark marks: evening out the paper can lift very faint show-through from the back of the
    # sheet over the detection line without making it any darker than light grey, and that is not new content.
    strong = out & (output_gray < 170)
    precision = float((strong & src_d).sum() / max(1, strong.sum()))
    return round(recall, 4), round(precision, 4)
