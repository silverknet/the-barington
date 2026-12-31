"""Builds the knight for the game: three versions of the mesh, one skeleton, five movements.

Run with: npm run assets
Blender -b --factory-startup -P tools/knight/build.py -- <work folder> <game folder> [folder for pictures]
Reads materials.json from the work folder. Writes knight.blend there, and knight.glb to the game folder.
"""
import sys, json, math, os
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:]; WORK, GAME = ARGS[:2]; PICTURES = ARGS[2] if len(ARGS) > 2 else None
from model import *
from poses import movements, solve, WALK_SPEED, RUN_SPEED, PELVIS, WAIST, NECK, PLUME, V, M
FPS = 30
MATERIALS = json.load(open(f'{WORK}/materials.json')); ORDER = list(MATERIALS)
forearm = (V(RW) - V(RE)).normalized()
STANDING = dict(legs=LEGS, arms={'R': (RS, RE, RW), 'L': (LS, LE, LW)}, cloth=CLOTH, blade=g.copy(), knuckles=(forearm - g * forearm.dot(g)).normalized())
MOVES = movements(STANDING)
VERSIONS = {'near': pick(), 'middle': simpler(1400, ORDER), 'far': simpler(420, ORDER, patterns=False)}
for name, m in VERSIONS.items(): print(f'KNIGHT {name}: {count(m)} triangles')

# ---------------------------------------------------------------- skeleton
CHAIN = lambda n, k, parent: {f'{n}{i}': (f'{n}{i - 1}' if i > 1 else parent) for i in range(1, k + 1)}
PARENT = {'pelvis': None, 'chest': 'pelvis', 'head': 'chest', 'plume': 'head', **CHAIN('cape', 6, 'chest'), **CHAIN('tabF', 3, 'pelvis'), **CHAIN('tabB', 3, 'pelvis')}
JOINT = {'pelvis': PELVIS, 'chest': WAIST, 'head': NECK, 'plume': PLUME, **CLOTH}
for s in 'LR':
    PARENT.update({f'shoulder{s}': 'chest', f'upper{s}': 'chest', f'fore{s}': f'upper{s}', f'hand{s}': f'fore{s}', f'thigh{s}': 'pelvis', f'shin{s}': f'thigh{s}', f'foot{s}': f'shin{s}'})
    sh, el, wr = STANDING['arms'][s]; hip, knee, ankle, _ = LEGS[s]; JOINT.update({f'shoulder{s}': sh, f'upper{s}': sh, f'fore{s}': el, f'hand{s}': wr, f'thigh{s}': hip, f'shin{s}': knee, f'foot{s}': ankle})
rig = bpy.data.objects.new('knight', bpy.data.armatures.new('knight')); scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for b, parent in PARENT.items():
    e = rig.data.edit_bones.new(b); e.head = JOINT[b]; e.tail = V(JOINT[b]) + V((0, 0, .1)); e.parent = rig.data.edit_bones[parent] if parent else None
bpy.ops.object.mode_set(mode='OBJECT'); rig['walkSpeed'] = WALK_SPEED; rig['runSpeed'] = RUN_SPEED; rig['lands'] = ','.join(f'{n}={m[3]}' for n, m in MOVES.items() if m[3]); rig['repeats'] = ','.join(n for n, m in MOVES.items() if m[2])
paint = bpy.data.materials.new('paint'); paint.use_nodes = True
for name, m in VERSIONS.items():
    me = to_mesh(m, name, ORDER); me.materials.append(paint); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.parent = rig
    for b in PARENT: o.vertex_groups.new(name=b).add([i for i, x in enumerate(m['bones']) if x == b], 1, 'REPLACE')
    o.modifiers.new('rig', 'ARMATURE').object = rig; o.hide_render = name != 'near'; o.hide_set(name != 'near')

# ---------------------------------------------------------------- movements
scene.render.fps = FPS; REST = {b: rig.data.bones[b].matrix_local.copy() for b in PARENT}; rig.animation_data_create()
for name, (pose, seconds, repeats, _) in MOVES.items():
    action = bpy.data.actions.new(name); action.use_fake_user = True; rig.animation_data.action = action; n = round(seconds * FPS); before = {}
    for i in range(n + 1):
        D = solve(pose(i / n), STANDING)
        for b, parent in PARENT.items():
            place = D[b] @ REST[b]; local = REST[b] if not parent else D[parent] @ REST[b]
            at, turn, _ = (local.inverted() @ place).decompose(); bone = rig.pose.bones[b]
            if b in before and before[b].dot(turn) < 0: turn.negate()
            before[b] = turn.copy(); bone.location = at; bone.rotation_quaternion = turn
            bone.keyframe_insert('location', frame=i); bone.keyframe_insert('rotation_quaternion', frame=i)
rig.animation_data.action = bpy.data.actions['ready']; scene.frame_start, scene.frame_end = 0, round(MOVES['ready'][1] * FPS)
for o in scene.objects: o.hide_set(False); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{GAME}/knight.glb', export_normals=False, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_extras=True, export_optimize_animation_size=False, use_selection=True)

# ---------------------------------------------------------------- colours, so it looks right when opened in Blender
def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [*(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c), 1]
nt = paint.node_tree; surface = nt.nodes['Principled BSDF']; surface.inputs['Roughness'].default_value = .5; colour = nt.nodes.new('ShaderNodeVertexColor'); colour.layer_name = 'preview'; nt.links.new(colour.outputs['Color'], surface.inputs['Base Color'])
def preview(me, m, team='#b5332d'):
    t = linear(team); out = []
    for c, k in zip(m['materials'], m['light']): base = linear(MATERIALS[c]['colour']); out += [*(base[i] * (t[i] if MATERIALS[c]['team'] else 1) * k for i in range(3)), 1]
    me.color_attributes.new('preview', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', out)
for name, m in VERSIONS.items(): preview(bpy.data.meshes[name], m); bpy.data.objects[name].hide_set(name != 'near')
bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/knight.blend')

if PICTURES:
    exec(open(f'{HERE}/pictures.py').read())
