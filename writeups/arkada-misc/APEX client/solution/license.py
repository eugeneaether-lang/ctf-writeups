import sys
A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";M=(1<<64)-1
def R(x,n):x&=M;return((x<<n)|(x>>(64-n)))&M
def mix(s,b,i):
 u=b&255;s^=(u<<((i&7)*8))&M;return(R((s+u*0x9E3779B1+(i+1)*17)&M,5)*0xC2B2AE3D27D4EB4F)&M
def mint(n):
 s=0x6D2B79F5A5C3F00D
 for i,v in enumerate([0x10,1,0x14,9,0x1D,0x1E,5]):s=mix(s,v^0x51,i)
 for i,b in enumerate(n.encode()):s=mix(s,b,i)
 b="".join(A[(s>>(i*5))&31] for i in range(8));return f"APX-{b[:4]}-{b[4:]}"
n=sys.argv[1] if len(sys.argv)>1 else sys.stdin.read().rstrip("\n\r")
print(mint(n))
