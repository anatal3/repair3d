import type { Box, P, Seg } from "./bezier";
import type { Inputs } from "./fields";

export type EdgeKind =
  "neck" | "armhole" | "shoulder" | "side" | "hem" | "fold" | "seam" | "free";
export interface Edge {
  id: string;
  kind: EdgeKind;
  segs: Seg[];
}
export type MarkKind =
  | "guide"
  | "grain"
  | "notch"
  | "fold"
  | "button"
  | "buttonhole"
  | "slit"
  | "pleat"
  | "pocket";
export interface Mark {
  id: string;
  kind: MarkKind;
  segs: Seg[];
  label?: string;
  value?: number;
}
export interface PatternPiece {
  id: string;
  name: string;
  english: string;
  code: string;
  category: "body" | "sleeve" | "collar" | "detail";
  cut: number;
  onFold: boolean;
  mirrored: boolean;
  mirrorX: boolean;
  interfacing: number;
  edges: Edge[];
  marks: Mark[];
  net: Seg[];
  cutPath: Seg[];
  box: Box;
  label: P;
  note: string;
  color: string;
  seamTight: boolean;
}
export interface SeamPair {
  id: string;
  name: string;
  a: { piece: string; edge: string }[];
  b: { piece: string; edge: string }[];
  ease: number;
  multiplier?: number;
}
export interface Draft {
  input: Inputs;
  pieces: PatternPiece[];
  pairs: SeamPair[];
  levels: { chest: number; waist: number; hip: number };
  widths: {
    bw: number;
    sw: number;
    cw: number;
    abw: number;
    rawBw: number;
    rawSw: number;
    rawCw: number;
  };
  targets: {
    chest: number;
    waist: number;
    hip: number;
    neckline: number;
    sleeveCap: number;
    cuffOpening: number;
  };
  derived: {
    armhole: number;
    frontArmhole: number;
    backArmhole: number;
    capHeight: number;
    sleeveWidth: number;
    neckDepth: number;
    collarCbAdjustment: number;
    frontWaistLength: number;
  };
  notes: string[];
}
