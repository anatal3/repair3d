# مهمان شهر ما · The Honored Guest of Our City

Fully automated cinematic 3D animated educational film built with Three.js, React, Vite, and Tailwind CSS, based on Lesson 7 («مهمان شهر ما») of the Iranian Grade 4 Persian textbook.

## Playback & Controls
Run locally or serve `dist/`:
```bash
npm install
npm run build
```
`dist/index.html` is a self-contained single-file film player (all 3D GLB models, PBR WebP textures, HDRI skies, and Iranian Persian narrator MP3 audio clips are bundled locally).

Playback is **100% automatic** from start to finish (no OrbitControls or interactive 3D controls). Player controls include only: Play, Pause, Restart, Progress bar, Volume, Subtitles on/off, and Full screen (with Low/Medium/High quality selection on the title screen plus automatic adaptive resolution).

## Storyboard (15 Scenes · 8 min 48 sec)
1. **خبر آمدن مهمان (News of the Arrival)** — Early morning aerial over the Iranian city & student walking in the neighborhood.
2. **آماده شدن شهر (The City Prepares)** — Street cleaning, washing sidewalks, shopkeepers, hanging flags & children watching.
3. **پرچم‌ها و سرودهای شادی (Flags and Joyful Music)** — Fluttering Iranian flags, bunting, joyful instrumental music.
4. **شور و اشتیاق در مدرسه (The Student's Excitement)** — Uniformed classmates in classroom, wall clock, excited courtyard anticipation.
5. **شب پیش از دیدار (The Night Before)** — Student in bed under moonlight, advancing wall clock, falling asleep.
6. **صبح و گنجشکان (Morning and the Sparrows)** — Sunrise, billowing curtains, animated sparrows hopping & chirping on the branch, student stepping into the courtyard.
7. **حرکت به سوی مدرسه (Leaving for School)** — Protagonist and neighborhood children walking eagerly along decorated morning streets.
8. **صف‌های منظم مدرسه (Organized School Groups)** — Uniformed students in neat lines holding small Iranian flags guided by teachers.
9. **در راه محل استقبال (The Journey to the Ceremony)** — Marching through decorated streets into gathering families and elderly citizens.
10. **جمعیت بزرگ (The Great Crowd)** — Sweeping wide aerial of the vast ocean of people descending toward the students.
11. **لحظه‌ی ورود (The Moment of Arrival)** — Sudden crowd hush, sunflower visual simile, crowd turning in unison, distant anonymous stage silhouette.
12. **سخنان مهمان (The Speech)** — Strictly anonymous rear view over the podium, close-up of microphone & hand resting on podium, attentive audience reaction shots.
13. **معنای اندیشیدن (The Meaning of Thinking)** — Reading at a sunlit desk, turning pages, shifting daylight, growing tree, clearing path.
14. **خاطره‌ای ماندگار (Final Reflection)** — Peaceful golden sunset return walk through still-decorated streets.
15. **اندیشه‌ای برای به خاطر سپردن (A Thought to Remember)** — Opening book in golden sunlight and final Persian message: «فکر کردن، راه فهمیدن و یاد گرفتن است.»

## Synchronized Narration & Subtitles
All narration is spoken by a single Iranian Persian narrator (`fa-IR-FaridNeural`, ~108.5 WPM). Timestamps are measured directly from the generated MP3 audio files and exported in:
- `public/narration/narration.txt`
- `public/narration/narration_timing.json`
- `public/subtitles/subtitles.srt`
- `public/subtitles/subtitles.vtt`
