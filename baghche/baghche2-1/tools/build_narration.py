#!/usr/bin/env python3
"""Narration pipeline for «باغچه‌ی اطفال».

1. Reads the final script (below).
2. Synthesises every sentence with ONE narrator voice (Microsoft Edge neural fa-IR voice).
3. Decodes each clip to PCM, measures its real length, and lays the clips on one track.
4. Uses the synthesiser's word-boundary events (offsets inside the real audio) to place
   sentence / clause boundaries -> subtitle cues.
5. Writes narration.mp3, narration.txt, narration_timing.json, subtitles.srt, subtitles.vtt.

Usage: python3 tools/build_narration.py [rate]   e.g. "-22%"
"""
import asyncio, json, os, re, subprocess, sys, wave, struct
import edge_tts

VOICE = "fa-IR-FaridNeural"
RATE = sys.argv[1] if len(sys.argv) > 1 else "-22%"
FFMPEG = os.path.abspath("node_modules/ffmpeg-static/ffmpeg")
WORK = "work/tts_" + re.sub(r"[^0-9a-z]", "_", RATE.replace("+", "p").replace("-", "m"))
os.makedirs(WORK, exist_ok=True)
SR = 24000
SENT_PAUSE = 1.2      # silence between sentences
LEAD = 5.5             # picture-only time before narration starts in a scene
TAIL = 6.0             # picture-only time after narration ends
FIRST_LEAD = 13.0      # scene 1: opening title over the establishing shot
FINAL_SCENE = 72.0     # scene 16 has no narration (titles only)
MAX_CUE_CHARS = 84     # two comfortable lines

SCENES = [
 ("کودکی با ذهنی کنجکاو", "بعضی آدم‌ها از همان دوران کودکی، نگاهی متفاوت به جهان دارند. جبار باغچه‌بان کودکی کنجکاو و پرجنب‌وجوش بود. کتاب می‌خواند، شعرهای کودکانه می‌سرود و به نقاشی علاقه‌ی فراوان داشت. هر کاغذی که به دستش می‌رسید، برای او فرصتی تازه برای آفرینش بود."),
 ("شبِ اندیشه‌ها", "شب‌ها، وقتی همه می‌خوابیدند، جبار گاهی بیدار می‌ماند و درباره‌ی زندگی و راه‌های بهتر زیستن فکر می‌کرد. یک شب، اندیشه‌هایش را به شعر تبدیل کرد. چون نمی‌خواست با روشن کردن چراغ کسی را بیدار کند، تکه‌ای زغال برداشت و شعرش را روی دیوار نوشت."),
 ("درس در مکتب", "در آن روزگار، مدرسه‌ها مانند امروز نبودند. جبار مانند بسیاری از کودکان دیگر، در مکتب درس می‌خواند. مکتب اتاق بزرگی بود که کودکان در آن روی زمین می‌نشستند و نزد آموزگار درس می‌آموختند."),
 ("شاگردی نزد پدر", "پس از پایان دوره‌ی مکتب، جبار نزد پدرش شاگردی کرد. پدرش در ساختن طاق مسجد و گچ‌بری مهارت داشت. اما در زمستان‌های سرد و طوفانی، کار بنّایی متوقف می‌شد. آن زمان پدرش به قنّادی روی می‌آورد تا بتواند هزینه‌های زندگی خانواده را تأمین کند."),
 ("آرزویی بزرگ‌تر", "جبار کارهای مختلفی را آموخت، اما ذهن جست‌وجوگر و روحیه‌ی پرشور او به دنبال چیزی فراتر بود. او می‌خواست بیشتر بیاموزد، پیشرفت کند و بتواند به خود و دیگران کمک بیشتری برساند. سختی‌های زندگی نتوانسته بود آرزوهای او را خاموش کند."),
 ("آموزگار شدن", "در آن زمان، چند مدرسه‌ی جدید در منطقه‌ی قفقاز تأسیس شده بود. جبار در یکی از این مدرسه‌ها به آموزگاری برگزیده شد. او با شور و علاقه کار می‌کرد و کم‌کم دریافت که آموزگاری فرصتی ارزشمند برای خدمت به مردم و جامعه است."),
 ("بازگشت به ایران", "جبار تصمیم گرفت فعالیت‌های فرهنگی خود را در ایران ادامه دهد. ابتدا به مرند رفت و در مدرسه‌های آن شهر به آموزگاری پرداخت. پس از مدتی به تبریز رفت؛ شهری که قرار بود آغازگر یکی از مهم‌ترین کارهای زندگی او باشد."),
 ("کودکانِ بی‌مدرسه", "جبار در تبریز متوجه شد بسیاری از کودکان به مدرسه نمی‌روند. بعضی در کوچه و بازار سرگردان‌اند و بعضی دیگر در خانه می‌مانند. او احساس کرد استعدادهای ارزشمند این کودکان نباید خاموش بماند. باید جایی فراهم شود تا آن‌ها بتوانند یاد بگیرند، رشد کنند و توانایی‌های خود را نشان دهند."),
 ("اندیشه‌ی باغچه‌ی اطفال", "او به فکر تأسیس کودکستانی در تبریز افتاد و این اندیشه را عملی کرد. این کودکستان، نخستین کودکستانی بود که در ایران تأسیس شد. جبار نام آن را باغچه‌ی اطفال گذاشت؛ جایی که کودکان بتوانند مانند گل‌های یک باغچه رشد کنند و استعدادهایشان شکوفا شود."),
 ("کودکی با نیازی دیگر", "روزی مادری کودک خود را به باغچه‌ی اطفال آورد. آن کودک در شنیدن و سخن گفتن با دشواری روبه‌رو بود و مدرسه‌های دیگر نتوانسته بودند او را بپذیرند. جبار دریافت که این کودکان نیز استعداد و توانایی دارند؛ اما برای یادگیری به روش‌های آموزشی مناسب خود نیازمندند."),
 ("آغاز چالشی بزرگ", "جبار به این فکر افتاد که چگونه می‌توان به کودکانی که نمی‌شنوند و سخن نمی‌گویند، خواندن و نوشتن آموخت. او می‌دانست که این کار آسان نیست؛ اما تصمیم گرفته بود راهی تازه پیدا کند."),
 ("الفبایی ویژه", "او روزها و شب‌های بسیاری تلاش کرد تا الفبایی ویژه برای ناشنوایان فراهم کند. بارها فکر کرد، نوشت، بررسی کرد و روش‌های خود را اصلاح کرد. سرانجام توانست به نتیجه برسد و راه تازه‌ای برای آموزش این کودکان فراهم کند."),
 ("کودکان تازه", "پس از آن، جبار چند کودک ناشنوای دیگر را نیز در باغچه‌ی اطفال پذیرفت. او با صبر و بردباری به آموزش آن‌ها ادامه داد. هر کودک فرصتی تازه برای یادگیری داشت و هر پیشرفت کوچک، نشانه‌ای از توانایی‌های پنهان او بود."),
 ("امتحان پایان سال", "اولیای این کودکان باور نمی‌کردند که فرزندانشان بتوانند خواندن و نوشتن بیاموزند. اما در پایان سال تحصیلی، کودکان باغچه‌ی اطفال مانند دیگران در امتحان شرکت کردند و موفق شدند. مردم برای دیدن توانایی‌های آن‌ها در حیاط و بام مدرسه گرد آمده بودند."),
 ("معنای یک زندگی بزرگ", "جبار باغچه‌بان نشان داد که برای انجام کارهای بزرگ، همیشه امکانات فراوان لازم نیست. گاهی یک اندیشه‌ی کوچک، اگر با اراده، پشتکار، صبر و امید همراه شود، می‌تواند زندگی بسیاری از انسان‌ها را تغییر دهد. او با دانش و مهربانی، راه یادگیری را برای کودکانی هموار کرد که پیش از آن کمتر دیده شده بودند."),
 ("پایان", ""),
]

def split_sentences(text):
    parts = re.split(r"(?<=[.!؟])\s+", text.strip())
    return [p for p in parts if p]

def norm(s):
    return re.sub(r"[\s\u200c\u200d،؛.,:!؟«»\-]", "", s)

async def synth(text, path):
    for attempt in range(4):
        try:
            c = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
            words = []
            with open(path + ".mp3", "wb") as f:
                async for ch in c.stream():
                    if ch["type"] == "audio":
                        f.write(ch["data"])
                    elif ch["type"] == "WordBoundary":
                        words.append({"t": ch["offset"] / 1e7, "d": ch["duration"] / 1e7, "w": ch["text"]})
            json.dump(words, open(path + ".json", "w"), ensure_ascii=False)
            return
        except Exception as e:  # retry on transient network errors
            print("retry", attempt, e)
            await asyncio.sleep(1.5)
    raise RuntimeError("TTS failed for: " + text)

def decode(path):
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", path + ".mp3", "-ac", "1", "-ar", str(SR), "-f", "s16le", path + ".pcm"], check=True)
    return open(path + ".pcm", "rb").read()

def speech_bounds(pcm, thr=350):
    """first / last sample above threshold -> real speech start/end inside the clip"""
    n = len(pcm) // 2
    samples = struct.unpack("<%dh" % n, pcm)
    first = next((i for i in range(0, n, 24) if abs(samples[i]) > thr), 0)
    last = next((i for i in range(n - 1, 0, -24) if abs(samples[i]) > thr), n - 1)
    return first / SR, last / SR

def split_cues(text, words, clip_start, clip_end):
    """Split a long sentence at a clause mark using real word offsets."""
    if len(text) <= MAX_CUE_CHARS or not words:
        return [(text, clip_start, clip_end)]
    mid = len(text) / 2
    cands = [m.end() for m in re.finditer(r"[،؛]", text)]
    cut = min(cands, key=lambda i: abs(i - mid)) if cands else 0
    if not cands or not (0.28 < cut / len(text) < 0.72):
        cands = [m.start() for m in re.finditer(r" (و|که|تا|اما) ", text)]
        if not cands:
            return [(text, clip_start, clip_end)]
        cut = min(cands, key=lambda i: abs(i - mid))
    a, b = text[:cut].strip(), text[cut:].strip()
    target = len(norm(a)); acc = 0; idx = None
    for i, w in enumerate(words):
        acc += len(norm(w["w"]))
        if acc >= target:
            idx = i; break
    if idx is None or idx + 1 >= len(words):
        return [(text, clip_start, clip_end)]
    a_end = words[idx]["t"] + words[idx]["d"]
    b_start = words[idx + 1]["t"]
    out = []
    for (txt, s, e, ws) in ((a, clip_start, a_end, words[:idx + 1]), (b, b_start, clip_end, words[idx + 1:])):
        if len(txt) > MAX_CUE_CHARS:
            sub = split_cues(txt, [dict(w) for w in ws], s, e)
            out.extend(sub)
        else:
            out.append((txt, s, e))
    return out

async def main():
    jobs = []
    plan = []
    for si, (title, text) in enumerate(SCENES):
        sents = split_sentences(text) if text else []
        for k, s in enumerate(sents):
            sid = "S%02d-%02d" % (si + 1, k + 1)
            path = os.path.join(WORK, sid)
            plan.append((si, sid, s, path))
            if not os.path.exists(path + ".json"):
                jobs.append(synth(s, path))
    for i in range(0, len(jobs), 5):
        await asyncio.gather(*jobs[i:i + 5])

    track = bytearray()
    def now():
        return len(track) / 2 / SR
    def silence(sec):
        track.extend(b"\x00\x00" * int(round(sec * SR)))

    scenes = []
    total_words = 0; speech_time = 0.0
    for si, (title, text) in enumerate(SCENES):
        start = now()
        items = [p for p in plan if p[0] == si]
        sc = {"id": si + 1, "title": title, "start": round(start, 3), "sentences": []}
        if not items:
            silence(FINAL_SCENE)
        else:
            silence(FIRST_LEAD if si == 0 else LEAD)
            for k, (_, sid, s, path) in enumerate(items):
                pcm = decode(path)
                words = json.load(open(path + ".json"))
                a, b = speech_bounds(pcm)
                off = now()
                track.extend(pcm)
                cues = split_cues(s, words, a, b)
                sent = {"id": sid, "text": s, "start": round(off + a, 3), "end": round(off + b, 3), "cues": []}
                for ci, (txt, cs, ce) in enumerate(cues):
                    sent["cues"].append({"id": "%s%s" % (sid, "abcd"[ci] if len(cues) > 1 else ""), "text": txt,
                                         "start": round(off + cs, 3), "end": round(off + ce, 3)})
                sc["sentences"].append(sent)
                total_words += len(s.split()); speech_time += (b - a)
                if k < len(items) - 1:
                    silence(SENT_PAUSE)
            sc["narrationStart"] = sc["sentences"][0]["start"]
            sc["narrationEnd"] = sc["sentences"][-1]["end"]
            silence(TAIL)
        sc["end"] = round(now(), 3)
        scenes.append(sc)

    duration = now()
    os.makedirs("src/assets/audio", exist_ok=True)
    for d in ("public/narration", "public/subtitles", "src/film/data"):
        os.makedirs(d, exist_ok=True)
    with wave.open(os.path.join(WORK, "full.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(bytes(track))
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", os.path.join(WORK, "full.wav"), "-ac", "1", "-ar", str(SR),
                    "-c:a", "libmp3lame", "-b:a", "40k", "src/assets/audio/narration.mp3"], check=True)

    # subtitle display windows: start at real speech start, hold slightly after real end, never overlap
    cues = [c for sc in scenes for s in sc["sentences"] for c in s["cues"]]
    for i, c in enumerate(cues):
        nxt = cues[i + 1]["start"] if i + 1 < len(cues) else duration
        c["showFrom"] = round(max(0, c["start"] - 0.08), 3)
        c["showTo"] = round(min(c["end"] + 0.45, nxt - 0.12), 3)

    narr_span = sum(sc["narrationEnd"] - sc["narrationStart"] for sc in scenes if sc["sentences"])
    meta = {"title": "باغچه‌ی اطفال", "voice": VOICE, "rate": RATE, "duration": round(duration, 3),
            "words": total_words, "wpmSpeechOnly": round(total_words / speech_time * 60, 1),
            "wpmWithPauses": round(total_words / narr_span * 60, 1),
            "note": "All timestamps are measured from the final synthesized audio (PCM sample positions + synthesiser word-boundary offsets).",
            "scenes": scenes}
    js = json.dumps(meta, ensure_ascii=False, indent=1)
    open("public/narration/narration_timing.json", "w").write(js)
    open("src/film/data/narration_timing.json", "w").write(js)
    with open("public/narration/narration.txt", "w") as f:
        for sc in scenes:
            if not sc["sentences"]: continue
            f.write("صحنه‌ی %d — %s\n" % (sc["id"], sc["title"]))
            for s in sc["sentences"]:
                f.write("[%s] %s\n" % (s["id"], s["text"]))
            f.write("\n")

    def ts(t, sep):
        ms = int(round(t * 1000)); h = ms // 3600000; m = ms // 60000 % 60; s = ms // 1000 % 60
        return "%02d:%02d:%02d%s%03d" % (h, m, s, sep, ms % 1000)
    with open("public/subtitles/subtitles.srt", "w") as f:
        for i, c in enumerate(cues):
            f.write("%d\n%s --> %s\n%s\n\n" % (i + 1, ts(c["showFrom"], ","), ts(c["showTo"], ","), c["text"]))
    with open("public/subtitles/subtitles.vtt", "w") as f:
        f.write("WEBVTT\n\n")
        for c in cues:
            f.write("%s\n%s --> %s align:center\n%s\n\n" % (c["id"], ts(c["showFrom"], "."), ts(c["showTo"], "."), c["text"]))
    print("duration %.1fs (%.2f min) words %d  wpm speech-only %.1f  with pauses %.1f  cues %d  maxlen %d" % (
        duration, duration / 60, total_words, meta["wpmSpeechOnly"], meta["wpmWithPauses"], len(cues), max(len(c["text"]) for c in cues)))
    print("mp3 bytes", os.path.getsize("src/assets/audio/narration.mp3"))
    for sc in scenes:
        print(sc["id"], "%.1f-%.1f" % (sc["start"], sc["end"]), "dur %.1f" % (sc["end"] - sc["start"]))

asyncio.run(main())
