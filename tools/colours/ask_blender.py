"""Prints what Blender's own views and looks make of some colours, in thousandths, for modules/grading/test/blender.test.ts.

/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 tools/colours/ask_blender.py
"""
from pathlib import Path
import sys

import numpy as np
import PyOpenColorIO as ocio

CONFIG = Path(sys.executable).resolve().parents[2] / 'datafiles/colormanagement/config.ocio'
COLOURS = [
    [0.001, 0.001, 0.001], [0.02, 0.02, 0.02], [0.18, 0.18, 0.18], [1, 1, 1], [6, 6, 6],
    [0.16, 0.33, 0.06], [0.24, 0.16, 0.07], [0.5, 0.05, 0.04], [0.05, 0.16, 0.45], [3, 0.3, 0.2], [0.4, 0.9, 5], [2.5, 1.6, 0.3],
]
VIEWS = {'standard': 'Standard', 'agx': 'AgX', 'filmic': 'Filmic', 'aces': 'ACES 1.3', 'neutral': 'Khronos PBR Neutral'}
LOOKS = ['Punchy', 'Very High Contrast', 'High Contrast', 'Medium High Contrast', 'Medium Low Contrast', 'Low Contrast', 'Very Low Contrast']

config = ocio.Config.CreateFromFile(str(CONFIG))


def show(name, view, look=''):
    group = ocio.GroupTransform()
    if look:
        group.appendTransform(ocio.LookTransform(src='Linear Rec.709', dst='Linear Rec.709', looks=look))
    group.appendTransform(ocio.DisplayViewTransform(src='Linear Rec.709', display='sRGB', view=view))
    colours = np.array(COLOURS, dtype=np.float32)
    config.getProcessor(group).getDefaultCPUProcessor().applyRGB(colours)
    print(f"  {name}: {np.round(np.clip(colours, 0, 1) * 1000).astype(int).tolist()},".replace('], [', '],['))


for name, view in VIEWS.items():
    show(name, view)
for look in LOOKS:
    show(f"'{look.lower()}'", 'AgX', f'AgX - {look}')
