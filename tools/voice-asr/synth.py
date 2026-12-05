"""Synthesise the benchmark questions (tools/voice-asr/questions.json, written by bench.mjs) with Piper voices.

Each question is read twice: once clean, once in a room (reverb) with background noise, by different voices and at
different speeds. The output is 16 kHz mono WAV in <work>/audio plus <work>/audio/index.json. Voices are Piper models
(<name>.onnx + <name>.onnx.json) found under <work>/voices; one of them is Indonesian (id_ID), which reads English
with an Indonesian accent.

    python3 -I tools/voice-asr/synth.py [work dir, default tools/voice-asr/work]
"""
import glob, json, os, subprocess, sys, wave

work = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')
from piper import PiperVoice, SynthesisConfig  # pip install piper-tts

qs = json.load(open(os.path.join(work, 'questions.json')))
models = sorted(glob.glob(os.path.join(work, 'voices', '**', '*.onnx'), recursive=True))
if not models:
    sys.exit('no Piper voices under ' + os.path.join(work, 'voices'))
voices = [(os.path.basename(m)[:-5], PiperVoice.load(m)) for m in models]
out = os.path.join(work, 'audio'); os.makedirs(out, exist_ok=True)
SPEEDS = [1.0, 0.88, 1.15]  # Piper length scale: under 1 is faster speech
index = []
for q in qs:
    for k, cond in enumerate(['clean', 'room']):
        vi = (q['id'] + 3 * k) % len(voices); name, v = voices[vi]
        speed = SPEEDS[(q['id'] + k) % len(SPEEDS)]
        raw = os.path.join(out, f"q{q['id']:03d}-{cond}-raw.wav"); dst = os.path.join(out, f"q{q['id']:03d}-{cond}.wav")
        with wave.open(raw, 'wb') as w:
            v.synthesize_wav(q['say'], w, syn_config=SynthesisConfig(length_scale=speed))
        if cond == 'clean':
            # half a second of silence either side, as a microphone would record it
            af = 'adelay=400|400,apad=pad_dur=0.6'
            cmd = ['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', af, '-ac', '1', '-ar', '16000', dst]
        else:
            # a small room (two early reflections and a tail) and pink noise about 12 dB below the voice
            af = '[0:a]adelay=400|400,apad=pad_dur=0.6,aecho=0.85:0.6:23|61|97:0.35|0.22|0.12,volume=0.9[s];' \
                 '[1:a]volume=0.05[n];[s][n]amix=inputs=2:duration=first:normalize=0[o]'
            cmd = ['ffmpeg', '-v', 'error', '-y', '-i', raw, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:sample_rate=22050:amplitude=0.5',
                   '-filter_complex', af, '-map', '[o]', '-ac', '1', '-ar', '16000', dst]
        subprocess.run(cmd, check=True); os.remove(raw)
        index.append({'id': q['id'], 'cond': cond, 'voice': name, 'speed': speed, 'file': os.path.basename(dst)})
    print(q['id'], end=' ', flush=True)
json.dump(index, open(os.path.join(out, 'index.json'), 'w'), indent=1)
print(f"\n{len(index)} clips, {len(voices)} voices")
