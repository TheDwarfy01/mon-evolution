"""Bake official Anny phenotype samples into local Filament GLB morphs.
First diagnostic: material regions on one continuous surface, not actual garments.
No network access or optional SMPL assets permitted during generation.
"""
import sys, json, struct, math, base64
from pathlib import Path
import numpy as np
import torch
import anny
import socket
from native_weight import extend_native,boost_native_thighs,boost_native_belly

# Fail rather than silently fetching external body assets.
def no_network(*a, **kw):
    raise RuntimeError("Anny asset generation must be offline")
socket.create_connection = no_network
socket.socket.connect = no_network
torch.set_num_threads(2)
model = anny.Anny(rig="anny", topology="anny", local_changes="default").to(dtype=torch.float32).eval()
faces = model.faces.detach().cpu().numpy().astype(np.int64)
assert faces.ndim == 2 and faces.shape[1] == 3
regions = [
    ["measure-neck-circ-incr"],
    ["measure-bust-circ-incr"],
    ["l-upperarm-fat-incr", "r-upperarm-fat-incr"],
    ["l-lowerarm-fat-incr", "r-lowerarm-fat-incr"],
    ["measure-waist-circ-incr"],
    ["torso-scale-depth-incr", "stomach-tone-incr"],
    ["measure-hips-circ-incr", "buttocks-volume-incr"],
    ["measure-thigh-circ-incr"],
    ["measure-calf-circ-incr"],
]
assert all(k in model.local_change_labels for region in regions for k in region)
names = [f"region_{i}_{sign}" for i in range(9) for sign in ("plus","minus")] + ["weight_plus","weight_minus"]
def rotation_between(source,target):
    a=source/np.linalg.norm(source)
    b=target/np.linalg.norm(target)
    v=np.cross(a,b)
    c=float(np.dot(a,b))
    # Arms start in an A-pose; the downward target is not antiparallel.
    assert c>-.999, 'Unsupported antiparallel arm direction'
    k=np.array([[0.,-v[2],v[1]],[v[2],0.,-v[0]],[-v[1],v[0],0.]])
    return np.eye(3)+k+(k@k)/(1.+c)

def pose_matrix(rotation):
    matrix=np.eye(4,dtype=np.float32)
    matrix[:3,:3]=rotation
    return torch.from_numpy(matrix)[None]

def joint_positions(bones):
    # One sample contains [joint, row, column] homogeneous matrices.
    # Preserve the joint axis when extracting the translation column.
    assert bones.ndim==3 and tuple(bones.shape)==(len(model.bone_labels),4,4), tuple(bones.shape)
    joints=bones[:, :3, 3].detach().cpu().numpy()
    assert joints.shape==(len(model.bone_labels),3) and np.isfinite(joints).all()
    return joints

def relaxed_arm_pose(bones,clearance):
    # local-ref rotations are in rest-world axes. Aim both arm segments
    # downward in Z-up coordinates, not only in the frontal plane.
    names=list(model.bone_labels)
    joints=joint_positions(bones)
    shoulder_center=np.mean([joints[names.index("upperarm01."+s),0] for s in ("L","R")])
    result={}
    checks=[]
    for s in ("L","R"):
        upper=names.index("upperarm01."+s)
        lower=names.index("lowerarm01."+s)
        wrist=next((names.index(k+"."+s) for k in ("wrist","hand","hand01","wrist01","lowerarm02") if k+"."+s in names),None)
        assert wrist is not None, 'Wrist/forearm joint not found'
        side=1. if joints[upper,0]>shoulder_center else -1.
        u=joints[lower]-joints[upper]
        f=joints[wrist]-joints[lower]
        assert np.linalg.norm(u)>.03 and np.linalg.norm(f)>.025
        upper_target=np.array([side*clearance,-.025,-1.])
        lower_target=np.array([side*max(.055,clearance-.15),-.045,-1.])
        ru=rotation_between(u,upper_target)
        rf=rotation_between(f,ru.T@lower_target)
        result[names[upper]]=pose_matrix(ru)
        result[names[lower]]=pose_matrix(rf)
        checks.append((upper,lower,wrist))
    return result,checks

def sample(gender,weight=.5,changes=None,arm_angle=0.,return_joints=False):
    ph = {k:torch.tensor([.5]) for k in model.phenotype_labels}
    ph.update(gender=torch.tensor([gender]),age=torch.tensor([.67]),weight=torch.tensor([weight]),muscle=torch.tensor([.35]))
    kw = {k:torch.tensor([v]) for k,v in (changes or {}).items()}
    with torch.no_grad():
        out=model(phenotype_kwargs=ph,local_changes_kwargs=kw)
        if arm_angle:
            # Keep more lateral clearance for heavy bodies while removing
            # forward extension in every endpoint. Small variations prevent clipping.
            clearance=.43 if weight>=.95 else (.19 if weight<=.05 else .25)
            if changes and any('arm-fat' in k and v>0 for k,v in changes.items()):
                clearance=max(clearance,.32)
            pose,checks=relaxed_arm_pose(out["bone_poses"][0],clearance)
            posed=model(phenotype_kwargs=ph,local_changes_kwargs=kw,pose_parameters=pose,pose_parameterization="local-ref")
            before=out["vertices"][0]
            after=posed["vertices"][0]
            actual=joint_positions(posed["bone_poses"][0])
            for upper,lower,wrist in checks:
                for a,b in ((upper,lower),(lower,wrist)):
                    d=actual[b]-actual[a]
                    length=np.linalg.norm(d)
                    assert length>1e-6, 'Degenerate arm segment'
                    d=d/length
                    # Reject forward-reaching or upward arms in generated assets.
                    assert d[2]<-.78 and abs(d[1])<.20, f'Arm not relaxed: {d}'
            assert float(torch.max(after[:,0])-torch.min(after[:,0])) < float(torch.max(before[:,0])-torch.min(before[:,0])), 'Arm pose did not narrow silhouette'
            out=posed
    v=out["vertices"][0].detach().cpu().numpy().astype(np.float32)
    # Anny Z-up to glTF Y-up, proper rotation.
    v=v[:,[0,2,1]].copy()
    v[:,2]*=-1
    assert np.isfinite(v).all()
    if return_joints:
        j=joint_positions(out["bone_poses"][0])[:,[0,2,1]].copy()
        j[:,2]*=-1
        return v,j.astype(np.float32)
    return v
def exercise_rig(base_joints,variants):
    # Use the actual Anny articulation weights, not a heuristic body segmentation.
    ids=model.vertex_bone_indices.detach().cpu().numpy()
    weights=model.vertex_bone_weights.detach().cpu().numpy()
    labels=list(model.bone_labels);parents=[int(p) for p in model.bone_parents]
    assert len(labels)==len(parents)==len(base_joints)
    assert len(labels)<65536 and len(ids)==13718 and ids.shape==weights.shape
    assert np.isfinite(weights).all() and np.all(weights>=0)
    # WebGL uses four influences; retain strongest and normalize, pad if needed.
    order=np.argsort(-weights,axis=1)[:,:4]
    i=np.take_along_axis(ids,order,axis=1)
    w=np.take_along_axis(weights,order,axis=1)
    retained=w.sum(1)
    assert np.all(retained>0) and np.all(i>=0) and np.all(i<len(labels))
    if i.shape[1]<4:
        pad=4-i.shape[1];i=np.pad(i,((0,0),(0,pad)));w=np.pad(w,((0,0),(0,pad)))
    w=w/retained[:,None]
    encode=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode("ascii")
    joints=np.stack([base_joints]+[q-base_joints for q in variants]).astype("<f4")
    assert joints.shape==(21,len(labels),3) and np.isfinite(joints).all()
    for side in ("L","R"):
        for stem in ("upperarm01","lowerarm01","wrist","upperleg01","lowerleg01","foot"):
            assert stem+"."+side in labels, "Missing animation joint: "+stem+"."+side
    print("Anny native exercise rig:",len(labels),"joints; minimum retained weight",float(retained.min()))
    return {"version":1,"vertices":len(i),"labels":labels,"parents":parents,
            "indices":encode(i.astype("<u2")),"weights":encode(w.astype("<f4")),
            "jointMorphs":encode(joints),"minimumRetainedWeight":float(retained.min())}
def normals(v):
    n=np.zeros_like(v)
    f=np.cross(v[faces[:,1]]-v[faces[:,0]],v[faces[:,2]]-v[faces[:,0]])
    for j in range(3): np.add.at(n,faces[:,j],f)
    n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    return n
def export(gender,path):
    base=sample(gender)
    assert base.shape[0]>10000 and faces.max()<len(base)
    local=[{k:sign*.65 for k in region} for region in regions for sign in (1,-1)]
    variants=[sample(gender,changes=changes) for changes in local]
    # Heavy endpoint: only native phenotype and native local-change parameters.
    # Keep male chest and stomach tone native, avoid manually sculpting ribs or breasts.
    old_heavy={k:.65 for i in (2,3,4,6,7,8) for k in regions[i]}
    old_heavy['torso-scale-depth-incr']=.65
    heavy={k:.95 for k in old_heavy}
    old_endpoint=sample(gender,1.,old_heavy)
    native_endpoint=sample(gender,1.,heavy)
    extended,factor=extend_native(base,old_endpoint,native_endpoint)
    # Compare two native heavy samples differing only by thigh circumference.
    without_thigh={**heavy,'measure-thigh-circ-incr':0.}
    extended=boost_native_thighs(base,extended,native_endpoint,sample(gender,1.,without_thigh))
    extended=boost_native_belly(base,extended,native_endpoint,
        sample(gender,1.,{**heavy,'torso-scale-depth-incr':0.}),
        sample(gender,1.,{**heavy,'measure-waist-circ-incr':0.}),bool(gender))
    variants += [extended,sample(gender,0.)]
    # Keep the original garment classification, then apply the rig displacement
    # after fabric smoothing. Heavy endpoint uses a smaller angle for clearance.
    posed_base,base_joints=sample(gender,arm_angle=12.,return_joints=True)
    posed_pairs=[sample(gender,changes=changes,arm_angle=12. if i not in (4,6) else 8.,return_joints=True) for i,changes in enumerate(local)]
    # Native arm articulation is evaluated separately from the volume
    # extrapolation. Leave extra clearance for the new heavy endpoint.
    posed_pairs += [sample(gender,1.,heavy,arm_angle=2.5,return_joints=True),sample(gender,0.,arm_angle=13.,return_joints=True)]
    posed=[v for v,j in posed_pairs]
    rig=exercise_rig(base_joints,[j for v,j in posed_pairs])
    offsets=np.stack([posed_base-base]+[p-q for p,q in zip(posed,variants)])
    offsets[19]=posed[18]-native_endpoint
    assert offsets.shape==(21,len(base),3) and np.isfinite(offsets).all()
    np.save(path.with_suffix('.pose.npy'),offsets)
    print('Arm pose base width',float(np.ptp(base[:,0])),'->',float(np.ptp(posed_base[:,0])))
    assert np.abs(extended-base).max()<.45
    assert all(v.shape==base.shape for v in variants)
    assert all(np.max(np.abs(v-base))>1e-5 for v in variants)
    # One topologically continuous body; colour only, no duplicate cloth shells.
    # This lets us evaluate the shape without the prior clothing intersections.
    lo,hi=base[:,1].min(),base[:,1].max()
    h=hi-lo
    center=base[faces].mean(axis=1)
    t=(center[:,1]-lo)/h
    x=np.abs(center[:,0]-np.median(base[:,0]))/h
    shirt=(t>.50)&(t<.79)&(x<.21)
    pants=(t>.12)&(t<=.50)&(x<.25)
    # Ensure covered pelvis and torso, avoiding gaps between color regions.
    shirt |= (t>.50)&(t<.76)&(x<.27)
    group=np.where(shirt,1,np.where(pants,2,0))
    b=bytearray()
    d={"asset":{"version":"2.0","generator":"IMC Anny 0.6.2 local morph diagnostic"},
       "buffers":[{"byteLength":0}],"bufferViews":[],"accessors":[],
       "materials":[],"meshes":[],"nodes":[],"scenes":[{"nodes":[0]}],"scene":0}
    def acc(a,typ,component,target=None,bounds=False):
        a=np.ascontiguousarray(a)
        while len(b)%4:b.append(0)
        view={"buffer":0,"byteOffset":len(b),"byteLength":a.nbytes}
        if target:view["target"]=target
        d["bufferViews"].append(view); b.extend(a.tobytes())
        info={"bufferView":len(d["bufferViews"])-1,"componentType":component,"count":len(a),"type":typ}
        if bounds:info.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        d["accessors"].append(info)
        return len(d["accessors"])-1
    bn=normals(base)
    pos=acc(base.astype("<f4"),"VEC3",5126,34962,True)
    nor=acc(bn.astype("<f4"),"VEC3",5126,34962)
    targets=[]
    for v in variants:
        targets.append({"POSITION":acc((v-base).astype("<f4"),"VEC3",5126,None,True),
                        "NORMAL":acc((normals(v)-bn).astype("<f4"),"VEC3",5126)})
    primitives=[]
    for i,(name,color) in enumerate([("Skin",[.68,.46,.34,1]),("ShirtProxy",[.26,.45,.56,1]),("PantsProxy",[.15,.19,.23,1])]):
        ix=faces[group==i].reshape(-1).astype("<u2")
        assert len(ix)>0 and faces.max()<65536
        d["materials"].append({"name":name,"doubleSided":True,"pbrMetallicRoughness":{"baseColorFactor":color,"roughnessFactor":.9,"metallicFactor":0}})
        primitives.append({"attributes":{"POSITION":pos,"NORMAL":nor},"indices":acc(ix,"SCALAR",5123,34963),"material":i,"targets":targets})
    d["meshes"]=[{"name":"Anny","primitives":primitives,"weights":[0.]*20,"extras":{"targetNames":names,"exerciseRig":rig}}]
    d["nodes"]=[{"name":"Anny","mesh":0}]
    while len(b)%4:b.append(0)
    d["buffers"][0]["byteLength"]=len(b)
    j=json.dumps(d,separators=(",",":")).encode();j+=b" "*(-len(j)%4)
    raw=struct.pack("<III",0x46546c67,2,28+len(j)+len(b))+struct.pack("<II",len(j),0x4e4f534a)+j+struct.pack("<II",len(b),0x004e4942)+b
    path.write_bytes(raw)
    print(path,len(raw),"bytes",len(base),"vertices",len(faces),"faces", "weight excursion",float(np.max(np.abs(variants[-2]-base))))
    assert len(raw)<14_000_000
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
export(0.,out/"anny-male-morph.glb")
export(1.,out/"anny-female-morph.glb")
