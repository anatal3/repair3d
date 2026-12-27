// Browsers without CompressionStream write uncompressed streams. usage: node t8_nocompress.mjs <bundle>
import { load, make, measure, sha, parsePdf } from "./lib.mjs";
delete globalThis.CompressionStream;
const v1 = await load("v1"); const T = await load(process.argv[2] ?? "final");
let same = 0, n = 0;
for (const c of [{}, { S: { seam: { on: true } } }, { S: { fitArm: true, cbSeam: true } }]) for (const paper of ["A4", "A3"]) { n++; const a = await make(v1, { ...c, paper }), b = await make(T, { ...c, paper }); if (sha(a.bytes) === sha(b.bytes)) same++; }
console.log(`no CompressionStream: A4/A3 byte-identical to old-v1: ${same}/${n}`);
for (const [w, h] of [[148, 210], [210, 148], [300, 200], [594, 841]]) { const o = await make(T, { paper: { w, h } }); const ref = await make(v1, { noPdf: true }); const r = measure(T, o.bytes, { mod: v1, scene: ref.scene, layers: ref.layers, pieces: ref.pieces }, [w, h]);
  console.log(`no CompressionStream ${w}x${h}:`, JSON.stringify({ bytes: o.bytes.length, flate: /FlateDecode/.test(parsePdf(o.bytes).text), pages: r.pages, sizeErr: +r.sizeErr.toExponential(2), scaleErr: +r.scaleErr.toExponential(2), square: r.square, asmErr: +r.asmErr.toFixed(4), missing: r.missing, shapeErr: +r.shapeErr.toFixed(5) })); }
