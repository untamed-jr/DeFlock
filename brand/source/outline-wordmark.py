import json
import sys

import uharfbuzz as hb
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font_path, text, out = sys.argv[1], sys.argv[2], sys.argv[3]
tracking = float(sys.argv[4]) if len(sys.argv) > 4 else 0
blob = hb.Blob.from_file_path(font_path)
face = hb.Face(blob)
hbfont = hb.Font(face)
buf = hb.Buffer()
buf.add_str(text)
buf.guess_segment_properties()
hb.shape(hbfont, buf, {"kern": True, "liga": True})
tt = TTFont(font_path)
gs = tt.getGlyphSet()
order = tt.getGlyphOrder()
upm = tt["head"].unitsPerEm
asc = tt["OS/2"].sCapHeight
xh = tt["OS/2"].sxHeight
x = 0
glyphs = []
for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    name = order[info.codepoint]
    rec = RecordingPen()
    gs[name].draw(rec)
    # split contours
    contours = []
    cur = []
    for op, args in rec.value:
        cur.append((op, args))
        if op in ("closePath", "endPath"):
            contours.append(cur)
            cur = []
    paths = []
    for c in contours:
        pen = SVGPathPen(gs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        tp = TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, 0))
        r = RecordingPen()
        r.value = c
        r.replay(tp)
        ys = [a[1] for op, args in c for a in args]
        paths.append({"d": pen.getCommands(), "minY": min(ys)})
    glyphs.append({"name": name, "x": x, "contours": paths})
    x += pos.x_advance + tracking
json.dump(
    {
        "font": font_path.split("/")[-1],
        "upm": upm,
        "capHeight": asc,
        "xHeight": xh,
        "advance": x - tracking,
        "glyphs": glyphs,
    },
    open(out, "w"),
)
print(
    font_path.split("/")[-1],
    "advance",
    x - tracking,
    "cap",
    asc,
    "xh",
    xh,
    [g["name"] for g in glyphs],
)
