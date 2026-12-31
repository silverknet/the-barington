"""Strips of poses, to judge the movements by eye. Runs inside build.py."""
rig.hide_render = True
for o in rig.children: o.hide_render = True
def light(power, tint, turn, shadow):
    o = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); o.data.energy = power; o.data.color = tint; o.data.use_shadow = shadow; o.rotation_euler = turn; scene.collection.objects.link(o)
light(3.4, (1, .94, .84), (.85, 0, -.65), True); light(1.3, (.62, .76, 1), (1.1, 0, 2.6), False)
bpy.ops.mesh.primitive_plane_add(size=300); floor = bpy.data.materials.new('floor'); floor.use_nodes = True; floor.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = linear('#8b9096'); bpy.context.object.data.materials.append(floor)
scene.world = bpy.data.worlds.new('sky'); scene.world.use_nodes = True; sky = scene.world.node_tree.nodes['Background']; sky.inputs[0].default_value = linear('#b9c6d2'); sky.inputs[1].default_value = .7
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam; cam.location = (0, -24, 3.2); cam.rotation_euler = (V((0, 0, 1)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 62
scene.render.engine = 'BLENDER_EEVEE'; scene.eevee.taa_render_samples = 16; scene.view_settings.view_transform = 'Standard'; scene.render.resolution_x, scene.render.resolution_y = 2000, 430
def statue(m, D, at, turn):
    me = to_mesh(m, 'pose', ORDER, [D[b] @ v for v, b in zip(m['verts'], m['bones'])]); preview(me, m); me.materials.append(paint)
    o = bpy.data.objects.new('pose', me); o.location = at; o.rotation_euler.z = turn; scene.collection.objects.link(o); return o
def strip(name, items, turn):
    made = [statue(m, D, (i * 1.7 - 5.95, 0, 0), turn) for i, (m, D) in enumerate(items)]
    scene.render.filepath = f'{PICTURES}/{name}.png'; bpy.ops.render.render(write_still=True)
    for o in made: bpy.data.objects.remove(o)
for name in (os.environ.get('MOVES') or ','.join(MOVES)).split(','):
    pose, _, repeats, _ = MOVES[name]
    for view, turn in (('side', math.pi / 2), ('front', .45)): strip(f'{name}-{view}', [(VERSIONS['near'], solve(pose(i / (8 if repeats else 7)), STANDING)) for i in range(8)], turn)
strip('versions', [(VERSIONS[v], solve(MOVES[p][0](t), STANDING)) for v in ('near', 'middle', 'far') for p, t in (('ready', 0), ('swing', .3))], .45)
