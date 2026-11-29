# Joins a numbered sequence of pictures (tools/capture/rec-0000.png ..., saved by tools/capture-server.js while the
# game plays a camera path) into an MP4 with Blender's video editor, at the pictures' size. For the promo material.
#   blender -b -P tools/models/video.py -- [prefix=rec-] [out=sol-loco-recorrido.mp4] [fps=24] [sound.wav]
# With a sound file (tools/models/musica.py makes one), it goes under the pictures as AAC.
import bpy, os, sys
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
prefix = args[0] if len(args) > 0 else 'rec-'
out = args[1] if len(args) > 1 else 'sol-loco-recorrido.mp4'
fps = int(args[2]) if len(args) > 2 else 24
sound = os.path.abspath(args[3]) if len(args) > 3 else None
DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'capture'))
files = sorted(f for f in os.listdir(DIR) if f.startswith(prefix) and f.endswith('.png'))
if not files:
    raise SystemExit('No hay cuadros con ' + prefix)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = fps
im = bpy.data.images.load(os.path.join(DIR, files[0]))           # the video takes the pictures' size (wide or tall)
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = im.size[0], im.size[1], 100
se = sc.sequence_editor_create()
strip = se.strips.new_image('rec', os.path.join(DIR, files[0]), channel=1, frame_start=1) if hasattr(se, 'strips') else se.sequences.new_image('rec', os.path.join(DIR, files[0]), channel=1, frame_start=1)
for f in files[1:]:
    strip.elements.append(f)
sc.frame_start, sc.frame_end = 1, len(files)
if sound:
    (se.strips if hasattr(se, 'strips') else se.sequences).new_sound('sound', sound, channel=2, frame_start=1)
sc.render.image_settings.file_format = 'FFMPEG'
sc.render.ffmpeg.format = 'MPEG4'
sc.render.ffmpeg.codec = 'H264'
sc.render.ffmpeg.constant_rate_factor = 'HIGH'
sc.render.ffmpeg.ffmpeg_preset = 'GOOD'
if sound:
    sc.render.ffmpeg.audio_codec = 'AAC'; sc.render.ffmpeg.audio_bitrate = 192; sc.render.ffmpeg.audio_channels = 'STEREO'
sc.render.filepath = os.path.join(DIR, out)
bpy.ops.render.render(animation=True)
print('Video: ' + os.path.join(DIR, out) + ' (' + str(len(files)) + ' cuadros)')
