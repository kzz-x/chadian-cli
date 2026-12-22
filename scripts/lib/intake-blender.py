"""Inspect an isolated copy and render only the active camera's short excerpt."""
import bpy, json, os, sys, math
root = os.path.abspath(sys.argv[-1])
scene = bpy.context.scene
if not scene.camera:
    raise RuntimeError("缺少正式摄影机")
from pathlib import Path
brushes = Path(bpy.utils.system_resource('DATAFILES',path='assets/brushes')).resolve()
def installed_brush(path):
    p=Path(path).resolve()
    # Blender records built-in brushes as relative paths, even for a new factory file.
    return (p.name.startswith('essentials_brushes-') and (brushes/p.name).is_file()
            and p.parts[-4:-1]==('datafiles','assets','brushes') and not bpy.data.libraries)
if any(not installed_brush(p) for p in bpy.utils.blend_paths(absolute=True, packed=False)):
    raise RuntimeError("存在未打包的外部依赖，请先核对并打包")
group=getattr(scene,"compositing_node_group",None)
if ((scene.sequence_editor and len(scene.sequence_editor.strips)>0) or
        (group and any(n.type not in {'R_LAYERS','GROUP_OUTPUT','GROUP_INPUT','COMPOSITE'} for n in group.nodes))):
    raise RuntimeError("合成或序列工程需要单独核验")
if any(x.animation_data and x.animation_data.drivers for x in bpy.data.objects):
    raise RuntimeError("检测到驱动，请在独立环境检查")
render = scene.render
w, h = render.resolution_x, render.resolution_y
ratio = min(1, 800 / w, 540 / h)
render.resolution_x, render.resolution_y = max(2, int(w*ratio)//2*2), max(2, int(h*ratio)//2*2)
render.resolution_percentage = 100
render.image_settings.file_format = 'PNG'
render.use_compositing = False
render.use_sequencer = False
render.use_file_extension = True
if render.engine == 'CYCLES':
    scene.cycles.device = 'CPU'
    scene.cycles.samples = min(scene.cycles.samples,8)
    scene.cycles.use_denoising = True
start, end = scene.frame_start, scene.frame_end
animated = bool(bpy.data.actions or any(o.modifiers and any(m.type in {'NODES','CLOTH','OCEAN','FLUID','PARTICLE_SYSTEM'} for m in o.modifiers) for o in scene.objects))
fps = render.fps/render.fps_base
count = min(48, max(1, math.ceil(12*(end-start+1)/fps))) if animated else 1
for n in range(count):
    scene.frame_set(min(end, start + round(n*fps/12)))
    render.filepath = os.path.join(root, 'frame-%04d.png'%n)
    bpy.ops.render.render(write_still=True)
with open(os.path.join(root,'render.json'),'w',encoding='utf8') as out:
    structure=dict(objects=len(scene.objects), meshes=sum(o.type=='MESH' for o in scene.objects),
                   lights=sum(o.type=='LIGHT' for o in scene.objects), materials=len(bpy.data.materials),
                   actions=len(bpy.data.actions), cameras=sum(o.type=='CAMERA' for o in scene.objects),
                   modifiers=sum(len(o.modifiers) for o in scene.objects),
                   nodeModifiers=sum(m.type=='NODES' for o in scene.objects for m in o.modifiers))
    json.dump(dict(frames=count, camera=scene.camera.name, start=start,end=end,structure=structure),out)
