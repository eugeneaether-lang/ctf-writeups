"""Reconstruct and read the two plates from the player ZIP."""
import argparse
import json, os, shutil, subprocess, zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np
from plates import FONT,glyphs


def exposures(movie):
    ff=os.environ.get('FFMPEG') or shutil.which('ffmpeg')
    if not ff: raise RuntimeError("Set FFMPEG")
    result=[]
    for x,y in [(992,254),(722,84)]:
        gray=subprocess.check_output([ff,'-loglevel','error','-i',str(movie),'-vf',
            f'trim=start_frame=240:end_frame=960,crop=50:50:{x}:{y},format=gray','-f','rawvideo','-pix_fmt','gray','-'])
        luminance=np.frombuffer(gray,np.uint8).reshape(3,240,2500).mean(axis=2)
        peaks=luminance.argmax(axis=1)
        assert np.all(peaks==peaks[0]),peaks
        result.append(int(peaks[0]))
    print("First cycle:",result)
    return np.deg2rad(np.array(result)*360/240)

def read_meshes(blob):
    size=int.from_bytes(blob[12:16],'little')
    meta=json.loads(blob[20:20+size])
    assert blob[:4]==b'glTF' and int.from_bytes(blob[8:12],'little')==len(blob)
    assert blob[24+size:28+size]==b'BIN\0'
    views=meta['bufferViews']
    vertices={}
    assert meta['scenes'][meta['scene']]['name']=='Cabinet 360'
    assert meta['animations'][0]['name']=='Revolution'
    for mesh in meta['meshes'][:6]:
        prim=mesh['primitives'][0]
        ac=meta['accessors'][prim['attributes']['POSITION']]
        view=views[ac['bufferView']]
        data=np.frombuffer(blob,'<f4',3*ac['count'],28+size+view['byteOffset']).reshape(-1,3)
        assert np.isfinite(data).all() and view['byteLength']==data.nbytes
        assert np.allclose(data.min(0),ac['min']) and np.allclose(data.max(0),ac['max'])
        vertices[mesh['name']]=data.astype(float)
    return vertices

def light(a):
    return -np.array([np.cos(a),np.sin(a),np.sqrt(3)])/2

def shadow(v,angle):
    p=np.vstack([v['Filigree I'],v['Filigree II']]).reshape(-1,6,3).mean(axis=1)
    ray=light(angle)
    q=(p[:,:2]-p[:,2:]*ray[:2]/ray[2]).round(3)
    xy,n=np.unique(q,axis=0,return_counts=True)
    xy=xy[n==2]*[-1,1]
    xy[:,0]=np.rint((xy[:,0]+43.92)/.14)*.14-43.92
    return xy

def reflected(v,angle,height):
    m=v['Speculum'].reshape(-1,6,3)
    normal=np.cross(m[:,1]-m[:,0],m[:,2]-m[:,0])
    normal/=np.linalg.norm(normal,axis=1,keepdims=True)
    i=light(angle)
    r=i-2*(normal@i)[:,None]*normal
    assert np.all(r[:,2]>0)
    p=m.mean(axis=1)
    q=(p+r*((height-p[:,2:])/r[:,2:]))[:,:2]
    return q-(q.max(0)+q.min(0))/2

def cells(xy,front):
    r=np.linalg.norm(xy,axis=1)/(.8 if front else 1.)
    t=np.degrees(np.arctan2(xy[:,1],xy[:,0]))
    f=((t-141) if front else (90-t))%360
    cols=7*np.floor(f/3)+3+np.rint(np.deg2rad(f%3-1.5)*36/.285)
    ink=np.histogram2d(-r,cols,bins=(7,840),range=((-37.12,-34.88),(-.5,839.5)))[0]>=2
    return ink.reshape(7,120,7).transpose(1,0,2)[:,:,1:6]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.archive) as z, TemporaryDirectory() as tmp:
        assert sorted(z.namelist())==['metadata.json','original.glb','preview.mp4']
        metadata=json.loads(z.read('metadata.json'))
        video=Path(tmp)/'preview.mp4'
        video.write_bytes(z.read(video.name))
        a,b=exposures(video)
        v=read_meshes(z.read('original.glb'))
    rear=shadow(v,a)
    front=reflected(v,b,metadata['survey']['plates'][1]['z_mm'])
    print("Points:",len(rear),len(front))
    x,y=cells(rear,False),cells(front,True)
    alphabet={glyphs(c)[0].tobytes():c for c in FONT}
    assert len(alphabet)==len(FONT)
    indices=np.flatnonzero(np.all(x==y,axis=(1,2)))
    print("Positions:",indices+1)
    result=''.join(alphabet[x[i].tobytes()] for i in indices)
    print(f"DataCity{{{result}}}")
if __name__=='__main__': main()
