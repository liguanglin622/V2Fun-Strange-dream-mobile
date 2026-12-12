#!/usr/bin/env python3
"""Merge the 4 animation GLBs into one skinned character.glb.

- Keeps a single mesh / skin / material (they are identical across the 4 files).
- Collapses 12 skin influences per vertex (JOINTS_0..2) into the standard 4.
- Adds all 4 animation clips (walk / wave / punch / crawl).
- Bakes out horizontal root motion so the character animates in place.
- Replaces the 8192px PNG base colour with a 2048px JPEG.
"""
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
# 原始 5 个 GLB 的目录（可用 GLB_SRC 覆盖）
SRC = os.environ.get("GLB_SRC", os.path.expanduser("~/Desktop/20261212黑松客-房间异想"))

CLIPS = [
    ("walk", "走路.glb"),
    ("wave", "挥手.glb"),
    ("punch", "挥拳.glb"),
    ("crawl", "爬行.glb"),
]

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16,
        5125: np.uint32, 5126: np.float32}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}


def load_glb(path):
    with open(path, "rb") as fh:
        magic, ver, length = struct.unpack("<III", fh.read(12))
        assert magic == 0x46546C67, path
        clen, ctype = struct.unpack("<II", fh.read(8))
        js = json.loads(fh.read(clen).decode("utf-8"))
        blen, btype = struct.unpack("<II", fh.read(8))
        bin_ = fh.read(blen)
    return js, bin_


def read_accessor(js, bin_, idx):
    a = js["accessors"][idx]
    n = NCOMP[a["type"]]
    dt = COMP[a["componentType"]]
    bv = js["bufferViews"][a["bufferView"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride")
    if stride and stride != n * np.dtype(dt).itemsize:
        raw = np.frombuffer(bin_, dtype=np.uint8, count=a["count"] * stride, offset=off)
        raw = raw.reshape(a["count"], stride)[:, : n * np.dtype(dt).itemsize]
        arr = np.ascontiguousarray(raw).view(dt).reshape(a["count"], n)
    else:
        arr = np.frombuffer(bin_, dtype=dt, count=a["count"] * n, offset=off)
        arr = arr.reshape(a["count"], n)
    return arr.astype(np.float32 if dt == np.float32 else arr.dtype)


class Builder:
    def __init__(self):
        self.blob = bytearray()
        self.views = []
        self.accessors = []

    def add_view(self, data, target=None):
        while len(self.blob) % 4:
            self.blob.append(0)
        off = len(self.blob)
        self.blob.extend(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            v["target"] = target
        self.views.append(v)
        return len(self.views) - 1

    def add_accessor(self, arr, type_, comp, target=None, minmax=True, normalized=False):
        data = arr.tobytes()
        vi = self.add_view(data, target)
        a = {"bufferView": vi, "componentType": comp, "count": int(arr.shape[0]), "type": type_}
        if normalized:
            a["normalized"] = True
        if minmax and comp in (5126, 5120, 5121, 5122, 5123, 5125):
            flat = arr.reshape(arr.shape[0], -1)
            a["min"] = [float(x) for x in flat.min(axis=0)]
            a["max"] = [float(x) for x in flat.max(axis=0)]
        self.accessors.append(a)
        return len(self.accessors) - 1


def decode_accessor(js, bin_, idx):
    return read_accessor(js, bin_, idx)


def main():
    js, bin_ = load_glb(os.path.join(SRC, "走路.glb"))
    prim = js["meshes"][0]["primitives"][0]
    attrs = prim["attributes"]

    pos = decode_accessor(js, bin_, attrs["POSITION"])
    uv = decode_accessor(js, bin_, attrs["TEXCOORD_0"])
    idx = decode_accessor(js, bin_, prim["indices"]).reshape(-1)
    ibm = decode_accessor(js, bin_, js["skins"][0]["inverseBindMatrices"])

    joints = np.concatenate([decode_accessor(js, bin_, attrs[f"JOINTS_{i}"]) for i in range(3)], axis=1) if "JOINTS_1" in attrs else decode_accessor(js, bin_, attrs["JOINTS_0"])
    weights = np.concatenate([decode_accessor(js, bin_, attrs[f"WEIGHTS_{i}"]) for i in range(3)], axis=1) if "WEIGHTS_1" in attrs else decode_accessor(js, bin_, attrs["WEIGHTS_0"])

    nv = pos.shape[0]
    print(f"vertices: {nv}, triangles: {len(idx) // 3}, influences: {weights.shape[1]}")

    # top-4 influences, renormalised
    order = np.argsort(-weights, axis=1)[:, :4]
    top_w = np.take_along_axis(weights, order, axis=1)
    top_j = np.take_along_axis(joints, order, axis=1)
    s = top_w.sum(axis=1, keepdims=True)
    s[s == 0] = 1
    top_w = top_w / s
    top_j = top_j.astype(np.uint8)

    # texture -> 2048 jpeg
    img_view = js["bufferViews"][js["images"][0]["bufferView"]]
    tex_bytes = bin_[img_view.get("byteOffset", 0): img_view.get("byteOffset", 0) + img_view["byteLength"]]
    import io

    im = Image.open(io.BytesIO(tex_bytes)).convert("RGB")
    if im.size[0] > 2048:
        im = im.resize((2048, 2048), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=90, optimize=True)
    jpeg = buf.getvalue()
    print(f"texture: {im.size} -> {len(jpeg) / 1e6:.2f} MB")

    b = Builder()
    a_pos = b.add_accessor(pos.astype(np.float32), "VEC3", 5126, 34962)
    a_uv = b.add_accessor(uv.astype(np.float32), "VEC2", 5126, 34962)
    a_j = b.add_accessor(top_j, "VEC4", 5121, 34962)
    a_w = b.add_accessor(top_w.astype(np.float32), "VEC4", 5126, 34962)
    a_idx = b.add_accessor(idx.astype(np.uint32), "SCALAR", 5125, 34963)
    a_ibm = b.add_accessor(ibm.astype(np.float32), "MAT4", 5126)

    tex_view = b.add_view(jpeg)

    # animations
    hips_idx = next(i for i, n in enumerate(js["nodes"]) if n.get("name") == "Hips")
    animations = []
    for clip_name, fname in CLIPS:
        cjs, cbin = load_glb(os.path.join(SRC, fname))
        src_an = cjs["animations"][0]
        # map source accessor index -> new accessor index
        amap = {}
        samplers = []
        channels = []
        for si, sampler in enumerate(src_an["samplers"]):
            new_s = {"interpolation": sampler.get("interpolation", "LINEAR")}
            for key in ("input", "output"):
                src_acc = sampler[key]
                if src_acc not in amap:
                    arr = decode_accessor(cjs, cbin, src_acc)
                    acc = cjs["accessors"][src_acc]
                    if key == "input":
                        arr = arr.reshape(-1)
                        amap[src_acc] = b.add_accessor(arr, "SCALAR", 5126)
                    else:
                        t = NCOMP[acc["type"]]
                        arr = arr.reshape(-1, t)
                        new_idx = b.add_accessor(arr, acc["type"], acc["componentType"])
                        amap[src_acc] = new_idx
                new_s[key] = amap[src_acc]
            samplers.append(new_s)
        # channels + root-motion removal on Hips translation
        for ch in src_an["channels"]:
            node = ch["target"]["node"]
            path = ch["target"]["path"]
            s = samplers[ch["sampler"]]
            if node == hips_idx and path == "translation":
                out_idx = s["output"]
                acc = b.accessors[out_idx]
                vi = acc["bufferView"]
                v = b.views[vi]
                arr = np.frombuffer(bytes(b.blob[v["byteOffset"]: v["byteOffset"] + v["byteLength"]]), dtype=np.float32, count=acc["count"] * 3).reshape(-1, 3).copy()
                if clip_name in ("walk", "crawl"):
                    arr[:, 0] -= arr[0, 0]
                    arr[:, 2] -= arr[0, 2]
                data = arr.astype(np.float32).tobytes()
                assert len(data) == v["byteLength"]
                b.blob[v["byteOffset"]: v["byteOffset"] + v["byteLength"]] = data
            channels.append({"sampler": ch["sampler"], "target": {"node": node, "path": path}})
        animations.append({"name": clip_name, "channels": channels, "samplers": samplers})
        print(f"clip {clip_name}: {len(channels)} channels")

    # rebuild json
    out = {
        "asset": {"version": "2.0", "generator": "room-fusion merge"},
        "scene": 0,
        "scenes": js["scenes"],
        "nodes": js["nodes"],
        "meshes": [{"name": "Character", "primitives": [{
            "attributes": {"POSITION": a_pos, "TEXCOORD_0": a_uv, "JOINTS_0": a_j, "WEIGHTS_0": a_w},
            "indices": a_idx, "material": 0,
        }]}],
        "skins": [{"name": js["skins"][0].get("name", "Armature"),
                   "inverseBindMatrices": a_ibm,
                   "joints": js["skins"][0]["joints"]}],
        "materials": [{
            "name": "CharacterMat",
            "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0, "texCoord": 0},
                "metallicFactor": 0.0,
                "roughnessFactor": 0.62,
            },
        }],
        "textures": [{"sampler": 0, "source": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987}],
        "images": [{"name": "Character_BaseColor", "mimeType": "image/jpeg", "bufferView": tex_view}],
        "accessors": b.accessors,
        "bufferViews": b.views,
        "animations": animations,
        "buffers": [{"byteLength": 0}],
    }
    # keep original node transforms only for scene nodes
    while len(b.blob) % 4:
        b.blob.append(0)
    out["buffers"][0]["byteLength"] = len(b.blob)

    js_bytes = json.dumps(out, separators=(",", ":")).encode("utf-8")
    while len(js_bytes) % 4:
        js_bytes += b" "
    total = 12 + 8 + len(js_bytes) + 8 + len(b.blob)
    with open(os.path.join(ASSETS, "character.glb"), "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total))
        fh.write(struct.pack("<II", len(js_bytes), 0x4E4F534A))
        fh.write(js_bytes)
        fh.write(struct.pack("<II", len(b.blob), 0x004E4942))
        fh.write(b.blob)

    print("wrote character.glb", os.path.getsize(os.path.join(ASSETS, "character.glb")) / 1e6, "MB")


if __name__ == "__main__":
    main()
