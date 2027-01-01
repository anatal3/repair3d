// src/core/fields.ts
var MEASURE_GROUPS = [
  {
    title: "\u062F\u0648\u0631\u0647\u0627",
    fields: [
      { key: "bust", label: "\u062F\u0648\u0631 \u0633\u06CC\u0646\u0647", hint: "\u0628\u0631\u062C\u0633\u062A\u0647\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0633\u06CC\u0646\u0647", min: 60, max: 180 },
      { key: "waist", label: "\u062F\u0648\u0631 \u06A9\u0645\u0631", hint: "\u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u062A\u0646\u0647", min: 45, max: 180 },
      { key: "hip", label: "\u062F\u0648\u0631 \u0628\u0627\u0633\u0646", hint: "\u0628\u0631\u062C\u0633\u062A\u0647\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0628\u0627\u0633\u0646", min: 60, max: 200 },
      { key: "neck", label: "\u062F\u0648\u0631 \u06AF\u0631\u062F\u0646", hint: "\u067E\u0627\u06CC \u06AF\u0631\u062F\u0646", min: 28, max: 60 },
      { key: "ah", label: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647 \u0622\u0633\u062A\u06CC\u0646", hint: "\u0627\u0632 \u0633\u0631\u0634\u0627\u0646\u0647\u060C \u0632\u06CC\u0631 \u0628\u063A\u0644\u060C \u062A\u0627 \u0633\u0631\u0634\u0627\u0646\u0647", min: 28, max: 80 },
      { key: "arm", label: "\u062F\u0648\u0631 \u0628\u0627\u0632\u0648", hint: "\u067E\u0647\u0646\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0628\u0627\u0632\u0648", min: 18, max: 65 },
      { key: "wrist", label: "\u062F\u0648\u0631 \u0645\u0686", hint: "\u0631\u0648\u06CC \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0645\u0686", min: 11, max: 32 },
      { key: "hb", label: "\u062F\u0648\u0631 \u0628\u0627\u0644\u0627\u0633\u06CC\u0646\u0647", hint: "\u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644\u060C \u0628\u0627\u0644\u0627\u06CC \u0633\u06CC\u0646\u0647", min: 58, max: 170, optional: true }
    ]
  },
  {
    title: "\u067E\u0647\u0646\u0627\u0647\u0627",
    fields: [
      { key: "back", label: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A", hint: "\u062D\u0644\u0642\u0647 \u062A\u0627 \u062D\u0644\u0642\u0647\u060C \u0645\u06CC\u0627\u0646 \u06A9\u062A\u0641", min: 24, max: 60 },
      { key: "chest", label: "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648", hint: "\u062D\u0644\u0642\u0647 \u062A\u0627 \u062D\u0644\u0642\u0647 \u062F\u0631 \u062C\u0644\u0648", min: 22, max: 58 },
      { key: "bps", label: "\u0641\u0627\u0635\u0644\u0647 \u0633\u06CC\u0646\u0647", hint: "\u0646\u0648\u06A9 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", min: 12, max: 36 },
      { key: "sh", label: "\u0633\u0631\u0634\u0627\u0646\u0647", hint: "\u0627\u0632 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646 \u062A\u0627 \u0633\u0631 \u0628\u0627\u0632\u0648", min: 8, max: 20 }
    ]
  },
  {
    title: "\u0642\u062F\u0647\u0627",
    fields: [
      { key: "bl", label: "\u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647", hint: "\u067E\u0634\u062A \u06AF\u0631\u062F\u0646 \u062A\u0627 \u06A9\u0645\u0631", min: 30, max: 60 },
      { key: "sbp", label: "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", hint: "\u0627\u0632 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", min: 18, max: 48 },
      { key: "wh", label: "\u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646", hint: "\u0631\u0648\u06CC \u067E\u0647\u0644\u0648", min: 12, max: 36 },
      { key: "dress", label: "\u0642\u062F \u0644\u0628\u0627\u0633", hint: "\u0627\u0632 \u067E\u0634\u062A \u06AF\u0631\u062F\u0646", min: 40, max: 160 },
      { key: "shirt", label: "\u0642\u062F \u0634\u0648\u0645\u06CC\u0632", hint: "\u0627\u0632 \u067E\u0634\u062A \u06AF\u0631\u062F\u0646", min: 40, max: 160 },
      { key: "sl", label: "\u0642\u062F \u0622\u0633\u062A\u06CC\u0646", hint: "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0645\u0686", min: 20, max: 80 }
    ]
  }
];
var EASE_GROUPS = [
  {
    title: "\u0622\u0632\u0627\u062F\u06CC \u062F\u0648\u0631\u0647\u0627",
    fields: [
      { key: "eb", label: "\u0622\u0632\u0627\u062F\u06CC \u0633\u06CC\u0646\u0647", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 40 },
      { key: "ew", label: "\u0622\u0632\u0627\u062F\u06CC \u06A9\u0645\u0631", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u06A9\u0645\u0631 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 60 },
      { key: "eh", label: "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0633\u0646", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u0628\u0627\u0633\u0646 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 50 },
      { key: "ea", label: "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648", hint: "\u0628\u0647 \u062F\u0648\u0631 \u0628\u0627\u0632\u0648 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 25 },
      { key: "ec", label: "\u0622\u0632\u0627\u062F\u06CC \u0645\u0686", hint: "\u0628\u0647 \u062F\u0648\u0631 \u0645\u0686 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 25 }
    ]
  },
  {
    title: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
    fields: [
      { key: "ed", label: "\u06AF\u0648\u062F\u06CC \u0627\u0636\u0627\u0641\u0647\u0654 \u062D\u0644\u0642\u0647", hint: "\u0628\u0647 \xAB\u0633\u06CC\u0646\u0647 \xF7 \u06F5\xBB \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: -3, max: 14 },
      { key: "cap", label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646", hint: "\u0628\u0644\u0646\u062F\u062A\u0631 \u0628\u0648\u062F\u0646 \u06A9\u0627\u067E \u0627\u0632 \u062D\u0644\u0642\u0647", min: 0, max: 6 }
    ]
  },
  {
    title: "\u067E\u0646\u0633 \u0648 \u06CC\u0642\u0647",
    fields: [
      { key: "dw", label: "\u0627\u062E\u062A\u0644\u0627\u0641 \u067E\u0646\u0633 \u06A9\u0645\u0631", hint: "\u067E\u0646\u0633 \u067E\u0634\u062A \u0645\u0646\u0647\u0627\u06CC \u067E\u0646\u0633 \u062C\u0644\u0648", min: -4, max: 6 },
      { key: "sd", label: "\u067E\u0646\u0633 \u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u067E\u0634\u062A", hint: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u0631\u0648\u06CC \u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u067E\u0634\u062A", min: 0, max: 3 },
      { key: "bd", label: "\u0627\u0635\u0644\u0627\u062D \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647", hint: "\u06A9\u0645 \u06CC\u0627 \u0632\u06CC\u0627\u062F \u06A9\u0631\u062F\u0646 \u062F\u0647\u0627\u0646\u0647\u0654 \u062C\u062F\u0648\u0644", min: -4, max: 8 },
      { key: "nd", label: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u067E\u0634\u062A", hint: "\u0627\u0632 \u062E\u0637 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646", min: 0.5, max: 6 },
      { key: "fd", label: "\u06AF\u0648\u062F\u06CC \u0627\u0636\u0627\u0641\u0647\u0654 \u06CC\u0642\u0647\u0654 \u062C\u0644\u0648", hint: "\u0628\u0647 \xAB\u06AF\u0631\u062F\u0646 \xF7 \u06F5 \u2212 \u06F0\u066B\u06F5\xBB \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: -2, max: 12 }
    ]
  }
];
var M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);
var E_FIELDS = EASE_GROUPS.flatMap((g) => g.fields);
var DEFAULT_M = {
  neck: 41,
  back: 39,
  chest: 36,
  bps: 23,
  ah: 49,
  sbp: 32,
  bust: 105,
  waist: 85,
  hip: 123,
  sh: 14,
  arm: 37,
  wrist: 19,
  wh: 27,
  bl: 44,
  shirt: 73,
  sl: 60,
  dress: 70,
  hb: null
};
var DEFAULT_E = {
  eb: 10,
  ew: 6,
  eh: 8,
  ed: 2.5,
  ea: 5,
  dw: 1,
  ec: 5,
  cap: 2,
  nd: 2,
  fd: 0,
  sd: 1.5,
  bd: 0
};
var DEFAULT_S = {
  fitArm: false,
  cbSeam: false,
  cbMax: 2,
  seam: { on: false, main: 1.5, curve: 1, hem: 3 },
  cut: "shirt"
};
var PRESETS = [
  { id: "block", label: "\u0645\u0627\u062F\u0631", note: "\u067E\u0627\u06CC\u0647\u0654 \u0647\u0645\u0647\u0654 \u0645\u062F\u0644\u200C\u0647\u0627", e: { ...DEFAULT_E } },
  { id: "fitted", label: "\u062C\u0630\u0628", note: "\u0645\u062C\u0644\u0633\u06CC \u0648 \u067E\u06CC\u0631\u0627\u0647\u0646 \u062A\u0646\u200C\u062E\u0648\u0631", e: { eb: 6, ew: 4, eh: 6, ed: 2, ea: 4, ec: 4, cap: 2.5 } },
  { id: "shirt", label: "\u0634\u0648\u0645\u06CC\u0632", note: "\u0631\u0627\u062D\u062A \u0648 \u0631\u0648\u0632\u0645\u0631\u0647", e: { eb: 12, ew: 12, eh: 8, ed: 2.5, ea: 6, ec: 6, cap: 1.5 } },
  { id: "coat", label: "\u0645\u0627\u0646\u062A\u0648", note: "\u0631\u0648\u06CC \u0644\u0628\u0627\u0633 \u062F\u06CC\u06AF\u0631", e: { eb: 16, ew: 16, eh: 12, ed: 3, ea: 8, ec: 8, cap: 2.5 } }
];
var fieldProps = ({ label, hint, min, max, optional }) => ({ label, hint, min, max, optional });
export {
  DEFAULT_E,
  DEFAULT_M,
  DEFAULT_S,
  EASE_GROUPS,
  E_FIELDS,
  MEASURE_GROUPS,
  M_FIELDS,
  PRESETS,
  fieldProps
};
