import subprocess as sp,re,shutil,sys
for i in sys.argv[1:]:
    f=f'narration/{i}.mp3'; r=f'narration/raw/{i}.mp3'; shutil.copy(f,r)
    g=-19-float(re.findall(r'I:\s+(-[\d.]+) LUFS',sp.run(['ffmpeg','-hide_banner','-i',r,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr)[-1])
    if abs(g)>=.6: sp.run(['ffmpeg','-v','error','-y','-i',r,'-af',f'volume={g:.2f}dB,alimiter=limit=0.95:level=disabled','-b:a','160k',f],check=True)
