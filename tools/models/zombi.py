# The zombie (tools/models/common.py has the conventions). Low poly, flat colors, rigid skinning; three clips:
# quieto (swaying), caminar (shuffling, arms out), golpe (a swipe). Writes models/zombi.glb and preview PNGs.
#   blender -b -P tools/models/zombi.py
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *

clear()
SKIN = material('piel', hexrgb('#7d8c5e'))
SHIRT = material('camisa', hexrgb('#5a4b45'))
PANTS = material('pantalon', hexrgb('#2f3338'))
SHOE = material('zapato', hexrgb('#1e1c1a'))
BLOOD = material('sangre', hexrgb('#5a1a14'))
EYE = material('ojos', hexrgb('#d8d0a0'))
HAIR = material('pelo', hexrgb('#2a2420'))

b = Body('zombi')
# Body (facing -Y).
b.box((0, 0, 0.99), (0.34, 0.2, 0.18), 'hips', PANTS)
b.box((0, 0, 1.25), (0.4, 0.22, 0.42), 'spine', SHIRT)
b.box((0.06, -0.115, 1.2), (0.16, 0.01, 0.14), 'spine', BLOOD)             # a stain on the shirt
b.limb((0, 0, 1.5), (0, 0, 1.44), 0.06, 0.07, 'spine', SKIN)               # neck
b.box((0, -0.01, 1.6), (0.21, 0.23, 0.25), 'head', SKIN)
b.box((0, 0.02, 1.73), (0.22, 0.22, 0.04), 'head', HAIR)
b.box((0.05, -0.127, 1.62), (0.04, 0.01, 0.025), 'head', EYE)
b.box((-0.05, -0.127, 1.62), (0.04, 0.01, 0.025), 'head', EYE)
b.box((0, -0.125, 1.53), (0.1, 0.01, 0.03), 'head', BLOOD)                  # mouth
for side, x in (('L', 1), ('R', -1)):
    b.limb((0.235 * x, 0, 1.43), (0.25 * x, 0, 1.14), 0.065, 0.055, 'arm_upper.' + side, SHIRT)
    b.limb((0.25 * x, 0, 1.14), (0.265 * x, 0, 0.88), 0.048, 0.04, 'arm_lower.' + side, SKIN)
    b.box((0.27 * x, -0.01, 0.84), (0.07, 0.05, 0.09), 'arm_lower.' + side, SKIN)       # hand
    b.limb((0.1 * x, 0, 0.94), (0.105 * x, 0, 0.5), 0.085, 0.065, 'leg_upper.' + side, PANTS)
    b.limb((0.105 * x, 0, 0.5), (0.105 * x, 0, 0.09), 0.062, 0.05, 'leg_lower.' + side, PANTS)
    b.box((0.105 * x, -0.04, 0.045), (0.1, 0.24, 0.09), 'leg_lower.' + side, SHOE)
mesh = b.build()
rig = armature('zombi', humanoid_bones(), mesh)

# Poses. Bones: rotation X bends forward/back. Arms reach forward (X about -75), the back leans.
def pose(lean, armL, armR, legL, legR, kneeL, kneeR, head=(10, 0, 0), elbow=-15, hipsZ=0):
    return {'hips': ('loc', (0, 0, hipsZ)), 'spine': (lean, 0, 0), 'head': head,
            'arm_upper.L': (armL, 0, -8), 'arm_upper.R': (armR, 0, 8), 'arm_lower.L': (elbow, 0, 0), 'arm_lower.R': (elbow, 0, 0),
            'leg_upper.L': (legL, 0, 0), 'leg_upper.R': (legR, 0, 0), 'leg_lower.L': (kneeL, 0, 0), 'leg_lower.R': (kneeR, 0, 0)}

quieto = action(rig, 'quieto', 48, {
    1: pose(18, -70, -66, 0, 0, 0, 0, head=(12, 0, 6)),
    24: pose(22, -64, -72, 0, 0, 0, 0, head=(16, 0, -6), hipsZ=-0.01),
    48: pose(18, -70, -66, 0, 0, 0, 0, head=(12, 0, 6)),
})
caminar = action(rig, 'caminar', 32, {
    1: pose(20, -78, -66, -22, 18, 8, 30, hipsZ=-0.02),
    9: pose(22, -72, -72, 0, 0, 30, 4, head=(16, 0, 4)),
    17: pose(20, -66, -78, 18, -22, 30, 8, hipsZ=-0.02),
    25: pose(22, -72, -72, 0, 0, 4, 30, head=(16, 0, -4)),
    32: pose(20, -78, -66, -22, 18, 8, 30, hipsZ=-0.02),
})
golpe = action(rig, 'golpe', 20, {
    1: pose(20, -70, -70, 0, 0, 0, 0),
    7: pose(5, -150, -60, 0, 0, 0, 0, elbow=-40),
    12: pose(35, -40, -80, 0, 0, 0, 0, elbow=-5),
    20: pose(20, -70, -70, 0, 0, 0, 0),
})
export('zombi')
for act, frames in ((quieto, (1,)), (caminar, (1, 9, 17)), (golpe, (7, 12))):
    preview(rig, 'zombi', act, frames)
