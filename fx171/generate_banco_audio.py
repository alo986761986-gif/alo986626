from pathlib import Path
import json, hashlib, subprocess, tempfile
import numpy as np
import soundfile as sf
from num2words import num2words
from kokoro_onnx import Kokoro
from importlib.metadata import version

out=Path("fx171-audio-pack")
out.mkdir(exist_ok=True)
model=Path("/tmp/kokoro-v1.0.onnx")
voices=Path("/tmp/voices-v1.0.bin")
engine=Kokoro(str(model),str(voices))
labels=json.loads(subprocess.check_output(["node","-e","const c=require('./chiodo-server/banco92-core.js');console.log(JSON.stringify(c.LABELS))"],text=True))
assert len(labels)==90
phrases={str(i):f"Numero {num2words(i,lang='it')}, {name}! " for i,name in enumerate(labels,1)}
phrases.update({
 "ambo":"Ambo! Che bello, complimenti!",
 "terno":"Terno! Bravissimi, che bella partita!",
 "quaterna":"Quaterna! Fantastico, complimenti!",
 "cinquina":"Cinquina! Che meraviglia, bravissimi!",
 "tombola":"Tombola! Congratulazioni, che splendida vittoria!",
 "preview":"Ciao! Che piacere averti qui. Benvenuti al Banco Royale! Numero quarantadue, il caffè! Ambo! Complimenti e buona partita!"
})
manifest={"engine":"Kokoro 82M v1.0","license":"Apache-2.0 model; MIT ONNX runtime wrapper","voices":{"male":"im_nicola","female":"if_sara"},"package":version("kokoro-onnx"),"sample_rate":24000,"clips":[]}
with tempfile.TemporaryDirectory() as temp:
 wav=Path(temp)/"clip.wav"
 for gender,voice in manifest["voices"].items():
  folder=out/gender
  folder.mkdir(exist_ok=True)
  for key,phrase in phrases.items():
   # Distinct Italian voice embeddings, natural pace. No pitch shifting or fake gender conversion.
   audio,sr=engine.create(phrase.strip(),voice=voice,speed=0.98 if key.isdigit() else 0.96,lang="it")
   audio=np.asarray(audio,dtype=np.float32).reshape(-1)
   assert sr==24000 and len(audio)>sr*0.25 and len(audio)<sr*20 and np.isfinite(audio).all(), (gender,key,sr,len(audio))
   peak=float(np.max(np.abs(audio)))
   assert peak>0.015,(gender,key,peak)
   # Remove long endpoint silence, retain 90 ms lead and 140 ms tail.
   idx=np.where(np.abs(audio)>peak*0.012)[0]
   audio=audio[max(0,int(idx[0])-int(sr*.09)):min(len(audio),int(idx[-1])+int(sr*.14))]
   sf.write(wav,audio,sr,subtype="PCM_16")
   path=folder/(key+".mp3")
   subprocess.run(["ffmpeg","-v","error","-y","-i",str(wav),"-af","loudnorm=I=-18:TP=-1.5:LRA=7","-ar","24000","-ac","1","-c:a","libmp3lame","-b:a","64k",str(path)],check=True)
   duration=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",str(path)],text=True))
   assert .25<duration<20,(gender,key,duration)
   manifest["clips"].append({"gender":gender,"voice":voice,"key":key,"phrase":phrase.strip(),"duration":round(duration,3),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()})
   print(gender,key,round(duration,2),flush=True)
  # Silence is used only for Android WebView audio unlock.
  subprocess.run(["ffmpeg","-v","error","-y","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t","0.15","-c:a","libmp3lame","-b:a","32k",str(folder/"silence.mp3")],check=True)
assert len(manifest["clips"])==192
assert len(list(out.glob("*/*.mp3")))==194
assert len({x["sha256"] for x in manifest["clips"]})==192
(out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
(out/"NOTICE.txt").write_text("Kokoro 82M v1.0 (Apache-2.0), https://huggingface.co/hexgrad/Kokoro-82M\nONNX export: https://github.com/thewh1teagle/kokoro-onnx (MIT wrapper)\nGenerated Italian speech: im_nicola and if_sara.\nSynthetic audio; expressive quality requires listening review.\n",encoding="utf-8")
print("FX171 COMPLETE: 192 voice clips and two unlock clips",flush=True)
