#!/usr/bin/env python3
"""Produce v2 sign request / assemble an APK with an offline signature.

No private key ever used here. Android APK Signature Scheme v2, RSA PKCS1 SHA256
algorithm 0x0103. This utility signs the exact release unsigned APK bytes.
"""
import argparse,base64,hashlib,json,struct,zipfile
from pathlib import Path

MAGIC=b'APK Sig Block 42'
V2_ID=0x7109871a
ALGO=0x0103

def lp(v):return struct.pack('<I',len(v))+v

def unsigned_layout(b):
 pos=b.rfind(b'PK\x05\x06')
 if pos<0 or len(b)<pos+22:raise ValueError('ZIP EOCD not found')
 disk,cd_disk,each,count,sz,offset=struct.unpack_from('<HHHHII',b,pos+4)
 comment=struct.unpack_from('<H',b,pos+20)[0]
 if (disk,cd_disk)!=(0,0) or each!=count or offset+sz!=pos or pos+22+comment!=len(b):
  raise ValueError('Unsupported ZIP layout')
 if offset and b[offset-16:offset]==MAGIC:raise ValueError('Already signed')
 return offset,pos,count

def digest_of_parts(parts):
 digests=[]
 for part in parts:
  for n in range(0,len(part),1024*1024):
   chunk=part[n:n+1024*1024]
   digests.append(hashlib.sha256(b'\xa5'+struct.pack('<I',len(chunk))+chunk).digest())
 return hashlib.sha256(b'\x5a'+struct.pack('<I',len(digests))+b''.join(digests)).digest()

def prepare(b,certder):
 off,eocd,n=unsigned_layout(b)
 end=bytearray(b[eocd:]);struct.pack_into('<I',end,16,off)
 digest=digest_of_parts([b[:off],b[off:eocd],bytes(end)])
 signed_data=lp(lp(struct.pack('<I',ALGO)+lp(digest)))+lp(lp(certder))+lp(b'')
 return signed_data,digest,off,eocd,n

def request(apk,cert,out):
 data=Path(apk).read_bytes()
 with zipfile.ZipFile(apk) as z:
  assert z.testzip() is None
  names=z.namelist()
  assert len(names)==len(set(names))
  assert 'classes.dex' in names and 'AndroidManifest.xml' in names
 signed_data,digest,off,eocd,n=prepare(data,cert)
 payload={'unsignedAPK_SHA256':hashlib.sha256(data).hexdigest(),
          'unsignedAPK_size':len(data),
          'signingAlgorithm':'APK v2 RSA_PKCS1_SHA256_0x0103',
          'certSHA1':hashlib.sha1(cert).hexdigest(),
          'certSHA256':hashlib.sha256(cert).hexdigest(),
          'signedDataB64':base64.b64encode(signed_data).decode(),
          'contentDigestHex':digest.hex(),
          'entryCount':n,'centralDirectoryOffset':off}
 Path(out).write_text(json.dumps(payload,indent=2)+'\n')
 print(json.dumps({k:v for k,v in payload.items() if k!='signedDataB64'}))

def assemble(apk,cert,signfile,requestfile,out):
 from cryptography import x509
 from cryptography.hazmat.primitives import hashes,serialization
 from cryptography.hazmat.primitives.asymmetric import padding
 data=Path(apk).read_bytes()
 req=json.loads(Path(requestfile).read_text())
 assert req['unsignedAPK_SHA256']==hashlib.sha256(data).hexdigest(),'Unsigned APK byte mismatch!'
 signed_data,digest,off,eocd,n=prepare(data,cert)
 assert req['signedDataB64']==base64.b64encode(signed_data).decode(),'Request mismatch'
 assert req['certSHA256']==hashlib.sha256(cert).hexdigest(),'Cert mismatch'
 signature=base64.b64decode(Path(signfile).read_text().strip(),validate=True)
 pub=x509.load_der_x509_certificate(cert).public_key()
 pub.verify(signature,signed_data,padding.PKCS1v15(),hashes.SHA256())
 derpub=pub.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
 sign_record=lp(struct.pack('<I',ALGO)+lp(signature))
 signer=lp(signed_data)+lp(sign_record)+lp(derpub)
 val=lp(lp(signer))
 pair=struct.pack('<Q',4+len(val))+struct.pack('<I',V2_ID)+val
 length=len(pair)+24
 block=struct.pack('<Q',length)+pair+struct.pack('<Q',length)+MAGIC
 end=bytearray(data[eocd:]);struct.pack_into('<I',end,16,off+len(block))
 final=data[:off]+block+data[off:eocd]+bytes(end)
 Path(out).write_bytes(final)
 with zipfile.ZipFile(out) as z:
  assert z.testzip() is None
  assert len(z.namelist())==n
 # Verify signed digest without trusting the previously computed digest.
 unsigned_eocd=bytearray(final[eocd+len(block):]);struct.pack_into('<I',unsigned_eocd,16,off)
 check=digest_of_parts([final[:off],final[off+len(block):eocd+len(block)],unsigned_eocd])
 assert check==digest
 print(json.dumps({'ok':True,'output':str(out),'bytes':len(final),'sha256':hashlib.sha256(final).hexdigest(),
   'certSHA1':hashlib.sha1(cert).hexdigest(),'certSHA256':hashlib.sha256(cert).hexdigest(),
   'entries':n,'verifiedSignature':True,'verifiedContentDigest':True}))

def main():
 p=argparse.ArgumentParser();p.add_argument('mode',choices=['request','assemble'])
 p.add_argument('--apk',required=True);p.add_argument('--cert',required=True);p.add_argument('--out',required=True)
 p.add_argument('--signature');p.add_argument('--request');args=p.parse_args()
 cert=base64.b64decode(Path(args.cert).read_text().strip(),validate=True)
 if args.mode=='request':request(args.apk,cert,args.out)
 else:
  assert args.signature and args.request
  assemble(args.apk,cert,args.signature,args.request,args.out)
if __name__=='__main__':main()