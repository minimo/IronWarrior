"""Run in Blender: blender --background --python scripts/build-mechs.py.

Original hard-surface designs. Coordinates below use game axes (Y up, +Z forward).
Keeps an editable workshop scene, exports rigid articulated GLBs, and renders a plate.
"""
import bpy
import bmesh
import math
import json
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/models'
SOURCE = ROOT / 'assets/mechs'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE.mkdir(parents=True, exist_ok=True)
scene = bpy.data.scenes.new('IronWarrior - Mech Workshop')
bpy.context.window.scene = scene


def v(p):
    return Vector((p[0], -p[2], p[1]))


def material(name, color, metal=.65, rough=.36, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color, 1)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    if emission:
        bs.inputs['Emission Color'].default_value = (*color, 1)
        bs.inputs['Emission Strength'].default_value = emission
    return m


def empty(name, parent=None, pos=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = v(pos)
    o['rigRole'] = name
    return o


def mesh(name, parent, verts, faces, mat, bevel=.025):
    data = bpy.data.meshes.new(name)
    data.from_pydata([v(p) for p in verts], [], faces)
    data.update()
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.parent = parent
    o.data.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('Machined edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
        mod = o.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        mod.weight = 40
    return o


def armor(name, parent, pos, size, mat, taper=.68, sweep=0, bevel=.025):
    # Three chamfered octagonal rings form an angular, tapered shell.
    x, y, z = pos
    w, h, d = size
    verts = []
    for height, scale, shift in [(-.5, taper, sweep), (.25, 1, 0), (.5, .78, -sweep*.3)]:
        for a, b in [(-.7,-1),(.7,-1),(1,-.6),(1,.6),(.7,1),(-.7,1),(-1,.6),(-1,-.6)]:
            verts.append((x+a*w*.5*scale, y+height*h, z+b*d*.5*scale+shift))
    faces = [tuple(reversed(range(8))), tuple(range(16,24))]
    for ring in range(2):
        for i in range(8):
            a = ring*8+i
            b = ring*8+(i+1)%8
            faces.append((a,b,b+8,a+8))
    return mesh(name,parent,verts,faces,mat,bevel)


def box(name,parent,pos,size,mat,bevel=.018):
    x,y,z=pos
    w,h,d=[n*.5 for n in size]
    verts=[(x+a*w,y+b*h,z+c*d) for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
    return mesh(name,parent,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(3,7,6,2),(0,4,7,3),(1,2,6,5)],mat,bevel)


def rod(name,parent,start,end,radius,mat,r2=None,vertices=12):
    a,b=v(start),v(end)
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius if r2 is None else r2, depth=(b-a).length, location=(a+b)*.5)
    o=bpy.context.object
    o.name=name
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    o.parent=parent
    o.data.materials.append(mat)
    for poly in o.data.polygons:
        poly.use_smooth=len(poly.vertices)==4
    return o


def build(enemy=False):
    tag='Revenant' if enemy else 'Strider'
    primary=material(tag+' / ceramic alloy', (.23,.052,.042) if enemy else (.46,.53,.55),.7,.32)
    secondary=material(tag+' / graphite',(.043,.037,.043) if enemy else (.066,.094,.11),.72,.38)
    frame=material(tag+' / exposed frame',(.019,.025,.032),.78,.43)
    steel=material(tag+' / machined titanium',(.23,.29,.32),.85,.26)
    accent=material(tag+' / identification',(.82,.30,.09) if enemy else (.91,.57,.16),.5,.36)
    glow=material(tag+' / optics', (1,.075,.018) if enemy else (.035,.75,1),.25,.24,3)
    root=empty(tag)
    root['design']='IW-09 REVENANT' if enemy else 'IW-07 STRIDER'
    torso=empty('Torso',root)
    # High chest, narrow floating waist, recessed central cockpit.
    armor('Reactor spine',torso,(0,3.48,-.12),(.64,1.18,.64),frame)
    armor('Thoracic core',torso,(0,3.98,.04),(1.46,.82,.92),secondary,.60,.16)
    for s in [-1,1]:
        armor('Split pectoral',torso,(s*.43,4.06,.22),(.83,.65,.95),primary,.46,.24)
        armor('Collar blade',torso,(s*.44,4.40,.04),(.76,.17,.67),steel,.55)
        box('Chest ID',torso,(s*.49,4.11,.674),(.31,.055,.025),accent,.007)
        for n in range(4):
            box('Intake louver',torso,(s*.40,3.88-n*.075,.61-n*.055),(.29,.032,.055),frame,.005)
        rod('Abdominal actuator',torso,(s*.27,3.17,.04),(s*.42,3.64,.26),.048,steel)
    armor('Cockpit prow',torso,(0,3.89,.63),(.33,.64,.36),secondary,.4,.09)
    box('Core status',torso,(0,4.13,.825),(.13,.035,.02),glow,.003)
    for y in [3.13,3.27,3.41]:
        armor('Floating abdominal ring',torso,(0,y,.02),(.62,.1,.52),steel,.88)
    armor('Pelvis',torso,(0,2.91,0),(1.08,.42,.65),secondary,.7)
    armor('Pelvic keel',torso,(0,2.76,.36),(.38,.44,.28),primary,.3,.12)
    # Low-profile sensor head, split cheek armor, swept antenna.
    rod('Neck',torso,(0,4.35,0),(0,4.64,0),.135,frame)
    armor('Sensor helmet',torso,(0,4.75,.10),(.53,.39,.69),primary,.60,.1)
    armor('Sensor brow',torso,(0,4.86,.32),(.60,.12,.49),secondary,.7,.08)
    box('Optics recess',torso,(0,4.76,.456),(.40,.115,.05),frame)
    box('Targeting slit',torso,(0,4.78,.487),(.31 if not enemy else .12,.033,.022),glow,.004)
    for s in [-1,1]:
        armor('Cheek',torso,(s*.22,4.68,.27),(.14,.27,.42),secondary,.35,.08)
    rod('Whip antenna',torso,(-.25,4.86,-.12),(-.34,5.30,-.26),.018,steel,.009,8)
    if enemy:
        rod('Antenna pair',torso,(.25,4.86,-.12),(.34,5.20,-.26),.018,steel,.009,8)
    for s, label in [(-1,'R'),(1,'L')]:
        leg=empty('Leg'+label,root,(s*.56,2.78,0))
        rod('Hip axle',leg,(-.25,0,0),(.25,0,0),.205,steel)
        rod('Thigh spar',leg,(0,-.12,0),(s*.10,-1.02,.03),.13,frame)
        armor('Upper leg shell',leg,(s*.04,-.47,.04),(.51,.88,.59),primary,.62,-.08)
        armor('Thigh inset',leg,(s*.05,-.48,.329),(.20,.60,.07),secondary,.4)
        rod('Thigh piston sleeve',leg,(s*.25,-.15,-.16),(s*.29,-.66,-.12),.064,secondary)
        rod('Thigh piston',leg,(s*.29,-.64,-.12),(s*.30,-.95,-.10),.037,steel)
        rod('Knee bearing',leg,(-.20,-1.02,.03),(.39,-1.02,.03),.19,steel)
        armor('Knee blade',leg,(s*.12,-1.02,.30),(.44,.46,.42),primary,.38,.20)
        armor('Knee marking',leg,(s*.12,-.94,.53),(.21,.14,.04),accent,.6,0,.004)
        rod('Shin spar',leg,(s*.12,-1.10,-.04),(s*.17,-2.37,-.02),.115,frame)
        armor('Long shin armor',leg,(s*.15,-1.81,.08),(.48,1.26,.58),primary,.40,.12)
        armor('Shin ridge',leg,(s*.15,-1.72,.35),(.13,.91,.13),secondary,.35,.03)
        armor('Calf drive housing',leg,(s*.18,-1.56,-.35),(.40,.72,.43),secondary,.55,-.07)
        rod('Calf hydraulic',leg,(s*.38,-1.19,-.13),(s*.35,-2.29,-.12),.043,steel)
        for n in range(3):
            box('Calf cooling slit',leg,(s*.18,-1.35-n*.105,-.565),(.23,.04,.025),frame,.003)
        rod('Ankle',leg,(-.06,-2.36,0),(.37,-2.36,0),.135,steel)
        armor('Heel',leg,(s*.17,-2.52,-.21),(.45,.35,.50),secondary,.88)
        armor('Tapered toe',leg,(s*.17,-2.57,.35),(.48,.27,1.12),primary,.74,.12)
        box('Toe split',leg,(s*.17,-2.47,.65),(.045,.026,.41),frame,.003)
        box('Foot sole',leg,(s*.17,-2.71,.27),(.44,.12,1.05),frame)
        armor('Hip side skirt',torso,(s*.64,2.82,-.04),(.33,.56,.64),primary,.40,-.12)
        # Articulated shoulder / arm assembly with exposed elbow joints.
        arm=empty('Arm'+label,torso,(s*1.00,4.15,0))
        rod('Shoulder axle',arm,(-.20,0,0),(.20,0,0),.22,steel)
        armor('Swept shoulder',arm,(s*.25,.13,-.02),(1.0 if enemy else .85,.47,.93),primary,.6,-.10)
        armor('Shoulder top laminate',arm,(s*.25,.34,-.12),(.86 if enemy else .7,.11,.80),secondary,.7)
        armor('Shoulder outer blade',arm,(s*.64,.05,-.07),(.21,.67,.77),primary,.18,-.13)
        box('Shoulder unit stripe',arm,(s*.28,.19,.455),(.29,.06,.028),accent,.004)
        rod('Bicep frame',arm,(s*.12,-.12,0),(s*.16,-.65,.06),.12,frame)
        armor('Bicep shield',arm,(s*.14,-.37,.09),(.35,.49,.38),secondary,.65)
        rod('Elbow axle',arm,(s*.16-.22,-.74,.12),(s*.16+.22,-.74,.12),.16,steel)
        rod('Arm hydraulic',arm,(s*.35,-.31,-.04),(s*.37,-.92,.18),.033,steel)
        armor('Forearm vambrace',arm,(s*.17,-1.03,.28),(.46,.65,.66),primary,.48,.14)
        armor('Wrist cuff',arm,(s*.17,-1.34,.43),(.29,.15,.32),steel,.85)
        box('Manipulator',arm,(s*.17,-1.49,.46),(.29,.23,.32),frame)
        for n in [-1,0,1]:
            box('Finger knuckle',arm,(s*.17+n*.086,-1.48,.639),(.061,.15,.075),steel,.009)
        # Twin vectoring main engines; nozzle axes match the runtime exhaust.
        armor('Back engine nacelle',torso,(s*.47,3.98,-.69),(.44,.96,.59),secondary,.7,-.09)
        armor('Back engine cowling',torso,(s*.47,4.21,-.83),(.48,.44,.55),primary,.65)
        rod('Thruster collar',torso,(s*.47,3.74,-.87),(s*.47,3.74,-1.21),.19,steel,.23)
        rod('Thruster cavity',torso,(s*.47,3.74,-1.215),(s*.47,3.74,-1.23),.179,frame)
        rod('Thruster core',torso,(s*.47,3.74,-1.238),(s*.47,3.74,-1.25),.10,glow)
        empty('Jet'+label,torso,(s*.47,3.74,-1.27))
        armor('Stabilizer',torso,(s*.79,4.25,-.67),(.16,.91,.54),primary,.22,-.25)
        if s==-1:
            # Long gauss rifle held at the right wrist.
            armor('Rifle receiver',arm,(s*.17,-1.43,1.05),(.35,.37,1.37),secondary,.8)
            box('Rifle top rail',arm,(s*.17,-1.20,1.25),(.15,.10,1.70),steel)
            for dx in [-.10,.10]:
                box('Gauss accelerator rail',arm,(s*.17+dx,-1.42,2.09),(.075,.16,1.12),steel,.009)
            box('Barrel dark bore',arm,(s*.17,-1.42,2.61),(.23,.25,.25),frame)
            box('Bore slit',arm,(s*.17,-1.42,2.74),(.09,.09,.018),glow,.003)
            box('Rifle magazine',arm,(s*.17,-1.71,1.02),(.24,.40,.36),secondary)
            for n in range(5):
                box('Rifle cooling fin',arm,(s*.17,-1.43,.83+n*.12),(.39,.24,.035),frame,.004)
            box('Rifle identifier',arm,(s*.17-.181,-1.40,1.42),(.02,.08,.28),accent,.003)
        else:
            armor('Buckler',arm,(s*.40,-.96,.29),(.17,.91,.77),secondary,.28,.12)
    # Offset shoulder missile pack with six visibly recessed launch tubes.
    armor('Launcher support',torso,(.72,4.26,-.54),(.23,.56,.35),steel)
    armor('Missile pack',torso,(.82,4.65,-.44),(.69,.53,1.13),secondary,.87)
    armor('Launcher carapace',torso,(.82,4.91,-.49),(.73,.10,1.08),primary,.85)
    for x in [.62,.82,1.02]:
        for y in [4.53,4.73]:
            rod('Launch tube rim',torso,(x,y,.08),(x,y,.15),.081,steel)
            rod('Launch tube bore',torso,(x,y,.151),(x,y,.158),.061,frame)
            rod('Missile nose',torso,(x,y,.16),(x,y,.185),.025,accent,.008)
    if enemy:
        armor('EW dorsal mast',torso,(-.81,4.71,-.63),(.29,1.00,.53),secondary,.42,-.16)
        box('EW emitter',torso,(-.81,5.07,-.36),(.16,.05,.035),glow,.003)
    return root


units=[build(),build(True)]
stats={}
for root in units:
    # Merge by pivot and material: articulated parts remain separate, small details
    # do not each incur their own draw call. The blend source keeps all components.
    originals=[root,*root.children_recursive]
    bpy.ops.object.select_all(action='DESELECT')
    for o in originals:
        o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.object.duplicate()
    copies=list(bpy.context.selected_objects)
    copy_root=next(o for o in copies if o.parent is None)
    groups={}
    for o in copies:
        if o.type=='MESH':
            bpy.context.view_layer.objects.active=o
            for modifier in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=modifier.name)
            groups.setdefault((o.parent,o.data.materials[0]),[]).append(o)
    for (parent,mat),parts in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts: o.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        parts[0].name=parent.name.split('.')[0]+'_'+mat.name.split(' / ')[1].replace(' ','_')
    export_objects=[copy_root,*copy_root.children_recursive]
    # Blender suffixes duplicated pivot names; restore the runtime contract only
    # for export, then restore the editable originals' names.
    names={o:o.name for o in originals}
    for o in originals: o.name='SOURCE_'+o.name
    for o in export_objects:
        if o.type=='EMPTY': o.name=o.name.split('.')[0]
    bpy.ops.object.select_all(action='DESELECT')
    for o in export_objects: o.select_set(True)
    triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in export_objects if o.type=='MESH')
    filename=root.name.replace('SOURCE_','').lower()+'.glb'
    bpy.ops.export_scene.gltf(filepath=str(OUT/filename),export_format='GLB',use_selection=True,use_active_scene=True,export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    stats[filename]={'triangles':triangles,'meshes':sum(o.type=='MESH' for o in export_objects),'bytes':(OUT/filename).stat().st_size}
    for o in export_objects: bpy.data.objects.remove(o,do_unlink=True)
    for o,name in names.items(): o.name=name

# A reusable studio in the editable file, separate from the runtime GLBs.
units[0].location.x=-2.25
units[1].location.x=2.25
floor_mat=material('Studio floor',(.025,.033,.045),.15,.52)
box('Studio platform',None,(0,-.13,0),(200,.18,200),floor_mat,0)
world=bpy.data.worlds.new('Studio world')
world.use_nodes=True
world.node_tree.nodes.get('Background').inputs[0].default_value=(.08,.11,.16,1)
world.node_tree.nodes.get('Background').inputs[1].default_value=.5
scene.world=world
for name,pos,power,color,size in [('Key',(-4,9,6),1900,(.80,.90,1),7),('Fill',(6,6,2),1500,(1,.72,.49),6),('Rim',(0,8,-5),2300,(.35,.65,1),5)]:
    data=bpy.data.lights.new(name,'AREA'); data.energy=power; data.color=color; data.shape='DISK'; data.size=size
    o=bpy.data.objects.new(name,data); scene.collection.objects.link(o); o.location=v(pos)
    o.rotation_euler=(v((0,2.5,0))-o.location).to_track_quat('-Z','Y').to_euler()
cam_data=bpy.data.cameras.new('Presentation camera')
cam=bpy.data.objects.new('Presentation camera',cam_data); scene.collection.objects.link(cam)
cam.location=v((8,6.5,15)); cam.rotation_euler=(v((0,2.6,0))-cam.location).to_track_quat('-Z','Y').to_euler()
cam_data.type='ORTHO'; cam_data.ortho_scale=11.8; scene.camera=cam
scene.render.engine='CYCLES'; scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.resolution_x=1600; scene.render.resolution_y=1050; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.filepath=str(SOURCE/'mech-lineup.png')
scene.view_settings.view_transform='AgX'
bpy.ops.object.select_all(action='DESELECT')
for root in units: root.select_set(True)
bpy.context.view_layer.objects.active=units[0]
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.shading.color_type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'ironwarrior-mechs.blend'))
(SOURCE/'model-stats.json').write_text(json.dumps(stats,indent=2)+'\n')
print('MECH_EXPORT_COMPLETE',json.dumps(stats))
if '--render-preview' in __import__('sys').argv:
    bpy.ops.render.render(write_still=True)
