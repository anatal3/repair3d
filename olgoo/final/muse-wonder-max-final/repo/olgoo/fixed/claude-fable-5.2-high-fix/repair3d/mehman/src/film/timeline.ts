import { SCENES, type SceneDef } from './config';
import {
  TOTAL_DURATION,
  TIMED_SCENES,
  NARRATION_CLIPS,
  SUBTITLE_CUES,
  type NarrationClip,
  type SubtitleCue,
} from './narrationData';

// Central timeline driven by the exact measured durations of the generated
// Iranian Persian narrator MP3 clips (fa-IR-FaridNeural).

export type Subtitle = SubtitleCue;

export interface TimedScene {
  def: SceneDef;
  index: number;
  title: string;
  titleEn: string;
  start: number;
  end: number;
  dur: number;
}

export interface Located {
  index: number;
  scene: TimedScene;
  local: number;
  progress: number;
}

export class Timeline {
  readonly scenes: TimedScene[];
  readonly clips: NarrationClip[] = NARRATION_CLIPS;
  readonly subtitles: Subtitle[] = SUBTITLE_CUES;
  readonly total: number = TOTAL_DURATION;

  constructor() {
    this.scenes = TIMED_SCENES.map((meta, i) => ({
      def: SCENES[i],
      index: i,
      title: meta.title,
      titleEn: meta.titleEn,
      start: meta.start,
      end: meta.end,
      dur: meta.duration,
    }));
  }

  locate(t: number): Located {
    const time = Math.min(Math.max(t, 0), this.total - 0.001);
    let index = this.scenes.length - 1;
    for (let i = 0; i < this.scenes.length; i++) {
      if (time < this.scenes[i].end) {
        index = i;
        break;
      }
    }
    const scene = this.scenes[index];
    const local = time - scene.start;
    return { index, scene, local, progress: local / scene.dur };
  }

  subtitleAt(t: number): Subtitle | null {
    return this.subtitles.find((s) => t >= s.start && t < s.end) ?? null;
  }

  clipAt(t: number): NarrationClip | null {
    return this.clips.find((c) => t >= c.start && t < c.end) ?? null;
  }
}

export const smooth = (x: number) => {
  const c = Math.min(Math.max(x, 0), 1);
  return c * c * (3 - 2 * c);
};
