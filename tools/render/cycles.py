"""Render the same application equipment through Blender Cycles.

Usage
    blender -b --python tools/render/cycles.py -- /tmp/terminal-render docs/terminal-3d

Run export-assets.cjs first. The exported GLBs carry the actual web model geometry,
colours and decals. This script adds photographic surfaces, path tracing and a
metre-scaled inspection stage. The stage is a visual study of the equipment.
"""
import bpy, math, sys, pathlib, json, struct, re
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
source=pathlib.Path(args[0] if args else '/tmp/terminal-render').resolve()
out=pathlib.Path(args[1] if len(args)>1 else 'docs/terminal-3d').resolve();out.mkdir(parents=True,exist_ok=True)
root=pathlib.Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=128;scene.cycles.use_denoising=getattr(bpy.app.build_options,'openimagedenoise',False);scene.cycles.adaptive_threshold=.02
scene.cycles.max_bounces=8;scene.cycles.transparent_max_bounces=8
scene.render.resolution_x=1920;scene.render.resolution_y=1080;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.7;scene.render.image_settings.file_format='PNG'
world=bpy.data.worlds.new('Outdoor HDR reflection light');scene.world=world;world.use_nodes=True
nodes=world.node_tree.nodes;nodes.clear();env=nodes.new('ShaderNodeTexEnvironment');env.image=bpy.data.images.load(str(root/'assets/pbr/outdoor-sky.hdr'))
back=nodes.new('ShaderNodeBackground');back.inputs['Strength'].default_value=.55
output=nodes.new('ShaderNodeOutputWorld');world.node_tree.links.new(env.outputs['Color'],back.inputs['Color']);world.node_tree.links.new(back.outputs[0],output.inputs[0])
def mat(name,color,metal=0,rough=.4):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 return m
steel=mat('Galvanized structural steel',(.37,.42,.44),.85,.31)
yellow=mat('Safety yellow',(.83,.47,.035),.06,.42)
roof=mat('Coated roofing',(.19,.25,.29),.55,.38)
black=mat('Drain grate',(.035,.045,.05),.7,.48)
def cube(name,p,size,m,bevel=.015):
 vertices=[(i*size[0]/2,j*size[1]/2,k*size[2]/2) for i,j,k in [(-1,-1,-1),(-1,-1,1),(-1,1,-1),(-1,1,1),(1,-1,-1),(1,-1,1),(1,1,-1),(1,1,1)]]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)]);mesh.update()
 o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o);o.location=p;o.data.materials.append(m)
 if bevel:
  mod=o.modifiers.new('Manufactured edge bevel','BEVEL');mod.width=bevel;mod.segments=2
 return o
def import_model(file,p,rotation=0):
 before=set(bpy.context.scene.objects);images_before=set(bpy.data.images)
 bpy.ops.import_scene.gltf(filepath=str(source/file))
 # Resolve embedded PNG decals explicitly before packing the final blend.
 data=(source/file).read_bytes();length=struct.unpack_from('<I',data,12)[0];gltf=json.loads(data[20:20+length]);binary_start=28+length
 for image in set(bpy.data.images)-images_before:
  index=re.match(r'Image_(\d+)',image.name)
  if not index:continue
  record=gltf['images'][int(index.group(1))];view=gltf['bufferViews'][record['bufferView']]
  offset=binary_start+view.get('byteOffset',0);raw=data[offset:offset+view['byteLength']]
  image_path=source/(file+'-decal-'+index.group(1)+'.png');image_path.write_bytes(raw)
  image.filepath=str(image_path);image.reload();image.pack()

 objects=list(set(scene.objects)-before)
 anchor=bpy.data.objects.new(file,None);scene.collection.objects.link(anchor)
 for o in objects:
  if o.parent is None:o.parent=anchor
 anchor.location=p;anchor.rotation_euler.z=rotation
 for o in objects:
  if o.type!='MESH':continue
  if len(o.data.polygons)<30:
   b=o.modifiers.new('Machined edges','BEVEL');b.width=.004;b.segments=2
 return anchor
def photographic_floor():
 m=mat('Scanned worn concrete',(.7,.7,.7),0,1);n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
 coord=n.new('ShaderNodeTexCoord');mapping=n.new('ShaderNodeVectorMath');mapping.operation='SCALE';mapping.inputs[3].default_value=.2;l.new(coord.outputs['Position'] if 'Position' in coord.outputs else coord.outputs['Object'],mapping.inputs[0])
 for suffix,channel in [('albedo','Base Color'),('roughness','Roughness'),('normal','Normal')]:
  image=n.new('ShaderNodeTexImage');image.image=bpy.data.images.load(str(root/('assets/pbr/concrete_floor_worn_001_'+suffix+'.jpg')));image.projection='BOX';image.projection_blend=.15;l.new(mapping.outputs[0],image.inputs['Vector'])
  if suffix!='albedo':image.image.colorspace_settings.name='Non-Color'
  if suffix=='normal':
   normal=n.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.32;l.new(image.outputs['Color'],normal.inputs['Color']);l.new(normal.outputs[0],p.inputs[channel])
  else:l.new(image.outputs['Color'],p.inputs[channel])
 cube('Concrete forecourt',(0,0,-.14),(200,200,.25),m,0)
photographic_floor()
truck=import_model('sjip-truck.glb',(0,0,0))
iso=import_model('iso-tank.glb',(-7,-4,.01),math.pi/2)
risers=import_model('gantry-risers.glb',(4.8,1,0),math.pi/2)
# Open loading canopy with corrugated roof, bolted baseplates and I-section columns.
for x in [-3.4,6.5]:
 for y in [-8,8]:
  cube('Column concrete foundation',(x,y,.14),(.85,.85,.28),mat('Foundation '+str((x,y)),(.46,.47,.44),0,.91))
  cube('Column baseplate',(x,y,.31),(.48,.48,.055),steel)
  cube('I column web',(x,y,3.65),(.018,.29,6.6),steel)
  for sign in [-1,1]:cube('I column flange',(x,y+sign*.15,3.65),(.31,.023,6.6),steel)
  for dx in [-.17,.17]:
   for dy in [-.17,.17]:
    bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.034,depth=.035,location=(x+dx,y+dy,.359));bpy.context.object.data.materials.append(steel)
for y in [-8,-4,0,4,8]:
 cube('Roof truss lower chord',(1.55,y,6.6),(10.7,.16,.18),steel)
 cube('Roof purlin',(1.55,y,7.0),(11.7,.1,.18),steel)
for i in range(80):
 y=-8.6+i*.22
 cube('Corrugated canopy panel',(1.55,y,7.12),(12,.225,.027),roof,.002)
 cube('Raised roof seam',(1.55,y,7.15),(12,.035,.042),roof,.003)
# Walkway and guard rail beside the four-riser skid.
for x in [3.1,5.4]:
 for y in [-4.5,-2.5,0,2.5,4.5]:
  cube('Guardrail post',(x,y,1.15),(.05,.05,1.1),yellow,.003)
 for z in [.9,1.65]:cube('Guardrail',(x,0,z),(.045,9,.045),yellow,.003)
for y in [-5.5,5.5]:cube('Bay marking',(1.0,y,.006),(4.6,.12,.012),yellow,.001)
for x in [-1.5,3.4]:cube('Bay lane',(x,0,.007),(.12,16,.012),yellow,.001)
for j in range(60):cube('Channel drain grate',(3.8,-7+j*.235,.02),(.6,.03,.04),black,.001)
# Large soft daylight source and sun provide contact, cast shadows and reflections.
light=bpy.data.lights.new('Afternoon sun','SUN');light.energy=2.3;light.angle=math.radians(2)
o=bpy.data.objects.new('Afternoon sun',light);scene.collection.objects.link(o);o.rotation_euler=(math.radians(28),math.radians(-25),math.radians(-35))
def camera(p,target,lens=48):
 bpy.ops.object.camera_add(location=p);c=bpy.context.object;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=lens;scene.camera=c
camera((20,-25,12),(1,0,2.2),46)
# Package the full inspection scene so the exact render can be reproduced.
for image in bpy.data.images:
 if image.source=='FILE' and not image.packed_file:image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'sjip-gantry-cycles.blend'),compress=True)
scene.render.filepath=str(out/'sjip-gantry-cycles.png');bpy.ops.render.render(write_still=True)
# A second view of the same scene examines the actual T11 end frame and outlet.
scene.camera.location=(-15,-15,6);scene.camera.rotation_euler=(Vector((-6,-3.6,1.3))-scene.camera.location).to_track_quat('-Z','Y').to_euler();scene.camera.data.lens=55
scene.render.filepath=str(out/'iso-tank-cycles.png');bpy.ops.render.render(write_still=True)
