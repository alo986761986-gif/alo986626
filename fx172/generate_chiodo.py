from pathlib import Path
import subprocess, json, hashlib
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
engine=Kokoro('/tmp/kokoro-v1.0.onnx','/tmp/voices-v1.0.bin')
phrases={'sola':'Sola!','chiodo':'Chiodo!','chiuso':'Chiuso!','passo':'Passo!', 'contesto-sola':'Contesto sola!', 'contesto-chiodo':'Contesto chiodo!','cambio-palo':'Cambio palo!', 'cambio-palo-denari':'Cambio palo! Denari.', 'cambio-palo-coppe':'Cambio palo! Coppe.', 'cambio-palo-spade':'Cambio palo! Spade.', 'cambio-palo-bastoni':'Cambio palo! Bastoni.','preview':'Ciao, benvenuti a Chiodo centoventuno! Sola! Chiodo! Chiuso! Passo! Cambio palo! Buona partita!'}
out=Path('fx172-audio'); manifest=[]
for gender,voice in [('male','im_nicola'),('female','if_sara')]:
 folder=out/gender;folder.mkdir(parents=True,exist_ok=True)
 for key,phrase in phrases.items():
  audio,sr=engine.create(phrase,voice=voice,speed=0.98,lang='it')
  assert sr==24000 and np.isfinite(audio).all() and np.max(np.abs(audio))>0.015
  sf.write('/tmp/chiodo.wav',audio,sr)
  p=folder/(key+'.mp3')
  subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/chiodo.wav','-af','loudnorm=I=-18:TP=-1.5:LRA=7','-ar','24000','-ac','1','-b:a','64k',str(p)],check=True)
  subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],check=True)
  manifest.append({'voice':voice,'key':key,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
assert len(manifest)==24
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
