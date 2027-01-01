var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/clipper-lib/clipper.js
var require_clipper = __commonJS({
  "node_modules/clipper-lib/clipper.js"(exports2, module2) {
    (function() {
      "use strict";
      var ClipperLib2 = {};
      ClipperLib2.version = "6.4.2.2";
      ClipperLib2.use_lines = true;
      ClipperLib2.use_xyz = false;
      var isNode = false;
      if (typeof module2 !== "undefined" && module2.exports) {
        module2.exports = ClipperLib2;
        isNode = true;
      } else {
        if (typeof define === "function" && define.amd) {
          define(ClipperLib2);
        }
        if (typeof document !== "undefined") window.ClipperLib = ClipperLib2;
        else self["ClipperLib"] = ClipperLib2;
      }
      var navigator_appName;
      if (!isNode) {
        var nav = navigator.userAgent.toString().toLowerCase();
        navigator_appName = navigator.appName;
      } else {
        var nav = "chrome";
        navigator_appName = "Netscape";
      }
      var browser = {};
      if (nav.indexOf("chrome") != -1 && nav.indexOf("chromium") == -1) browser.chrome = 1;
      else browser.chrome = 0;
      if (nav.indexOf("chromium") != -1) browser.chromium = 1;
      else browser.chromium = 0;
      if (nav.indexOf("safari") != -1 && nav.indexOf("chrome") == -1 && nav.indexOf("chromium") == -1) browser.safari = 1;
      else browser.safari = 0;
      if (nav.indexOf("firefox") != -1) browser.firefox = 1;
      else browser.firefox = 0;
      if (nav.indexOf("firefox/17") != -1) browser.firefox17 = 1;
      else browser.firefox17 = 0;
      if (nav.indexOf("firefox/15") != -1) browser.firefox15 = 1;
      else browser.firefox15 = 0;
      if (nav.indexOf("firefox/3") != -1) browser.firefox3 = 1;
      else browser.firefox3 = 0;
      if (nav.indexOf("opera") != -1) browser.opera = 1;
      else browser.opera = 0;
      if (nav.indexOf("msie 10") != -1) browser.msie10 = 1;
      else browser.msie10 = 0;
      if (nav.indexOf("msie 9") != -1) browser.msie9 = 1;
      else browser.msie9 = 0;
      if (nav.indexOf("msie 8") != -1) browser.msie8 = 1;
      else browser.msie8 = 0;
      if (nav.indexOf("msie 7") != -1) browser.msie7 = 1;
      else browser.msie7 = 0;
      if (nav.indexOf("msie ") != -1) browser.msie = 1;
      else browser.msie = 0;
      ClipperLib2.biginteger_used = null;
      var dbits;
      var canary = 244837814094590;
      var j_lm = (canary & 16777215) == 15715070;
      function BigInteger(a, b, c) {
        ClipperLib2.biginteger_used = 1;
        if (a != null)
          if ("number" == typeof a && "undefined" == typeof b) this.fromInt(a);
          else if ("number" == typeof a) this.fromNumber(a, b, c);
          else if (b == null && "string" != typeof a) this.fromString(a, 256);
          else this.fromString(a, b);
      }
      function nbi() {
        return new BigInteger(null, void 0, void 0);
      }
      function am1(i, x, w, j, c, n2) {
        while (--n2 >= 0) {
          var v = x * this[i++] + w[j] + c;
          c = Math.floor(v / 67108864);
          w[j++] = v & 67108863;
        }
        return c;
      }
      function am2(i, x, w, j, c, n2) {
        var xl = x & 32767, xh = x >> 15;
        while (--n2 >= 0) {
          var l = this[i] & 32767;
          var h = this[i++] >> 15;
          var m = xh * l + h * xl;
          l = xl * l + ((m & 32767) << 15) + w[j] + (c & 1073741823);
          c = (l >>> 30) + (m >>> 15) + xh * h + (c >>> 30);
          w[j++] = l & 1073741823;
        }
        return c;
      }
      function am3(i, x, w, j, c, n2) {
        var xl = x & 16383, xh = x >> 14;
        while (--n2 >= 0) {
          var l = this[i] & 16383;
          var h = this[i++] >> 14;
          var m = xh * l + h * xl;
          l = xl * l + ((m & 16383) << 14) + w[j] + c;
          c = (l >> 28) + (m >> 14) + xh * h;
          w[j++] = l & 268435455;
        }
        return c;
      }
      if (j_lm && navigator_appName == "Microsoft Internet Explorer") {
        BigInteger.prototype.am = am2;
        dbits = 30;
      } else if (j_lm && navigator_appName != "Netscape") {
        BigInteger.prototype.am = am1;
        dbits = 26;
      } else {
        BigInteger.prototype.am = am3;
        dbits = 28;
      }
      BigInteger.prototype.DB = dbits;
      BigInteger.prototype.DM = (1 << dbits) - 1;
      BigInteger.prototype.DV = 1 << dbits;
      var BI_FP = 52;
      BigInteger.prototype.FV = Math.pow(2, BI_FP);
      BigInteger.prototype.F1 = BI_FP - dbits;
      BigInteger.prototype.F2 = 2 * dbits - BI_FP;
      var BI_RM = "0123456789abcdefghijklmnopqrstuvwxyz";
      var BI_RC = new Array();
      var rr, vv;
      rr = "0".charCodeAt(0);
      for (vv = 0; vv <= 9; ++vv) BI_RC[rr++] = vv;
      rr = "a".charCodeAt(0);
      for (vv = 10; vv < 36; ++vv) BI_RC[rr++] = vv;
      rr = "A".charCodeAt(0);
      for (vv = 10; vv < 36; ++vv) BI_RC[rr++] = vv;
      function int2char(n2) {
        return BI_RM.charAt(n2);
      }
      function intAt(s, i) {
        var c = BI_RC[s.charCodeAt(i)];
        return c == null ? -1 : c;
      }
      function bnpCopyTo(r) {
        for (var i = this.t - 1; i >= 0; --i) r[i] = this[i];
        r.t = this.t;
        r.s = this.s;
      }
      function bnpFromInt(x) {
        this.t = 1;
        this.s = x < 0 ? -1 : 0;
        if (x > 0) this[0] = x;
        else if (x < -1) this[0] = x + this.DV;
        else this.t = 0;
      }
      function nbv(i) {
        var r = nbi();
        r.fromInt(i);
        return r;
      }
      function bnpFromString(s, b) {
        var k;
        if (b == 16) k = 4;
        else if (b == 8) k = 3;
        else if (b == 256) k = 8;
        else if (b == 2) k = 1;
        else if (b == 32) k = 5;
        else if (b == 4) k = 2;
        else {
          this.fromRadix(s, b);
          return;
        }
        this.t = 0;
        this.s = 0;
        var i = s.length, mi = false, sh = 0;
        while (--i >= 0) {
          var x = k == 8 ? s[i] & 255 : intAt(s, i);
          if (x < 0) {
            if (s.charAt(i) == "-") mi = true;
            continue;
          }
          mi = false;
          if (sh == 0)
            this[this.t++] = x;
          else if (sh + k > this.DB) {
            this[this.t - 1] |= (x & (1 << this.DB - sh) - 1) << sh;
            this[this.t++] = x >> this.DB - sh;
          } else
            this[this.t - 1] |= x << sh;
          sh += k;
          if (sh >= this.DB) sh -= this.DB;
        }
        if (k == 8 && (s[0] & 128) != 0) {
          this.s = -1;
          if (sh > 0) this[this.t - 1] |= (1 << this.DB - sh) - 1 << sh;
        }
        this.clamp();
        if (mi) BigInteger.ZERO.subTo(this, this);
      }
      function bnpClamp() {
        var c = this.s & this.DM;
        while (this.t > 0 && this[this.t - 1] == c) --this.t;
      }
      function bnToString(b) {
        if (this.s < 0) return "-" + this.negate().toString(b);
        var k;
        if (b == 16) k = 4;
        else if (b == 8) k = 3;
        else if (b == 2) k = 1;
        else if (b == 32) k = 5;
        else if (b == 4) k = 2;
        else return this.toRadix(b);
        var km = (1 << k) - 1, d, m = false, r = "", i = this.t;
        var p = this.DB - i * this.DB % k;
        if (i-- > 0) {
          if (p < this.DB && (d = this[i] >> p) > 0) {
            m = true;
            r = int2char(d);
          }
          while (i >= 0) {
            if (p < k) {
              d = (this[i] & (1 << p) - 1) << k - p;
              d |= this[--i] >> (p += this.DB - k);
            } else {
              d = this[i] >> (p -= k) & km;
              if (p <= 0) {
                p += this.DB;
                --i;
              }
            }
            if (d > 0) m = true;
            if (m) r += int2char(d);
          }
        }
        return m ? r : "0";
      }
      function bnNegate() {
        var r = nbi();
        BigInteger.ZERO.subTo(this, r);
        return r;
      }
      function bnAbs() {
        return this.s < 0 ? this.negate() : this;
      }
      function bnCompareTo(a) {
        var r = this.s - a.s;
        if (r != 0) return r;
        var i = this.t;
        r = i - a.t;
        if (r != 0) return this.s < 0 ? -r : r;
        while (--i >= 0)
          if ((r = this[i] - a[i]) != 0) return r;
        return 0;
      }
      function nbits(x) {
        var r = 1, t;
        if ((t = x >>> 16) != 0) {
          x = t;
          r += 16;
        }
        if ((t = x >> 8) != 0) {
          x = t;
          r += 8;
        }
        if ((t = x >> 4) != 0) {
          x = t;
          r += 4;
        }
        if ((t = x >> 2) != 0) {
          x = t;
          r += 2;
        }
        if ((t = x >> 1) != 0) {
          x = t;
          r += 1;
        }
        return r;
      }
      function bnBitLength() {
        if (this.t <= 0) return 0;
        return this.DB * (this.t - 1) + nbits(this[this.t - 1] ^ this.s & this.DM);
      }
      function bnpDLShiftTo(n2, r) {
        var i;
        for (i = this.t - 1; i >= 0; --i) r[i + n2] = this[i];
        for (i = n2 - 1; i >= 0; --i) r[i] = 0;
        r.t = this.t + n2;
        r.s = this.s;
      }
      function bnpDRShiftTo(n2, r) {
        for (var i = n2; i < this.t; ++i) r[i - n2] = this[i];
        r.t = Math.max(this.t - n2, 0);
        r.s = this.s;
      }
      function bnpLShiftTo(n2, r) {
        var bs = n2 % this.DB;
        var cbs = this.DB - bs;
        var bm = (1 << cbs) - 1;
        var ds = Math.floor(n2 / this.DB), c = this.s << bs & this.DM, i;
        for (i = this.t - 1; i >= 0; --i) {
          r[i + ds + 1] = this[i] >> cbs | c;
          c = (this[i] & bm) << bs;
        }
        for (i = ds - 1; i >= 0; --i) r[i] = 0;
        r[ds] = c;
        r.t = this.t + ds + 1;
        r.s = this.s;
        r.clamp();
      }
      function bnpRShiftTo(n2, r) {
        r.s = this.s;
        var ds = Math.floor(n2 / this.DB);
        if (ds >= this.t) {
          r.t = 0;
          return;
        }
        var bs = n2 % this.DB;
        var cbs = this.DB - bs;
        var bm = (1 << bs) - 1;
        r[0] = this[ds] >> bs;
        for (var i = ds + 1; i < this.t; ++i) {
          r[i - ds - 1] |= (this[i] & bm) << cbs;
          r[i - ds] = this[i] >> bs;
        }
        if (bs > 0) r[this.t - ds - 1] |= (this.s & bm) << cbs;
        r.t = this.t - ds;
        r.clamp();
      }
      function bnpSubTo(a, r) {
        var i = 0, c = 0, m = Math.min(a.t, this.t);
        while (i < m) {
          c += this[i] - a[i];
          r[i++] = c & this.DM;
          c >>= this.DB;
        }
        if (a.t < this.t) {
          c -= a.s;
          while (i < this.t) {
            c += this[i];
            r[i++] = c & this.DM;
            c >>= this.DB;
          }
          c += this.s;
        } else {
          c += this.s;
          while (i < a.t) {
            c -= a[i];
            r[i++] = c & this.DM;
            c >>= this.DB;
          }
          c -= a.s;
        }
        r.s = c < 0 ? -1 : 0;
        if (c < -1) r[i++] = this.DV + c;
        else if (c > 0) r[i++] = c;
        r.t = i;
        r.clamp();
      }
      function bnpMultiplyTo(a, r) {
        var x = this.abs(), y = a.abs();
        var i = x.t;
        r.t = i + y.t;
        while (--i >= 0) r[i] = 0;
        for (i = 0; i < y.t; ++i) r[i + x.t] = x.am(0, y[i], r, i, 0, x.t);
        r.s = 0;
        r.clamp();
        if (this.s != a.s) BigInteger.ZERO.subTo(r, r);
      }
      function bnpSquareTo(r) {
        var x = this.abs();
        var i = r.t = 2 * x.t;
        while (--i >= 0) r[i] = 0;
        for (i = 0; i < x.t - 1; ++i) {
          var c = x.am(i, x[i], r, 2 * i, 0, 1);
          if ((r[i + x.t] += x.am(i + 1, 2 * x[i], r, 2 * i + 1, c, x.t - i - 1)) >= x.DV) {
            r[i + x.t] -= x.DV;
            r[i + x.t + 1] = 1;
          }
        }
        if (r.t > 0) r[r.t - 1] += x.am(i, x[i], r, 2 * i, 0, 1);
        r.s = 0;
        r.clamp();
      }
      function bnpDivRemTo(m, q, r) {
        var pm = m.abs();
        if (pm.t <= 0) return;
        var pt2 = this.abs();
        if (pt2.t < pm.t) {
          if (q != null) q.fromInt(0);
          if (r != null) this.copyTo(r);
          return;
        }
        if (r == null) r = nbi();
        var y = nbi(), ts = this.s, ms = m.s;
        var nsh = this.DB - nbits(pm[pm.t - 1]);
        if (nsh > 0) {
          pm.lShiftTo(nsh, y);
          pt2.lShiftTo(nsh, r);
        } else {
          pm.copyTo(y);
          pt2.copyTo(r);
        }
        var ys = y.t;
        var y0 = y[ys - 1];
        if (y0 == 0) return;
        var yt = y0 * (1 << this.F1) + (ys > 1 ? y[ys - 2] >> this.F2 : 0);
        var d12 = this.FV / yt, d2 = (1 << this.F1) / yt, e = 1 << this.F2;
        var i = r.t, j = i - ys, t = q == null ? nbi() : q;
        y.dlShiftTo(j, t);
        if (r.compareTo(t) >= 0) {
          r[r.t++] = 1;
          r.subTo(t, r);
        }
        BigInteger.ONE.dlShiftTo(ys, t);
        t.subTo(y, y);
        while (y.t < ys) y[y.t++] = 0;
        while (--j >= 0) {
          var qd = r[--i] == y0 ? this.DM : Math.floor(r[i] * d12 + (r[i - 1] + e) * d2);
          if ((r[i] += y.am(0, qd, r, j, 0, ys)) < qd) {
            y.dlShiftTo(j, t);
            r.subTo(t, r);
            while (r[i] < --qd) r.subTo(t, r);
          }
        }
        if (q != null) {
          r.drShiftTo(ys, q);
          if (ts != ms) BigInteger.ZERO.subTo(q, q);
        }
        r.t = ys;
        r.clamp();
        if (nsh > 0) r.rShiftTo(nsh, r);
        if (ts < 0) BigInteger.ZERO.subTo(r, r);
      }
      function bnMod(a) {
        var r = nbi();
        this.abs().divRemTo(a, null, r);
        if (this.s < 0 && r.compareTo(BigInteger.ZERO) > 0) a.subTo(r, r);
        return r;
      }
      function Classic(m) {
        this.m = m;
      }
      function cConvert(x) {
        if (x.s < 0 || x.compareTo(this.m) >= 0) return x.mod(this.m);
        else return x;
      }
      function cRevert(x) {
        return x;
      }
      function cReduce(x) {
        x.divRemTo(this.m, null, x);
      }
      function cMulTo(x, y, r) {
        x.multiplyTo(y, r);
        this.reduce(r);
      }
      function cSqrTo(x, r) {
        x.squareTo(r);
        this.reduce(r);
      }
      Classic.prototype.convert = cConvert;
      Classic.prototype.revert = cRevert;
      Classic.prototype.reduce = cReduce;
      Classic.prototype.mulTo = cMulTo;
      Classic.prototype.sqrTo = cSqrTo;
      function bnpInvDigit() {
        if (this.t < 1) return 0;
        var x = this[0];
        if ((x & 1) == 0) return 0;
        var y = x & 3;
        y = y * (2 - (x & 15) * y) & 15;
        y = y * (2 - (x & 255) * y) & 255;
        y = y * (2 - ((x & 65535) * y & 65535)) & 65535;
        y = y * (2 - x * y % this.DV) % this.DV;
        return y > 0 ? this.DV - y : -y;
      }
      function Montgomery(m) {
        this.m = m;
        this.mp = m.invDigit();
        this.mpl = this.mp & 32767;
        this.mph = this.mp >> 15;
        this.um = (1 << m.DB - 15) - 1;
        this.mt2 = 2 * m.t;
      }
      function montConvert(x) {
        var r = nbi();
        x.abs().dlShiftTo(this.m.t, r);
        r.divRemTo(this.m, null, r);
        if (x.s < 0 && r.compareTo(BigInteger.ZERO) > 0) this.m.subTo(r, r);
        return r;
      }
      function montRevert(x) {
        var r = nbi();
        x.copyTo(r);
        this.reduce(r);
        return r;
      }
      function montReduce(x) {
        while (x.t <= this.mt2)
          x[x.t++] = 0;
        for (var i = 0; i < this.m.t; ++i) {
          var j = x[i] & 32767;
          var u0 = j * this.mpl + ((j * this.mph + (x[i] >> 15) * this.mpl & this.um) << 15) & x.DM;
          j = i + this.m.t;
          x[j] += this.m.am(0, u0, x, i, 0, this.m.t);
          while (x[j] >= x.DV) {
            x[j] -= x.DV;
            x[++j]++;
          }
        }
        x.clamp();
        x.drShiftTo(this.m.t, x);
        if (x.compareTo(this.m) >= 0) x.subTo(this.m, x);
      }
      function montSqrTo(x, r) {
        x.squareTo(r);
        this.reduce(r);
      }
      function montMulTo(x, y, r) {
        x.multiplyTo(y, r);
        this.reduce(r);
      }
      Montgomery.prototype.convert = montConvert;
      Montgomery.prototype.revert = montRevert;
      Montgomery.prototype.reduce = montReduce;
      Montgomery.prototype.mulTo = montMulTo;
      Montgomery.prototype.sqrTo = montSqrTo;
      function bnpIsEven() {
        return (this.t > 0 ? this[0] & 1 : this.s) == 0;
      }
      function bnpExp(e, z) {
        if (e > 4294967295 || e < 1) return BigInteger.ONE;
        var r = nbi(), r2 = nbi(), g = z.convert(this), i = nbits(e) - 1;
        g.copyTo(r);
        while (--i >= 0) {
          z.sqrTo(r, r2);
          if ((e & 1 << i) > 0) z.mulTo(r2, g, r);
          else {
            var t = r;
            r = r2;
            r2 = t;
          }
        }
        return z.revert(r);
      }
      function bnModPowInt(e, m) {
        var z;
        if (e < 256 || m.isEven()) z = new Classic(m);
        else z = new Montgomery(m);
        return this.exp(e, z);
      }
      BigInteger.prototype.copyTo = bnpCopyTo;
      BigInteger.prototype.fromInt = bnpFromInt;
      BigInteger.prototype.fromString = bnpFromString;
      BigInteger.prototype.clamp = bnpClamp;
      BigInteger.prototype.dlShiftTo = bnpDLShiftTo;
      BigInteger.prototype.drShiftTo = bnpDRShiftTo;
      BigInteger.prototype.lShiftTo = bnpLShiftTo;
      BigInteger.prototype.rShiftTo = bnpRShiftTo;
      BigInteger.prototype.subTo = bnpSubTo;
      BigInteger.prototype.multiplyTo = bnpMultiplyTo;
      BigInteger.prototype.squareTo = bnpSquareTo;
      BigInteger.prototype.divRemTo = bnpDivRemTo;
      BigInteger.prototype.invDigit = bnpInvDigit;
      BigInteger.prototype.isEven = bnpIsEven;
      BigInteger.prototype.exp = bnpExp;
      BigInteger.prototype.toString = bnToString;
      BigInteger.prototype.negate = bnNegate;
      BigInteger.prototype.abs = bnAbs;
      BigInteger.prototype.compareTo = bnCompareTo;
      BigInteger.prototype.bitLength = bnBitLength;
      BigInteger.prototype.mod = bnMod;
      BigInteger.prototype.modPowInt = bnModPowInt;
      BigInteger.ZERO = nbv(0);
      BigInteger.ONE = nbv(1);
      function bnClone() {
        var r = nbi();
        this.copyTo(r);
        return r;
      }
      function bnIntValue() {
        if (this.s < 0) {
          if (this.t == 1) return this[0] - this.DV;
          else if (this.t == 0) return -1;
        } else if (this.t == 1) return this[0];
        else if (this.t == 0) return 0;
        return (this[1] & (1 << 32 - this.DB) - 1) << this.DB | this[0];
      }
      function bnByteValue() {
        return this.t == 0 ? this.s : this[0] << 24 >> 24;
      }
      function bnShortValue() {
        return this.t == 0 ? this.s : this[0] << 16 >> 16;
      }
      function bnpChunkSize(r) {
        return Math.floor(Math.LN2 * this.DB / Math.log(r));
      }
      function bnSigNum() {
        if (this.s < 0) return -1;
        else if (this.t <= 0 || this.t == 1 && this[0] <= 0) return 0;
        else return 1;
      }
      function bnpToRadix(b) {
        if (b == null) b = 10;
        if (this.signum() == 0 || b < 2 || b > 36) return "0";
        var cs = this.chunkSize(b);
        var a = Math.pow(b, cs);
        var d = nbv(a), y = nbi(), z = nbi(), r = "";
        this.divRemTo(d, y, z);
        while (y.signum() > 0) {
          r = (a + z.intValue()).toString(b).substr(1) + r;
          y.divRemTo(d, y, z);
        }
        return z.intValue().toString(b) + r;
      }
      function bnpFromRadix(s, b) {
        this.fromInt(0);
        if (b == null) b = 10;
        var cs = this.chunkSize(b);
        var d = Math.pow(b, cs), mi = false, j = 0, w = 0;
        for (var i = 0; i < s.length; ++i) {
          var x = intAt(s, i);
          if (x < 0) {
            if (s.charAt(i) == "-" && this.signum() == 0) mi = true;
            continue;
          }
          w = b * w + x;
          if (++j >= cs) {
            this.dMultiply(d);
            this.dAddOffset(w, 0);
            j = 0;
            w = 0;
          }
        }
        if (j > 0) {
          this.dMultiply(Math.pow(b, j));
          this.dAddOffset(w, 0);
        }
        if (mi) BigInteger.ZERO.subTo(this, this);
      }
      function bnpFromNumber(a, b, c) {
        if ("number" == typeof b) {
          if (a < 2) this.fromInt(1);
          else {
            this.fromNumber(a, c);
            if (!this.testBit(a - 1))
              this.bitwiseTo(BigInteger.ONE.shiftLeft(a - 1), op_or, this);
            if (this.isEven()) this.dAddOffset(1, 0);
            while (!this.isProbablePrime(b)) {
              this.dAddOffset(2, 0);
              if (this.bitLength() > a) this.subTo(BigInteger.ONE.shiftLeft(a - 1), this);
            }
          }
        } else {
          var x = new Array(), t = a & 7;
          x.length = (a >> 3) + 1;
          b.nextBytes(x);
          if (t > 0) x[0] &= (1 << t) - 1;
          else x[0] = 0;
          this.fromString(x, 256);
        }
      }
      function bnToByteArray() {
        var i = this.t, r = new Array();
        r[0] = this.s;
        var p = this.DB - i * this.DB % 8, d, k = 0;
        if (i-- > 0) {
          if (p < this.DB && (d = this[i] >> p) != (this.s & this.DM) >> p)
            r[k++] = d | this.s << this.DB - p;
          while (i >= 0) {
            if (p < 8) {
              d = (this[i] & (1 << p) - 1) << 8 - p;
              d |= this[--i] >> (p += this.DB - 8);
            } else {
              d = this[i] >> (p -= 8) & 255;
              if (p <= 0) {
                p += this.DB;
                --i;
              }
            }
            if ((d & 128) != 0) d |= -256;
            if (k == 0 && (this.s & 128) != (d & 128)) ++k;
            if (k > 0 || d != this.s) r[k++] = d;
          }
        }
        return r;
      }
      function bnEquals(a) {
        return this.compareTo(a) == 0;
      }
      function bnMin(a) {
        return this.compareTo(a) < 0 ? this : a;
      }
      function bnMax(a) {
        return this.compareTo(a) > 0 ? this : a;
      }
      function bnpBitwiseTo(a, op, r) {
        var i, f, m = Math.min(a.t, this.t);
        for (i = 0; i < m; ++i) r[i] = op(this[i], a[i]);
        if (a.t < this.t) {
          f = a.s & this.DM;
          for (i = m; i < this.t; ++i) r[i] = op(this[i], f);
          r.t = this.t;
        } else {
          f = this.s & this.DM;
          for (i = m; i < a.t; ++i) r[i] = op(f, a[i]);
          r.t = a.t;
        }
        r.s = op(this.s, a.s);
        r.clamp();
      }
      function op_and(x, y) {
        return x & y;
      }
      function bnAnd(a) {
        var r = nbi();
        this.bitwiseTo(a, op_and, r);
        return r;
      }
      function op_or(x, y) {
        return x | y;
      }
      function bnOr(a) {
        var r = nbi();
        this.bitwiseTo(a, op_or, r);
        return r;
      }
      function op_xor(x, y) {
        return x ^ y;
      }
      function bnXor(a) {
        var r = nbi();
        this.bitwiseTo(a, op_xor, r);
        return r;
      }
      function op_andnot(x, y) {
        return x & ~y;
      }
      function bnAndNot(a) {
        var r = nbi();
        this.bitwiseTo(a, op_andnot, r);
        return r;
      }
      function bnNot() {
        var r = nbi();
        for (var i = 0; i < this.t; ++i) r[i] = this.DM & ~this[i];
        r.t = this.t;
        r.s = ~this.s;
        return r;
      }
      function bnShiftLeft(n2) {
        var r = nbi();
        if (n2 < 0) this.rShiftTo(-n2, r);
        else this.lShiftTo(n2, r);
        return r;
      }
      function bnShiftRight(n2) {
        var r = nbi();
        if (n2 < 0) this.lShiftTo(-n2, r);
        else this.rShiftTo(n2, r);
        return r;
      }
      function lbit(x) {
        if (x == 0) return -1;
        var r = 0;
        if ((x & 65535) == 0) {
          x >>= 16;
          r += 16;
        }
        if ((x & 255) == 0) {
          x >>= 8;
          r += 8;
        }
        if ((x & 15) == 0) {
          x >>= 4;
          r += 4;
        }
        if ((x & 3) == 0) {
          x >>= 2;
          r += 2;
        }
        if ((x & 1) == 0) ++r;
        return r;
      }
      function bnGetLowestSetBit() {
        for (var i = 0; i < this.t; ++i)
          if (this[i] != 0) return i * this.DB + lbit(this[i]);
        if (this.s < 0) return this.t * this.DB;
        return -1;
      }
      function cbit(x) {
        var r = 0;
        while (x != 0) {
          x &= x - 1;
          ++r;
        }
        return r;
      }
      function bnBitCount() {
        var r = 0, x = this.s & this.DM;
        for (var i = 0; i < this.t; ++i) r += cbit(this[i] ^ x);
        return r;
      }
      function bnTestBit(n2) {
        var j = Math.floor(n2 / this.DB);
        if (j >= this.t) return this.s != 0;
        return (this[j] & 1 << n2 % this.DB) != 0;
      }
      function bnpChangeBit(n2, op) {
        var r = BigInteger.ONE.shiftLeft(n2);
        this.bitwiseTo(r, op, r);
        return r;
      }
      function bnSetBit(n2) {
        return this.changeBit(n2, op_or);
      }
      function bnClearBit(n2) {
        return this.changeBit(n2, op_andnot);
      }
      function bnFlipBit(n2) {
        return this.changeBit(n2, op_xor);
      }
      function bnpAddTo(a, r) {
        var i = 0, c = 0, m = Math.min(a.t, this.t);
        while (i < m) {
          c += this[i] + a[i];
          r[i++] = c & this.DM;
          c >>= this.DB;
        }
        if (a.t < this.t) {
          c += a.s;
          while (i < this.t) {
            c += this[i];
            r[i++] = c & this.DM;
            c >>= this.DB;
          }
          c += this.s;
        } else {
          c += this.s;
          while (i < a.t) {
            c += a[i];
            r[i++] = c & this.DM;
            c >>= this.DB;
          }
          c += a.s;
        }
        r.s = c < 0 ? -1 : 0;
        if (c > 0) r[i++] = c;
        else if (c < -1) r[i++] = this.DV + c;
        r.t = i;
        r.clamp();
      }
      function bnAdd(a) {
        var r = nbi();
        this.addTo(a, r);
        return r;
      }
      function bnSubtract(a) {
        var r = nbi();
        this.subTo(a, r);
        return r;
      }
      function bnMultiply(a) {
        var r = nbi();
        this.multiplyTo(a, r);
        return r;
      }
      function bnSquare() {
        var r = nbi();
        this.squareTo(r);
        return r;
      }
      function bnDivide(a) {
        var r = nbi();
        this.divRemTo(a, r, null);
        return r;
      }
      function bnRemainder(a) {
        var r = nbi();
        this.divRemTo(a, null, r);
        return r;
      }
      function bnDivideAndRemainder(a) {
        var q = nbi(), r = nbi();
        this.divRemTo(a, q, r);
        return new Array(q, r);
      }
      function bnpDMultiply(n2) {
        this[this.t] = this.am(0, n2 - 1, this, 0, 0, this.t);
        ++this.t;
        this.clamp();
      }
      function bnpDAddOffset(n2, w) {
        if (n2 == 0) return;
        while (this.t <= w) this[this.t++] = 0;
        this[w] += n2;
        while (this[w] >= this.DV) {
          this[w] -= this.DV;
          if (++w >= this.t) this[this.t++] = 0;
          ++this[w];
        }
      }
      function NullExp() {
      }
      function nNop(x) {
        return x;
      }
      function nMulTo(x, y, r) {
        x.multiplyTo(y, r);
      }
      function nSqrTo(x, r) {
        x.squareTo(r);
      }
      NullExp.prototype.convert = nNop;
      NullExp.prototype.revert = nNop;
      NullExp.prototype.mulTo = nMulTo;
      NullExp.prototype.sqrTo = nSqrTo;
      function bnPow(e) {
        return this.exp(e, new NullExp());
      }
      function bnpMultiplyLowerTo(a, n2, r) {
        var i = Math.min(this.t + a.t, n2);
        r.s = 0;
        r.t = i;
        while (i > 0) r[--i] = 0;
        var j;
        for (j = r.t - this.t; i < j; ++i) r[i + this.t] = this.am(0, a[i], r, i, 0, this.t);
        for (j = Math.min(a.t, n2); i < j; ++i) this.am(0, a[i], r, i, 0, n2 - i);
        r.clamp();
      }
      function bnpMultiplyUpperTo(a, n2, r) {
        --n2;
        var i = r.t = this.t + a.t - n2;
        r.s = 0;
        while (--i >= 0) r[i] = 0;
        for (i = Math.max(n2 - this.t, 0); i < a.t; ++i)
          r[this.t + i - n2] = this.am(n2 - i, a[i], r, 0, 0, this.t + i - n2);
        r.clamp();
        r.drShiftTo(1, r);
      }
      function Barrett(m) {
        this.r2 = nbi();
        this.q3 = nbi();
        BigInteger.ONE.dlShiftTo(2 * m.t, this.r2);
        this.mu = this.r2.divide(m);
        this.m = m;
      }
      function barrettConvert(x) {
        if (x.s < 0 || x.t > 2 * this.m.t) return x.mod(this.m);
        else if (x.compareTo(this.m) < 0) return x;
        else {
          var r = nbi();
          x.copyTo(r);
          this.reduce(r);
          return r;
        }
      }
      function barrettRevert(x) {
        return x;
      }
      function barrettReduce(x) {
        x.drShiftTo(this.m.t - 1, this.r2);
        if (x.t > this.m.t + 1) {
          x.t = this.m.t + 1;
          x.clamp();
        }
        this.mu.multiplyUpperTo(this.r2, this.m.t + 1, this.q3);
        this.m.multiplyLowerTo(this.q3, this.m.t + 1, this.r2);
        while (x.compareTo(this.r2) < 0) x.dAddOffset(1, this.m.t + 1);
        x.subTo(this.r2, x);
        while (x.compareTo(this.m) >= 0) x.subTo(this.m, x);
      }
      function barrettSqrTo(x, r) {
        x.squareTo(r);
        this.reduce(r);
      }
      function barrettMulTo(x, y, r) {
        x.multiplyTo(y, r);
        this.reduce(r);
      }
      Barrett.prototype.convert = barrettConvert;
      Barrett.prototype.revert = barrettRevert;
      Barrett.prototype.reduce = barrettReduce;
      Barrett.prototype.mulTo = barrettMulTo;
      Barrett.prototype.sqrTo = barrettSqrTo;
      function bnModPow(e, m) {
        var i = e.bitLength(), k, r = nbv(1), z;
        if (i <= 0) return r;
        else if (i < 18) k = 1;
        else if (i < 48) k = 3;
        else if (i < 144) k = 4;
        else if (i < 768) k = 5;
        else k = 6;
        if (i < 8)
          z = new Classic(m);
        else if (m.isEven())
          z = new Barrett(m);
        else
          z = new Montgomery(m);
        var g = new Array(), n2 = 3, k1 = k - 1, km = (1 << k) - 1;
        g[1] = z.convert(this);
        if (k > 1) {
          var g2 = nbi();
          z.sqrTo(g[1], g2);
          while (n2 <= km) {
            g[n2] = nbi();
            z.mulTo(g2, g[n2 - 2], g[n2]);
            n2 += 2;
          }
        }
        var j = e.t - 1, w, is1 = true, r2 = nbi(), t;
        i = nbits(e[j]) - 1;
        while (j >= 0) {
          if (i >= k1) w = e[j] >> i - k1 & km;
          else {
            w = (e[j] & (1 << i + 1) - 1) << k1 - i;
            if (j > 0) w |= e[j - 1] >> this.DB + i - k1;
          }
          n2 = k;
          while ((w & 1) == 0) {
            w >>= 1;
            --n2;
          }
          if ((i -= n2) < 0) {
            i += this.DB;
            --j;
          }
          if (is1) {
            g[w].copyTo(r);
            is1 = false;
          } else {
            while (n2 > 1) {
              z.sqrTo(r, r2);
              z.sqrTo(r2, r);
              n2 -= 2;
            }
            if (n2 > 0) z.sqrTo(r, r2);
            else {
              t = r;
              r = r2;
              r2 = t;
            }
            z.mulTo(r2, g[w], r);
          }
          while (j >= 0 && (e[j] & 1 << i) == 0) {
            z.sqrTo(r, r2);
            t = r;
            r = r2;
            r2 = t;
            if (--i < 0) {
              i = this.DB - 1;
              --j;
            }
          }
        }
        return z.revert(r);
      }
      function bnGCD(a) {
        var x = this.s < 0 ? this.negate() : this.clone();
        var y = a.s < 0 ? a.negate() : a.clone();
        if (x.compareTo(y) < 0) {
          var t = x;
          x = y;
          y = t;
        }
        var i = x.getLowestSetBit(), g = y.getLowestSetBit();
        if (g < 0) return x;
        if (i < g) g = i;
        if (g > 0) {
          x.rShiftTo(g, x);
          y.rShiftTo(g, y);
        }
        while (x.signum() > 0) {
          if ((i = x.getLowestSetBit()) > 0) x.rShiftTo(i, x);
          if ((i = y.getLowestSetBit()) > 0) y.rShiftTo(i, y);
          if (x.compareTo(y) >= 0) {
            x.subTo(y, x);
            x.rShiftTo(1, x);
          } else {
            y.subTo(x, y);
            y.rShiftTo(1, y);
          }
        }
        if (g > 0) y.lShiftTo(g, y);
        return y;
      }
      function bnpModInt(n2) {
        if (n2 <= 0) return 0;
        var d = this.DV % n2, r = this.s < 0 ? n2 - 1 : 0;
        if (this.t > 0)
          if (d == 0) r = this[0] % n2;
          else
            for (var i = this.t - 1; i >= 0; --i) r = (d * r + this[i]) % n2;
        return r;
      }
      function bnModInverse(m) {
        var ac = m.isEven();
        if (this.isEven() && ac || m.signum() == 0) return BigInteger.ZERO;
        var u = m.clone(), v = this.clone();
        var a = nbv(1), b = nbv(0), c = nbv(0), d = nbv(1);
        while (u.signum() != 0) {
          while (u.isEven()) {
            u.rShiftTo(1, u);
            if (ac) {
              if (!a.isEven() || !b.isEven()) {
                a.addTo(this, a);
                b.subTo(m, b);
              }
              a.rShiftTo(1, a);
            } else if (!b.isEven()) b.subTo(m, b);
            b.rShiftTo(1, b);
          }
          while (v.isEven()) {
            v.rShiftTo(1, v);
            if (ac) {
              if (!c.isEven() || !d.isEven()) {
                c.addTo(this, c);
                d.subTo(m, d);
              }
              c.rShiftTo(1, c);
            } else if (!d.isEven()) d.subTo(m, d);
            d.rShiftTo(1, d);
          }
          if (u.compareTo(v) >= 0) {
            u.subTo(v, u);
            if (ac) a.subTo(c, a);
            b.subTo(d, b);
          } else {
            v.subTo(u, v);
            if (ac) c.subTo(a, c);
            d.subTo(b, d);
          }
        }
        if (v.compareTo(BigInteger.ONE) != 0) return BigInteger.ZERO;
        if (d.compareTo(m) >= 0) return d.subtract(m);
        if (d.signum() < 0) d.addTo(m, d);
        else return d;
        if (d.signum() < 0) return d.add(m);
        else return d;
      }
      var lowprimes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 211, 223, 227, 229, 233, 239, 241, 251, 257, 263, 269, 271, 277, 281, 283, 293, 307, 311, 313, 317, 331, 337, 347, 349, 353, 359, 367, 373, 379, 383, 389, 397, 401, 409, 419, 421, 431, 433, 439, 443, 449, 457, 461, 463, 467, 479, 487, 491, 499, 503, 509, 521, 523, 541, 547, 557, 563, 569, 571, 577, 587, 593, 599, 601, 607, 613, 617, 619, 631, 641, 643, 647, 653, 659, 661, 673, 677, 683, 691, 701, 709, 719, 727, 733, 739, 743, 751, 757, 761, 769, 773, 787, 797, 809, 811, 821, 823, 827, 829, 839, 853, 857, 859, 863, 877, 881, 883, 887, 907, 911, 919, 929, 937, 941, 947, 953, 967, 971, 977, 983, 991, 997];
      var lplim = (1 << 26) / lowprimes[lowprimes.length - 1];
      function bnIsProbablePrime(t) {
        var i, x = this.abs();
        if (x.t == 1 && x[0] <= lowprimes[lowprimes.length - 1]) {
          for (i = 0; i < lowprimes.length; ++i)
            if (x[0] == lowprimes[i]) return true;
          return false;
        }
        if (x.isEven()) return false;
        i = 1;
        while (i < lowprimes.length) {
          var m = lowprimes[i], j = i + 1;
          while (j < lowprimes.length && m < lplim) m *= lowprimes[j++];
          m = x.modInt(m);
          while (i < j)
            if (m % lowprimes[i++] == 0) return false;
        }
        return x.millerRabin(t);
      }
      function bnpMillerRabin(t) {
        var n1 = this.subtract(BigInteger.ONE);
        var k = n1.getLowestSetBit();
        if (k <= 0) return false;
        var r = n1.shiftRight(k);
        t = t + 1 >> 1;
        if (t > lowprimes.length) t = lowprimes.length;
        var a = nbi();
        for (var i = 0; i < t; ++i) {
          a.fromInt(lowprimes[Math.floor(Math.random() * lowprimes.length)]);
          var y = a.modPow(r, this);
          if (y.compareTo(BigInteger.ONE) != 0 && y.compareTo(n1) != 0) {
            var j = 1;
            while (j++ < k && y.compareTo(n1) != 0) {
              y = y.modPowInt(2, this);
              if (y.compareTo(BigInteger.ONE) == 0) return false;
            }
            if (y.compareTo(n1) != 0) return false;
          }
        }
        return true;
      }
      BigInteger.prototype.chunkSize = bnpChunkSize;
      BigInteger.prototype.toRadix = bnpToRadix;
      BigInteger.prototype.fromRadix = bnpFromRadix;
      BigInteger.prototype.fromNumber = bnpFromNumber;
      BigInteger.prototype.bitwiseTo = bnpBitwiseTo;
      BigInteger.prototype.changeBit = bnpChangeBit;
      BigInteger.prototype.addTo = bnpAddTo;
      BigInteger.prototype.dMultiply = bnpDMultiply;
      BigInteger.prototype.dAddOffset = bnpDAddOffset;
      BigInteger.prototype.multiplyLowerTo = bnpMultiplyLowerTo;
      BigInteger.prototype.multiplyUpperTo = bnpMultiplyUpperTo;
      BigInteger.prototype.modInt = bnpModInt;
      BigInteger.prototype.millerRabin = bnpMillerRabin;
      BigInteger.prototype.clone = bnClone;
      BigInteger.prototype.intValue = bnIntValue;
      BigInteger.prototype.byteValue = bnByteValue;
      BigInteger.prototype.shortValue = bnShortValue;
      BigInteger.prototype.signum = bnSigNum;
      BigInteger.prototype.toByteArray = bnToByteArray;
      BigInteger.prototype.equals = bnEquals;
      BigInteger.prototype.min = bnMin;
      BigInteger.prototype.max = bnMax;
      BigInteger.prototype.and = bnAnd;
      BigInteger.prototype.or = bnOr;
      BigInteger.prototype.xor = bnXor;
      BigInteger.prototype.andNot = bnAndNot;
      BigInteger.prototype.not = bnNot;
      BigInteger.prototype.shiftLeft = bnShiftLeft;
      BigInteger.prototype.shiftRight = bnShiftRight;
      BigInteger.prototype.getLowestSetBit = bnGetLowestSetBit;
      BigInteger.prototype.bitCount = bnBitCount;
      BigInteger.prototype.testBit = bnTestBit;
      BigInteger.prototype.setBit = bnSetBit;
      BigInteger.prototype.clearBit = bnClearBit;
      BigInteger.prototype.flipBit = bnFlipBit;
      BigInteger.prototype.add = bnAdd;
      BigInteger.prototype.subtract = bnSubtract;
      BigInteger.prototype.multiply = bnMultiply;
      BigInteger.prototype.divide = bnDivide;
      BigInteger.prototype.remainder = bnRemainder;
      BigInteger.prototype.divideAndRemainder = bnDivideAndRemainder;
      BigInteger.prototype.modPow = bnModPow;
      BigInteger.prototype.modInverse = bnModInverse;
      BigInteger.prototype.pow = bnPow;
      BigInteger.prototype.gcd = bnGCD;
      BigInteger.prototype.isProbablePrime = bnIsProbablePrime;
      BigInteger.prototype.square = bnSquare;
      var Int128 = BigInteger;
      Int128.prototype.IsNegative = function() {
        if (this.compareTo(Int128.ZERO) == -1) return true;
        else return false;
      };
      Int128.op_Equality = function(val1, val2) {
        if (val1.compareTo(val2) == 0) return true;
        else return false;
      };
      Int128.op_Inequality = function(val1, val2) {
        if (val1.compareTo(val2) != 0) return true;
        else return false;
      };
      Int128.op_GreaterThan = function(val1, val2) {
        if (val1.compareTo(val2) > 0) return true;
        else return false;
      };
      Int128.op_LessThan = function(val1, val2) {
        if (val1.compareTo(val2) < 0) return true;
        else return false;
      };
      Int128.op_Addition = function(lhs, rhs) {
        return new Int128(lhs, void 0, void 0).add(new Int128(rhs, void 0, void 0));
      };
      Int128.op_Subtraction = function(lhs, rhs) {
        return new Int128(lhs, void 0, void 0).subtract(new Int128(rhs, void 0, void 0));
      };
      Int128.Int128Mul = function(lhs, rhs) {
        return new Int128(lhs, void 0, void 0).multiply(new Int128(rhs, void 0, void 0));
      };
      Int128.op_Division = function(lhs, rhs) {
        return lhs.divide(rhs);
      };
      Int128.prototype.ToDouble = function() {
        return parseFloat(this.toString());
      };
      var Inherit = function(ce, ce2) {
        var p;
        if (typeof Object.getOwnPropertyNames === "undefined") {
          for (p in ce2.prototype)
            if (typeof ce.prototype[p] === "undefined" || ce.prototype[p] === Object.prototype[p]) ce.prototype[p] = ce2.prototype[p];
          for (p in ce2)
            if (typeof ce[p] === "undefined") ce[p] = ce2[p];
          ce.$baseCtor = ce2;
        } else {
          var props = Object.getOwnPropertyNames(ce2.prototype);
          for (var i = 0; i < props.length; i++)
            if (typeof Object.getOwnPropertyDescriptor(ce.prototype, props[i]) === "undefined") Object.defineProperty(ce.prototype, props[i], Object.getOwnPropertyDescriptor(ce2.prototype, props[i]));
          for (p in ce2)
            if (typeof ce[p] === "undefined") ce[p] = ce2[p];
          ce.$baseCtor = ce2;
        }
      };
      ClipperLib2.Path = function() {
        return [];
      };
      ClipperLib2.Path.prototype.push = Array.prototype.push;
      ClipperLib2.Paths = function() {
        return [];
      };
      ClipperLib2.Paths.prototype.push = Array.prototype.push;
      ClipperLib2.DoublePoint = function() {
        var a = arguments;
        this.X = 0;
        this.Y = 0;
        if (a.length === 1) {
          this.X = a[0].X;
          this.Y = a[0].Y;
        } else if (a.length === 2) {
          this.X = a[0];
          this.Y = a[1];
        }
      };
      ClipperLib2.DoublePoint0 = function() {
        this.X = 0;
        this.Y = 0;
      };
      ClipperLib2.DoublePoint0.prototype = ClipperLib2.DoublePoint.prototype;
      ClipperLib2.DoublePoint1 = function(dp) {
        this.X = dp.X;
        this.Y = dp.Y;
      };
      ClipperLib2.DoublePoint1.prototype = ClipperLib2.DoublePoint.prototype;
      ClipperLib2.DoublePoint2 = function(x, y) {
        this.X = x;
        this.Y = y;
      };
      ClipperLib2.DoublePoint2.prototype = ClipperLib2.DoublePoint.prototype;
      ClipperLib2.PolyNode = function() {
        this.m_Parent = null;
        this.m_polygon = new ClipperLib2.Path();
        this.m_Index = 0;
        this.m_jointype = 0;
        this.m_endtype = 0;
        this.m_Childs = [];
        this.IsOpen = false;
      };
      ClipperLib2.PolyNode.prototype.IsHoleNode = function() {
        var result = true;
        var node = this.m_Parent;
        while (node !== null) {
          result = !result;
          node = node.m_Parent;
        }
        return result;
      };
      ClipperLib2.PolyNode.prototype.ChildCount = function() {
        return this.m_Childs.length;
      };
      ClipperLib2.PolyNode.prototype.Contour = function() {
        return this.m_polygon;
      };
      ClipperLib2.PolyNode.prototype.AddChild = function(Child) {
        var cnt = this.m_Childs.length;
        this.m_Childs.push(Child);
        Child.m_Parent = this;
        Child.m_Index = cnt;
      };
      ClipperLib2.PolyNode.prototype.GetNext = function() {
        if (this.m_Childs.length > 0)
          return this.m_Childs[0];
        else
          return this.GetNextSiblingUp();
      };
      ClipperLib2.PolyNode.prototype.GetNextSiblingUp = function() {
        if (this.m_Parent === null)
          return null;
        else if (this.m_Index === this.m_Parent.m_Childs.length - 1)
          return this.m_Parent.GetNextSiblingUp();
        else
          return this.m_Parent.m_Childs[this.m_Index + 1];
      };
      ClipperLib2.PolyNode.prototype.Childs = function() {
        return this.m_Childs;
      };
      ClipperLib2.PolyNode.prototype.Parent = function() {
        return this.m_Parent;
      };
      ClipperLib2.PolyNode.prototype.IsHole = function() {
        return this.IsHoleNode();
      };
      ClipperLib2.PolyTree = function() {
        this.m_AllPolys = [];
        ClipperLib2.PolyNode.call(this);
      };
      ClipperLib2.PolyTree.prototype.Clear = function() {
        for (var i = 0, ilen = this.m_AllPolys.length; i < ilen; i++)
          this.m_AllPolys[i] = null;
        this.m_AllPolys.length = 0;
        this.m_Childs.length = 0;
      };
      ClipperLib2.PolyTree.prototype.GetFirst = function() {
        if (this.m_Childs.length > 0)
          return this.m_Childs[0];
        else
          return null;
      };
      ClipperLib2.PolyTree.prototype.Total = function() {
        var result = this.m_AllPolys.length;
        if (result > 0 && this.m_Childs[0] !== this.m_AllPolys[0]) result--;
        return result;
      };
      Inherit(ClipperLib2.PolyTree, ClipperLib2.PolyNode);
      ClipperLib2.Math_Abs_Int64 = ClipperLib2.Math_Abs_Int32 = ClipperLib2.Math_Abs_Double = function(a) {
        return Math.abs(a);
      };
      ClipperLib2.Math_Max_Int32_Int32 = function(a, b) {
        return Math.max(a, b);
      };
      if (browser.msie || browser.opera || browser.safari) ClipperLib2.Cast_Int32 = function(a) {
        return a | 0;
      };
      else ClipperLib2.Cast_Int32 = function(a) {
        return ~~a;
      };
      if (typeof Number.toInteger === "undefined")
        Number.toInteger = null;
      if (browser.chrome) ClipperLib2.Cast_Int64 = function(a) {
        if (a < -2147483648 || a > 2147483647)
          return a < 0 ? Math.ceil(a) : Math.floor(a);
        else return ~~a;
      };
      else if (browser.firefox && typeof Number.toInteger === "function") ClipperLib2.Cast_Int64 = function(a) {
        return Number.toInteger(a);
      };
      else if (browser.msie7 || browser.msie8) ClipperLib2.Cast_Int64 = function(a) {
        return parseInt(a, 10);
      };
      else if (browser.msie) ClipperLib2.Cast_Int64 = function(a) {
        if (a < -2147483648 || a > 2147483647)
          return a < 0 ? Math.ceil(a) : Math.floor(a);
        return a | 0;
      };
      else ClipperLib2.Cast_Int64 = function(a) {
        return a < 0 ? Math.ceil(a) : Math.floor(a);
      };
      ClipperLib2.Clear = function(a) {
        a.length = 0;
      };
      ClipperLib2.PI = 3.141592653589793;
      ClipperLib2.PI2 = 2 * 3.141592653589793;
      ClipperLib2.IntPoint = function() {
        var a = arguments, alen = a.length;
        this.X = 0;
        this.Y = 0;
        if (ClipperLib2.use_xyz) {
          this.Z = 0;
          if (alen === 3) {
            this.X = a[0];
            this.Y = a[1];
            this.Z = a[2];
          } else if (alen === 2) {
            this.X = a[0];
            this.Y = a[1];
            this.Z = 0;
          } else if (alen === 1) {
            if (a[0] instanceof ClipperLib2.DoublePoint) {
              var dp = a[0];
              this.X = ClipperLib2.Clipper.Round(dp.X);
              this.Y = ClipperLib2.Clipper.Round(dp.Y);
              this.Z = 0;
            } else {
              var pt2 = a[0];
              if (typeof pt2.Z === "undefined") pt2.Z = 0;
              this.X = pt2.X;
              this.Y = pt2.Y;
              this.Z = pt2.Z;
            }
          } else {
            this.X = 0;
            this.Y = 0;
            this.Z = 0;
          }
        } else {
          if (alen === 2) {
            this.X = a[0];
            this.Y = a[1];
          } else if (alen === 1) {
            if (a[0] instanceof ClipperLib2.DoublePoint) {
              var dp = a[0];
              this.X = ClipperLib2.Clipper.Round(dp.X);
              this.Y = ClipperLib2.Clipper.Round(dp.Y);
            } else {
              var pt2 = a[0];
              this.X = pt2.X;
              this.Y = pt2.Y;
            }
          } else {
            this.X = 0;
            this.Y = 0;
          }
        }
      };
      ClipperLib2.IntPoint.op_Equality = function(a, b) {
        return a.X === b.X && a.Y === b.Y;
      };
      ClipperLib2.IntPoint.op_Inequality = function(a, b) {
        return a.X !== b.X || a.Y !== b.Y;
      };
      ClipperLib2.IntPoint0 = function() {
        this.X = 0;
        this.Y = 0;
        if (ClipperLib2.use_xyz)
          this.Z = 0;
      };
      ClipperLib2.IntPoint0.prototype = ClipperLib2.IntPoint.prototype;
      ClipperLib2.IntPoint1 = function(pt2) {
        this.X = pt2.X;
        this.Y = pt2.Y;
        if (ClipperLib2.use_xyz) {
          if (typeof pt2.Z === "undefined") this.Z = 0;
          else this.Z = pt2.Z;
        }
      };
      ClipperLib2.IntPoint1.prototype = ClipperLib2.IntPoint.prototype;
      ClipperLib2.IntPoint1dp = function(dp) {
        this.X = ClipperLib2.Clipper.Round(dp.X);
        this.Y = ClipperLib2.Clipper.Round(dp.Y);
        if (ClipperLib2.use_xyz)
          this.Z = 0;
      };
      ClipperLib2.IntPoint1dp.prototype = ClipperLib2.IntPoint.prototype;
      ClipperLib2.IntPoint2 = function(x, y, z) {
        this.X = x;
        this.Y = y;
        if (ClipperLib2.use_xyz) {
          if (typeof z === "undefined") this.Z = 0;
          else this.Z = z;
        }
      };
      ClipperLib2.IntPoint2.prototype = ClipperLib2.IntPoint.prototype;
      ClipperLib2.IntRect = function() {
        var a = arguments, alen = a.length;
        if (alen === 4) {
          this.left = a[0];
          this.top = a[1];
          this.right = a[2];
          this.bottom = a[3];
        } else if (alen === 1) {
          var ir = a[0];
          this.left = ir.left;
          this.top = ir.top;
          this.right = ir.right;
          this.bottom = ir.bottom;
        } else {
          this.left = 0;
          this.top = 0;
          this.right = 0;
          this.bottom = 0;
        }
      };
      ClipperLib2.IntRect0 = function() {
        this.left = 0;
        this.top = 0;
        this.right = 0;
        this.bottom = 0;
      };
      ClipperLib2.IntRect0.prototype = ClipperLib2.IntRect.prototype;
      ClipperLib2.IntRect1 = function(ir) {
        this.left = ir.left;
        this.top = ir.top;
        this.right = ir.right;
        this.bottom = ir.bottom;
      };
      ClipperLib2.IntRect1.prototype = ClipperLib2.IntRect.prototype;
      ClipperLib2.IntRect4 = function(l, t, r, b) {
        this.left = l;
        this.top = t;
        this.right = r;
        this.bottom = b;
      };
      ClipperLib2.IntRect4.prototype = ClipperLib2.IntRect.prototype;
      ClipperLib2.ClipType = {
        ctIntersection: 0,
        ctUnion: 1,
        ctDifference: 2,
        ctXor: 3
      };
      ClipperLib2.PolyType = {
        ptSubject: 0,
        ptClip: 1
      };
      ClipperLib2.PolyFillType = {
        pftEvenOdd: 0,
        pftNonZero: 1,
        pftPositive: 2,
        pftNegative: 3
      };
      ClipperLib2.JoinType = {
        jtSquare: 0,
        jtRound: 1,
        jtMiter: 2
      };
      ClipperLib2.EndType = {
        etOpenSquare: 0,
        etOpenRound: 1,
        etOpenButt: 2,
        etClosedLine: 3,
        etClosedPolygon: 4
      };
      ClipperLib2.EdgeSide = {
        esLeft: 0,
        esRight: 1
      };
      ClipperLib2.Direction = {
        dRightToLeft: 0,
        dLeftToRight: 1
      };
      ClipperLib2.TEdge = function() {
        this.Bot = new ClipperLib2.IntPoint0();
        this.Curr = new ClipperLib2.IntPoint0();
        this.Top = new ClipperLib2.IntPoint0();
        this.Delta = new ClipperLib2.IntPoint0();
        this.Dx = 0;
        this.PolyTyp = ClipperLib2.PolyType.ptSubject;
        this.Side = ClipperLib2.EdgeSide.esLeft;
        this.WindDelta = 0;
        this.WindCnt = 0;
        this.WindCnt2 = 0;
        this.OutIdx = 0;
        this.Next = null;
        this.Prev = null;
        this.NextInLML = null;
        this.NextInAEL = null;
        this.PrevInAEL = null;
        this.NextInSEL = null;
        this.PrevInSEL = null;
      };
      ClipperLib2.IntersectNode = function() {
        this.Edge1 = null;
        this.Edge2 = null;
        this.Pt = new ClipperLib2.IntPoint0();
      };
      ClipperLib2.MyIntersectNodeSort = function() {
      };
      ClipperLib2.MyIntersectNodeSort.Compare = function(node1, node2) {
        var i = node2.Pt.Y - node1.Pt.Y;
        if (i > 0) return 1;
        else if (i < 0) return -1;
        else return 0;
      };
      ClipperLib2.LocalMinima = function() {
        this.Y = 0;
        this.LeftBound = null;
        this.RightBound = null;
        this.Next = null;
      };
      ClipperLib2.Scanbeam = function() {
        this.Y = 0;
        this.Next = null;
      };
      ClipperLib2.Maxima = function() {
        this.X = 0;
        this.Next = null;
        this.Prev = null;
      };
      ClipperLib2.OutRec = function() {
        this.Idx = 0;
        this.IsHole = false;
        this.IsOpen = false;
        this.FirstLeft = null;
        this.Pts = null;
        this.BottomPt = null;
        this.PolyNode = null;
      };
      ClipperLib2.OutPt = function() {
        this.Idx = 0;
        this.Pt = new ClipperLib2.IntPoint0();
        this.Next = null;
        this.Prev = null;
      };
      ClipperLib2.Join = function() {
        this.OutPt1 = null;
        this.OutPt2 = null;
        this.OffPt = new ClipperLib2.IntPoint0();
      };
      ClipperLib2.ClipperBase = function() {
        this.m_MinimaList = null;
        this.m_CurrentLM = null;
        this.m_edges = new Array();
        this.m_UseFullRange = false;
        this.m_HasOpenPaths = false;
        this.PreserveCollinear = false;
        this.m_Scanbeam = null;
        this.m_PolyOuts = null;
        this.m_ActiveEdges = null;
      };
      ClipperLib2.ClipperBase.horizontal = -9007199254740992;
      ClipperLib2.ClipperBase.Skip = -2;
      ClipperLib2.ClipperBase.Unassigned = -1;
      ClipperLib2.ClipperBase.tolerance = 1e-20;
      ClipperLib2.ClipperBase.loRange = 47453132;
      ClipperLib2.ClipperBase.hiRange = 4503599627370495;
      ClipperLib2.ClipperBase.near_zero = function(val) {
        return val > -ClipperLib2.ClipperBase.tolerance && val < ClipperLib2.ClipperBase.tolerance;
      };
      ClipperLib2.ClipperBase.IsHorizontal = function(e) {
        return e.Delta.Y === 0;
      };
      ClipperLib2.ClipperBase.prototype.PointIsVertex = function(pt2, pp) {
        var pp2 = pp;
        do {
          if (ClipperLib2.IntPoint.op_Equality(pp2.Pt, pt2))
            return true;
          pp2 = pp2.Next;
        } while (pp2 !== pp);
        return false;
      };
      ClipperLib2.ClipperBase.prototype.PointOnLineSegment = function(pt2, linePt1, linePt2, UseFullRange) {
        if (UseFullRange)
          return pt2.X === linePt1.X && pt2.Y === linePt1.Y || pt2.X === linePt2.X && pt2.Y === linePt2.Y || pt2.X > linePt1.X === pt2.X < linePt2.X && pt2.Y > linePt1.Y === pt2.Y < linePt2.Y && Int128.op_Equality(
            Int128.Int128Mul(pt2.X - linePt1.X, linePt2.Y - linePt1.Y),
            Int128.Int128Mul(linePt2.X - linePt1.X, pt2.Y - linePt1.Y)
          );
        else
          return pt2.X === linePt1.X && pt2.Y === linePt1.Y || pt2.X === linePt2.X && pt2.Y === linePt2.Y || pt2.X > linePt1.X === pt2.X < linePt2.X && pt2.Y > linePt1.Y === pt2.Y < linePt2.Y && (pt2.X - linePt1.X) * (linePt2.Y - linePt1.Y) === (linePt2.X - linePt1.X) * (pt2.Y - linePt1.Y);
      };
      ClipperLib2.ClipperBase.prototype.PointOnPolygon = function(pt2, pp, UseFullRange) {
        var pp2 = pp;
        while (true) {
          if (this.PointOnLineSegment(pt2, pp2.Pt, pp2.Next.Pt, UseFullRange))
            return true;
          pp2 = pp2.Next;
          if (pp2 === pp)
            break;
        }
        return false;
      };
      ClipperLib2.ClipperBase.prototype.SlopesEqual = ClipperLib2.ClipperBase.SlopesEqual = function() {
        var a = arguments, alen = a.length;
        var e1, e2, pt1, pt2, pt3, pt4, UseFullRange;
        if (alen === 3) {
          e1 = a[0];
          e2 = a[1];
          UseFullRange = a[2];
          if (UseFullRange)
            return Int128.op_Equality(Int128.Int128Mul(e1.Delta.Y, e2.Delta.X), Int128.Int128Mul(e1.Delta.X, e2.Delta.Y));
          else
            return ClipperLib2.Cast_Int64(e1.Delta.Y * e2.Delta.X) === ClipperLib2.Cast_Int64(e1.Delta.X * e2.Delta.Y);
        } else if (alen === 4) {
          pt1 = a[0];
          pt2 = a[1];
          pt3 = a[2];
          UseFullRange = a[3];
          if (UseFullRange)
            return Int128.op_Equality(Int128.Int128Mul(pt1.Y - pt2.Y, pt2.X - pt3.X), Int128.Int128Mul(pt1.X - pt2.X, pt2.Y - pt3.Y));
          else
            return ClipperLib2.Cast_Int64((pt1.Y - pt2.Y) * (pt2.X - pt3.X)) - ClipperLib2.Cast_Int64((pt1.X - pt2.X) * (pt2.Y - pt3.Y)) === 0;
        } else {
          pt1 = a[0];
          pt2 = a[1];
          pt3 = a[2];
          pt4 = a[3];
          UseFullRange = a[4];
          if (UseFullRange)
            return Int128.op_Equality(Int128.Int128Mul(pt1.Y - pt2.Y, pt3.X - pt4.X), Int128.Int128Mul(pt1.X - pt2.X, pt3.Y - pt4.Y));
          else
            return ClipperLib2.Cast_Int64((pt1.Y - pt2.Y) * (pt3.X - pt4.X)) - ClipperLib2.Cast_Int64((pt1.X - pt2.X) * (pt3.Y - pt4.Y)) === 0;
        }
      };
      ClipperLib2.ClipperBase.SlopesEqual3 = function(e1, e2, UseFullRange) {
        if (UseFullRange)
          return Int128.op_Equality(Int128.Int128Mul(e1.Delta.Y, e2.Delta.X), Int128.Int128Mul(e1.Delta.X, e2.Delta.Y));
        else
          return ClipperLib2.Cast_Int64(e1.Delta.Y * e2.Delta.X) === ClipperLib2.Cast_Int64(e1.Delta.X * e2.Delta.Y);
      };
      ClipperLib2.ClipperBase.SlopesEqual4 = function(pt1, pt2, pt3, UseFullRange) {
        if (UseFullRange)
          return Int128.op_Equality(Int128.Int128Mul(pt1.Y - pt2.Y, pt2.X - pt3.X), Int128.Int128Mul(pt1.X - pt2.X, pt2.Y - pt3.Y));
        else
          return ClipperLib2.Cast_Int64((pt1.Y - pt2.Y) * (pt2.X - pt3.X)) - ClipperLib2.Cast_Int64((pt1.X - pt2.X) * (pt2.Y - pt3.Y)) === 0;
      };
      ClipperLib2.ClipperBase.SlopesEqual5 = function(pt1, pt2, pt3, pt4, UseFullRange) {
        if (UseFullRange)
          return Int128.op_Equality(Int128.Int128Mul(pt1.Y - pt2.Y, pt3.X - pt4.X), Int128.Int128Mul(pt1.X - pt2.X, pt3.Y - pt4.Y));
        else
          return ClipperLib2.Cast_Int64((pt1.Y - pt2.Y) * (pt3.X - pt4.X)) - ClipperLib2.Cast_Int64((pt1.X - pt2.X) * (pt3.Y - pt4.Y)) === 0;
      };
      ClipperLib2.ClipperBase.prototype.Clear = function() {
        this.DisposeLocalMinimaList();
        for (var i = 0, ilen = this.m_edges.length; i < ilen; ++i) {
          for (var j = 0, jlen = this.m_edges[i].length; j < jlen; ++j)
            this.m_edges[i][j] = null;
          ClipperLib2.Clear(this.m_edges[i]);
        }
        ClipperLib2.Clear(this.m_edges);
        this.m_UseFullRange = false;
        this.m_HasOpenPaths = false;
      };
      ClipperLib2.ClipperBase.prototype.DisposeLocalMinimaList = function() {
        while (this.m_MinimaList !== null) {
          var tmpLm = this.m_MinimaList.Next;
          this.m_MinimaList = null;
          this.m_MinimaList = tmpLm;
        }
        this.m_CurrentLM = null;
      };
      ClipperLib2.ClipperBase.prototype.RangeTest = function(Pt, useFullRange) {
        if (useFullRange.Value) {
          if (Pt.X > ClipperLib2.ClipperBase.hiRange || Pt.Y > ClipperLib2.ClipperBase.hiRange || -Pt.X > ClipperLib2.ClipperBase.hiRange || -Pt.Y > ClipperLib2.ClipperBase.hiRange)
            ClipperLib2.Error("Coordinate outside allowed range in RangeTest().");
        } else if (Pt.X > ClipperLib2.ClipperBase.loRange || Pt.Y > ClipperLib2.ClipperBase.loRange || -Pt.X > ClipperLib2.ClipperBase.loRange || -Pt.Y > ClipperLib2.ClipperBase.loRange) {
          useFullRange.Value = true;
          this.RangeTest(Pt, useFullRange);
        }
      };
      ClipperLib2.ClipperBase.prototype.InitEdge = function(e, eNext, ePrev, pt2) {
        e.Next = eNext;
        e.Prev = ePrev;
        e.Curr.X = pt2.X;
        e.Curr.Y = pt2.Y;
        if (ClipperLib2.use_xyz) e.Curr.Z = pt2.Z;
        e.OutIdx = -1;
      };
      ClipperLib2.ClipperBase.prototype.InitEdge2 = function(e, polyType) {
        if (e.Curr.Y >= e.Next.Curr.Y) {
          e.Bot.X = e.Curr.X;
          e.Bot.Y = e.Curr.Y;
          if (ClipperLib2.use_xyz) e.Bot.Z = e.Curr.Z;
          e.Top.X = e.Next.Curr.X;
          e.Top.Y = e.Next.Curr.Y;
          if (ClipperLib2.use_xyz) e.Top.Z = e.Next.Curr.Z;
        } else {
          e.Top.X = e.Curr.X;
          e.Top.Y = e.Curr.Y;
          if (ClipperLib2.use_xyz) e.Top.Z = e.Curr.Z;
          e.Bot.X = e.Next.Curr.X;
          e.Bot.Y = e.Next.Curr.Y;
          if (ClipperLib2.use_xyz) e.Bot.Z = e.Next.Curr.Z;
        }
        this.SetDx(e);
        e.PolyTyp = polyType;
      };
      ClipperLib2.ClipperBase.prototype.FindNextLocMin = function(E) {
        var E2;
        for (; ; ) {
          while (ClipperLib2.IntPoint.op_Inequality(E.Bot, E.Prev.Bot) || ClipperLib2.IntPoint.op_Equality(E.Curr, E.Top))
            E = E.Next;
          if (E.Dx !== ClipperLib2.ClipperBase.horizontal && E.Prev.Dx !== ClipperLib2.ClipperBase.horizontal)
            break;
          while (E.Prev.Dx === ClipperLib2.ClipperBase.horizontal)
            E = E.Prev;
          E2 = E;
          while (E.Dx === ClipperLib2.ClipperBase.horizontal)
            E = E.Next;
          if (E.Top.Y === E.Prev.Bot.Y)
            continue;
          if (E2.Prev.Bot.X < E.Bot.X)
            E = E2;
          break;
        }
        return E;
      };
      ClipperLib2.ClipperBase.prototype.ProcessBound = function(E, LeftBoundIsForward) {
        var EStart;
        var Result = E;
        var Horz;
        if (Result.OutIdx === ClipperLib2.ClipperBase.Skip) {
          E = Result;
          if (LeftBoundIsForward) {
            while (E.Top.Y === E.Next.Bot.Y) E = E.Next;
            while (E !== Result && E.Dx === ClipperLib2.ClipperBase.horizontal) E = E.Prev;
          } else {
            while (E.Top.Y === E.Prev.Bot.Y) E = E.Prev;
            while (E !== Result && E.Dx === ClipperLib2.ClipperBase.horizontal) E = E.Next;
          }
          if (E === Result) {
            if (LeftBoundIsForward) Result = E.Next;
            else Result = E.Prev;
          } else {
            if (LeftBoundIsForward)
              E = Result.Next;
            else
              E = Result.Prev;
            var locMin = new ClipperLib2.LocalMinima();
            locMin.Next = null;
            locMin.Y = E.Bot.Y;
            locMin.LeftBound = null;
            locMin.RightBound = E;
            E.WindDelta = 0;
            Result = this.ProcessBound(E, LeftBoundIsForward);
            this.InsertLocalMinima(locMin);
          }
          return Result;
        }
        if (E.Dx === ClipperLib2.ClipperBase.horizontal) {
          if (LeftBoundIsForward) EStart = E.Prev;
          else EStart = E.Next;
          if (EStart.Dx === ClipperLib2.ClipperBase.horizontal) {
            if (EStart.Bot.X !== E.Bot.X && EStart.Top.X !== E.Bot.X)
              this.ReverseHorizontal(E);
          } else if (EStart.Bot.X !== E.Bot.X)
            this.ReverseHorizontal(E);
        }
        EStart = E;
        if (LeftBoundIsForward) {
          while (Result.Top.Y === Result.Next.Bot.Y && Result.Next.OutIdx !== ClipperLib2.ClipperBase.Skip)
            Result = Result.Next;
          if (Result.Dx === ClipperLib2.ClipperBase.horizontal && Result.Next.OutIdx !== ClipperLib2.ClipperBase.Skip) {
            Horz = Result;
            while (Horz.Prev.Dx === ClipperLib2.ClipperBase.horizontal)
              Horz = Horz.Prev;
            if (Horz.Prev.Top.X > Result.Next.Top.X)
              Result = Horz.Prev;
          }
          while (E !== Result) {
            E.NextInLML = E.Next;
            if (E.Dx === ClipperLib2.ClipperBase.horizontal && E !== EStart && E.Bot.X !== E.Prev.Top.X)
              this.ReverseHorizontal(E);
            E = E.Next;
          }
          if (E.Dx === ClipperLib2.ClipperBase.horizontal && E !== EStart && E.Bot.X !== E.Prev.Top.X)
            this.ReverseHorizontal(E);
          Result = Result.Next;
        } else {
          while (Result.Top.Y === Result.Prev.Bot.Y && Result.Prev.OutIdx !== ClipperLib2.ClipperBase.Skip)
            Result = Result.Prev;
          if (Result.Dx === ClipperLib2.ClipperBase.horizontal && Result.Prev.OutIdx !== ClipperLib2.ClipperBase.Skip) {
            Horz = Result;
            while (Horz.Next.Dx === ClipperLib2.ClipperBase.horizontal)
              Horz = Horz.Next;
            if (Horz.Next.Top.X === Result.Prev.Top.X || Horz.Next.Top.X > Result.Prev.Top.X) {
              Result = Horz.Next;
            }
          }
          while (E !== Result) {
            E.NextInLML = E.Prev;
            if (E.Dx === ClipperLib2.ClipperBase.horizontal && E !== EStart && E.Bot.X !== E.Next.Top.X)
              this.ReverseHorizontal(E);
            E = E.Prev;
          }
          if (E.Dx === ClipperLib2.ClipperBase.horizontal && E !== EStart && E.Bot.X !== E.Next.Top.X)
            this.ReverseHorizontal(E);
          Result = Result.Prev;
        }
        return Result;
      };
      ClipperLib2.ClipperBase.prototype.AddPath = function(pg, polyType, Closed) {
        if (ClipperLib2.use_lines) {
          if (!Closed && polyType === ClipperLib2.PolyType.ptClip)
            ClipperLib2.Error("AddPath: Open paths must be subject.");
        } else {
          if (!Closed)
            ClipperLib2.Error("AddPath: Open paths have been disabled.");
        }
        var highI = pg.length - 1;
        if (Closed)
          while (highI > 0 && ClipperLib2.IntPoint.op_Equality(pg[highI], pg[0]))
            --highI;
        while (highI > 0 && ClipperLib2.IntPoint.op_Equality(pg[highI], pg[highI - 1]))
          --highI;
        if (Closed && highI < 2 || !Closed && highI < 1)
          return false;
        var edges = new Array();
        for (var i = 0; i <= highI; i++)
          edges.push(new ClipperLib2.TEdge());
        var IsFlat = true;
        edges[1].Curr.X = pg[1].X;
        edges[1].Curr.Y = pg[1].Y;
        if (ClipperLib2.use_xyz) edges[1].Curr.Z = pg[1].Z;
        var $1 = {
          Value: this.m_UseFullRange
        };
        this.RangeTest(pg[0], $1);
        this.m_UseFullRange = $1.Value;
        $1.Value = this.m_UseFullRange;
        this.RangeTest(pg[highI], $1);
        this.m_UseFullRange = $1.Value;
        this.InitEdge(edges[0], edges[1], edges[highI], pg[0]);
        this.InitEdge(edges[highI], edges[0], edges[highI - 1], pg[highI]);
        for (var i = highI - 1; i >= 1; --i) {
          $1.Value = this.m_UseFullRange;
          this.RangeTest(pg[i], $1);
          this.m_UseFullRange = $1.Value;
          this.InitEdge(edges[i], edges[i + 1], edges[i - 1], pg[i]);
        }
        var eStart = edges[0];
        var E = eStart, eLoopStop = eStart;
        for (; ; ) {
          if (E.Curr === E.Next.Curr && (Closed || E.Next !== eStart)) {
            if (E === E.Next)
              break;
            if (E === eStart)
              eStart = E.Next;
            E = this.RemoveEdge(E);
            eLoopStop = E;
            continue;
          }
          if (E.Prev === E.Next)
            break;
          else if (Closed && ClipperLib2.ClipperBase.SlopesEqual4(E.Prev.Curr, E.Curr, E.Next.Curr, this.m_UseFullRange) && (!this.PreserveCollinear || !this.Pt2IsBetweenPt1AndPt3(E.Prev.Curr, E.Curr, E.Next.Curr))) {
            if (E === eStart)
              eStart = E.Next;
            E = this.RemoveEdge(E);
            E = E.Prev;
            eLoopStop = E;
            continue;
          }
          E = E.Next;
          if (E === eLoopStop || !Closed && E.Next === eStart) break;
        }
        if (!Closed && E === E.Next || Closed && E.Prev === E.Next)
          return false;
        if (!Closed) {
          this.m_HasOpenPaths = true;
          eStart.Prev.OutIdx = ClipperLib2.ClipperBase.Skip;
        }
        E = eStart;
        do {
          this.InitEdge2(E, polyType);
          E = E.Next;
          if (IsFlat && E.Curr.Y !== eStart.Curr.Y)
            IsFlat = false;
        } while (E !== eStart);
        if (IsFlat) {
          if (Closed)
            return false;
          E.Prev.OutIdx = ClipperLib2.ClipperBase.Skip;
          var locMin = new ClipperLib2.LocalMinima();
          locMin.Next = null;
          locMin.Y = E.Bot.Y;
          locMin.LeftBound = null;
          locMin.RightBound = E;
          locMin.RightBound.Side = ClipperLib2.EdgeSide.esRight;
          locMin.RightBound.WindDelta = 0;
          for (; ; ) {
            if (E.Bot.X !== E.Prev.Top.X) this.ReverseHorizontal(E);
            if (E.Next.OutIdx === ClipperLib2.ClipperBase.Skip) break;
            E.NextInLML = E.Next;
            E = E.Next;
          }
          this.InsertLocalMinima(locMin);
          this.m_edges.push(edges);
          return true;
        }
        this.m_edges.push(edges);
        var leftBoundIsForward;
        var EMin = null;
        if (ClipperLib2.IntPoint.op_Equality(E.Prev.Bot, E.Prev.Top))
          E = E.Next;
        for (; ; ) {
          E = this.FindNextLocMin(E);
          if (E === EMin)
            break;
          else if (EMin === null)
            EMin = E;
          var locMin = new ClipperLib2.LocalMinima();
          locMin.Next = null;
          locMin.Y = E.Bot.Y;
          if (E.Dx < E.Prev.Dx) {
            locMin.LeftBound = E.Prev;
            locMin.RightBound = E;
            leftBoundIsForward = false;
          } else {
            locMin.LeftBound = E;
            locMin.RightBound = E.Prev;
            leftBoundIsForward = true;
          }
          locMin.LeftBound.Side = ClipperLib2.EdgeSide.esLeft;
          locMin.RightBound.Side = ClipperLib2.EdgeSide.esRight;
          if (!Closed)
            locMin.LeftBound.WindDelta = 0;
          else if (locMin.LeftBound.Next === locMin.RightBound)
            locMin.LeftBound.WindDelta = -1;
          else
            locMin.LeftBound.WindDelta = 1;
          locMin.RightBound.WindDelta = -locMin.LeftBound.WindDelta;
          E = this.ProcessBound(locMin.LeftBound, leftBoundIsForward);
          if (E.OutIdx === ClipperLib2.ClipperBase.Skip)
            E = this.ProcessBound(E, leftBoundIsForward);
          var E2 = this.ProcessBound(locMin.RightBound, !leftBoundIsForward);
          if (E2.OutIdx === ClipperLib2.ClipperBase.Skip) E2 = this.ProcessBound(E2, !leftBoundIsForward);
          if (locMin.LeftBound.OutIdx === ClipperLib2.ClipperBase.Skip)
            locMin.LeftBound = null;
          else if (locMin.RightBound.OutIdx === ClipperLib2.ClipperBase.Skip)
            locMin.RightBound = null;
          this.InsertLocalMinima(locMin);
          if (!leftBoundIsForward)
            E = E2;
        }
        return true;
      };
      ClipperLib2.ClipperBase.prototype.AddPaths = function(ppg, polyType, closed) {
        var result = false;
        for (var i = 0, ilen = ppg.length; i < ilen; ++i)
          if (this.AddPath(ppg[i], polyType, closed))
            result = true;
        return result;
      };
      ClipperLib2.ClipperBase.prototype.Pt2IsBetweenPt1AndPt3 = function(pt1, pt2, pt3) {
        if (ClipperLib2.IntPoint.op_Equality(pt1, pt3) || ClipperLib2.IntPoint.op_Equality(pt1, pt2) || ClipperLib2.IntPoint.op_Equality(pt3, pt2))
          return false;
        else if (pt1.X !== pt3.X)
          return pt2.X > pt1.X === pt2.X < pt3.X;
        else
          return pt2.Y > pt1.Y === pt2.Y < pt3.Y;
      };
      ClipperLib2.ClipperBase.prototype.RemoveEdge = function(e) {
        e.Prev.Next = e.Next;
        e.Next.Prev = e.Prev;
        var result = e.Next;
        e.Prev = null;
        return result;
      };
      ClipperLib2.ClipperBase.prototype.SetDx = function(e) {
        e.Delta.X = e.Top.X - e.Bot.X;
        e.Delta.Y = e.Top.Y - e.Bot.Y;
        if (e.Delta.Y === 0) e.Dx = ClipperLib2.ClipperBase.horizontal;
        else e.Dx = e.Delta.X / e.Delta.Y;
      };
      ClipperLib2.ClipperBase.prototype.InsertLocalMinima = function(newLm) {
        if (this.m_MinimaList === null) {
          this.m_MinimaList = newLm;
        } else if (newLm.Y >= this.m_MinimaList.Y) {
          newLm.Next = this.m_MinimaList;
          this.m_MinimaList = newLm;
        } else {
          var tmpLm = this.m_MinimaList;
          while (tmpLm.Next !== null && newLm.Y < tmpLm.Next.Y)
            tmpLm = tmpLm.Next;
          newLm.Next = tmpLm.Next;
          tmpLm.Next = newLm;
        }
      };
      ClipperLib2.ClipperBase.prototype.PopLocalMinima = function(Y, current) {
        current.v = this.m_CurrentLM;
        if (this.m_CurrentLM !== null && this.m_CurrentLM.Y === Y) {
          this.m_CurrentLM = this.m_CurrentLM.Next;
          return true;
        }
        return false;
      };
      ClipperLib2.ClipperBase.prototype.ReverseHorizontal = function(e) {
        var tmp = e.Top.X;
        e.Top.X = e.Bot.X;
        e.Bot.X = tmp;
        if (ClipperLib2.use_xyz) {
          tmp = e.Top.Z;
          e.Top.Z = e.Bot.Z;
          e.Bot.Z = tmp;
        }
      };
      ClipperLib2.ClipperBase.prototype.Reset = function() {
        this.m_CurrentLM = this.m_MinimaList;
        if (this.m_CurrentLM === null)
          return;
        this.m_Scanbeam = null;
        var lm = this.m_MinimaList;
        while (lm !== null) {
          this.InsertScanbeam(lm.Y);
          var e = lm.LeftBound;
          if (e !== null) {
            e.Curr.X = e.Bot.X;
            e.Curr.Y = e.Bot.Y;
            if (ClipperLib2.use_xyz) e.Curr.Z = e.Bot.Z;
            e.OutIdx = ClipperLib2.ClipperBase.Unassigned;
          }
          e = lm.RightBound;
          if (e !== null) {
            e.Curr.X = e.Bot.X;
            e.Curr.Y = e.Bot.Y;
            if (ClipperLib2.use_xyz) e.Curr.Z = e.Bot.Z;
            e.OutIdx = ClipperLib2.ClipperBase.Unassigned;
          }
          lm = lm.Next;
        }
        this.m_ActiveEdges = null;
      };
      ClipperLib2.ClipperBase.prototype.InsertScanbeam = function(Y) {
        if (this.m_Scanbeam === null) {
          this.m_Scanbeam = new ClipperLib2.Scanbeam();
          this.m_Scanbeam.Next = null;
          this.m_Scanbeam.Y = Y;
        } else if (Y > this.m_Scanbeam.Y) {
          var newSb = new ClipperLib2.Scanbeam();
          newSb.Y = Y;
          newSb.Next = this.m_Scanbeam;
          this.m_Scanbeam = newSb;
        } else {
          var sb2 = this.m_Scanbeam;
          while (sb2.Next !== null && Y <= sb2.Next.Y) {
            sb2 = sb2.Next;
          }
          if (Y === sb2.Y) {
            return;
          }
          var newSb1 = new ClipperLib2.Scanbeam();
          newSb1.Y = Y;
          newSb1.Next = sb2.Next;
          sb2.Next = newSb1;
        }
      };
      ClipperLib2.ClipperBase.prototype.PopScanbeam = function(Y) {
        if (this.m_Scanbeam === null) {
          Y.v = 0;
          return false;
        }
        Y.v = this.m_Scanbeam.Y;
        this.m_Scanbeam = this.m_Scanbeam.Next;
        return true;
      };
      ClipperLib2.ClipperBase.prototype.LocalMinimaPending = function() {
        return this.m_CurrentLM !== null;
      };
      ClipperLib2.ClipperBase.prototype.CreateOutRec = function() {
        var result = new ClipperLib2.OutRec();
        result.Idx = ClipperLib2.ClipperBase.Unassigned;
        result.IsHole = false;
        result.IsOpen = false;
        result.FirstLeft = null;
        result.Pts = null;
        result.BottomPt = null;
        result.PolyNode = null;
        this.m_PolyOuts.push(result);
        result.Idx = this.m_PolyOuts.length - 1;
        return result;
      };
      ClipperLib2.ClipperBase.prototype.DisposeOutRec = function(index) {
        var outRec = this.m_PolyOuts[index];
        outRec.Pts = null;
        outRec = null;
        this.m_PolyOuts[index] = null;
      };
      ClipperLib2.ClipperBase.prototype.UpdateEdgeIntoAEL = function(e) {
        if (e.NextInLML === null) {
          ClipperLib2.Error("UpdateEdgeIntoAEL: invalid call");
        }
        var AelPrev = e.PrevInAEL;
        var AelNext = e.NextInAEL;
        e.NextInLML.OutIdx = e.OutIdx;
        if (AelPrev !== null) {
          AelPrev.NextInAEL = e.NextInLML;
        } else {
          this.m_ActiveEdges = e.NextInLML;
        }
        if (AelNext !== null) {
          AelNext.PrevInAEL = e.NextInLML;
        }
        e.NextInLML.Side = e.Side;
        e.NextInLML.WindDelta = e.WindDelta;
        e.NextInLML.WindCnt = e.WindCnt;
        e.NextInLML.WindCnt2 = e.WindCnt2;
        e = e.NextInLML;
        e.Curr.X = e.Bot.X;
        e.Curr.Y = e.Bot.Y;
        e.PrevInAEL = AelPrev;
        e.NextInAEL = AelNext;
        if (!ClipperLib2.ClipperBase.IsHorizontal(e)) {
          this.InsertScanbeam(e.Top.Y);
        }
        return e;
      };
      ClipperLib2.ClipperBase.prototype.SwapPositionsInAEL = function(edge1, edge2) {
        if (edge1.NextInAEL === edge1.PrevInAEL || edge2.NextInAEL === edge2.PrevInAEL) {
          return;
        }
        if (edge1.NextInAEL === edge2) {
          var next = edge2.NextInAEL;
          if (next !== null) {
            next.PrevInAEL = edge1;
          }
          var prev = edge1.PrevInAEL;
          if (prev !== null) {
            prev.NextInAEL = edge2;
          }
          edge2.PrevInAEL = prev;
          edge2.NextInAEL = edge1;
          edge1.PrevInAEL = edge2;
          edge1.NextInAEL = next;
        } else if (edge2.NextInAEL === edge1) {
          var next1 = edge1.NextInAEL;
          if (next1 !== null) {
            next1.PrevInAEL = edge2;
          }
          var prev1 = edge2.PrevInAEL;
          if (prev1 !== null) {
            prev1.NextInAEL = edge1;
          }
          edge1.PrevInAEL = prev1;
          edge1.NextInAEL = edge2;
          edge2.PrevInAEL = edge1;
          edge2.NextInAEL = next1;
        } else {
          var next2 = edge1.NextInAEL;
          var prev2 = edge1.PrevInAEL;
          edge1.NextInAEL = edge2.NextInAEL;
          if (edge1.NextInAEL !== null) {
            edge1.NextInAEL.PrevInAEL = edge1;
          }
          edge1.PrevInAEL = edge2.PrevInAEL;
          if (edge1.PrevInAEL !== null) {
            edge1.PrevInAEL.NextInAEL = edge1;
          }
          edge2.NextInAEL = next2;
          if (edge2.NextInAEL !== null) {
            edge2.NextInAEL.PrevInAEL = edge2;
          }
          edge2.PrevInAEL = prev2;
          if (edge2.PrevInAEL !== null) {
            edge2.PrevInAEL.NextInAEL = edge2;
          }
        }
        if (edge1.PrevInAEL === null) {
          this.m_ActiveEdges = edge1;
        } else {
          if (edge2.PrevInAEL === null) {
            this.m_ActiveEdges = edge2;
          }
        }
      };
      ClipperLib2.ClipperBase.prototype.DeleteFromAEL = function(e) {
        var AelPrev = e.PrevInAEL;
        var AelNext = e.NextInAEL;
        if (AelPrev === null && AelNext === null && e !== this.m_ActiveEdges) {
          return;
        }
        if (AelPrev !== null) {
          AelPrev.NextInAEL = AelNext;
        } else {
          this.m_ActiveEdges = AelNext;
        }
        if (AelNext !== null) {
          AelNext.PrevInAEL = AelPrev;
        }
        e.NextInAEL = null;
        e.PrevInAEL = null;
      };
      ClipperLib2.Clipper = function(InitOptions) {
        if (typeof InitOptions === "undefined") InitOptions = 0;
        this.m_PolyOuts = null;
        this.m_ClipType = ClipperLib2.ClipType.ctIntersection;
        this.m_Scanbeam = null;
        this.m_Maxima = null;
        this.m_ActiveEdges = null;
        this.m_SortedEdges = null;
        this.m_IntersectList = null;
        this.m_IntersectNodeComparer = null;
        this.m_ExecuteLocked = false;
        this.m_ClipFillType = ClipperLib2.PolyFillType.pftEvenOdd;
        this.m_SubjFillType = ClipperLib2.PolyFillType.pftEvenOdd;
        this.m_Joins = null;
        this.m_GhostJoins = null;
        this.m_UsingPolyTree = false;
        this.ReverseSolution = false;
        this.StrictlySimple = false;
        ClipperLib2.ClipperBase.call(this);
        this.m_Scanbeam = null;
        this.m_Maxima = null;
        this.m_ActiveEdges = null;
        this.m_SortedEdges = null;
        this.m_IntersectList = new Array();
        this.m_IntersectNodeComparer = ClipperLib2.MyIntersectNodeSort.Compare;
        this.m_ExecuteLocked = false;
        this.m_UsingPolyTree = false;
        this.m_PolyOuts = new Array();
        this.m_Joins = new Array();
        this.m_GhostJoins = new Array();
        this.ReverseSolution = (1 & InitOptions) !== 0;
        this.StrictlySimple = (2 & InitOptions) !== 0;
        this.PreserveCollinear = (4 & InitOptions) !== 0;
        if (ClipperLib2.use_xyz) {
          this.ZFillFunction = null;
        }
      };
      ClipperLib2.Clipper.ioReverseSolution = 1;
      ClipperLib2.Clipper.ioStrictlySimple = 2;
      ClipperLib2.Clipper.ioPreserveCollinear = 4;
      ClipperLib2.Clipper.prototype.Clear = function() {
        if (this.m_edges.length === 0)
          return;
        this.DisposeAllPolyPts();
        ClipperLib2.ClipperBase.prototype.Clear.call(this);
      };
      ClipperLib2.Clipper.prototype.InsertMaxima = function(X) {
        var newMax = new ClipperLib2.Maxima();
        newMax.X = X;
        if (this.m_Maxima === null) {
          this.m_Maxima = newMax;
          this.m_Maxima.Next = null;
          this.m_Maxima.Prev = null;
        } else if (X < this.m_Maxima.X) {
          newMax.Next = this.m_Maxima;
          newMax.Prev = null;
          this.m_Maxima = newMax;
        } else {
          var m = this.m_Maxima;
          while (m.Next !== null && X >= m.Next.X) {
            m = m.Next;
          }
          if (X === m.X) {
            return;
          }
          newMax.Next = m.Next;
          newMax.Prev = m;
          if (m.Next !== null) {
            m.Next.Prev = newMax;
          }
          m.Next = newMax;
        }
      };
      ClipperLib2.Clipper.prototype.Execute = function() {
        var a = arguments, alen = a.length, ispolytree = a[1] instanceof ClipperLib2.PolyTree;
        if (alen === 4 && !ispolytree) {
          var clipType = a[0], solution = a[1], subjFillType = a[2], clipFillType = a[3];
          if (this.m_ExecuteLocked)
            return false;
          if (this.m_HasOpenPaths)
            ClipperLib2.Error("Error: PolyTree struct is needed for open path clipping.");
          this.m_ExecuteLocked = true;
          ClipperLib2.Clear(solution);
          this.m_SubjFillType = subjFillType;
          this.m_ClipFillType = clipFillType;
          this.m_ClipType = clipType;
          this.m_UsingPolyTree = false;
          try {
            var succeeded = this.ExecuteInternal();
            if (succeeded) this.BuildResult(solution);
          } finally {
            this.DisposeAllPolyPts();
            this.m_ExecuteLocked = false;
          }
          return succeeded;
        } else if (alen === 4 && ispolytree) {
          var clipType = a[0], polytree = a[1], subjFillType = a[2], clipFillType = a[3];
          if (this.m_ExecuteLocked)
            return false;
          this.m_ExecuteLocked = true;
          this.m_SubjFillType = subjFillType;
          this.m_ClipFillType = clipFillType;
          this.m_ClipType = clipType;
          this.m_UsingPolyTree = true;
          try {
            var succeeded = this.ExecuteInternal();
            if (succeeded) this.BuildResult2(polytree);
          } finally {
            this.DisposeAllPolyPts();
            this.m_ExecuteLocked = false;
          }
          return succeeded;
        } else if (alen === 2 && !ispolytree) {
          var clipType = a[0], solution = a[1];
          return this.Execute(clipType, solution, ClipperLib2.PolyFillType.pftEvenOdd, ClipperLib2.PolyFillType.pftEvenOdd);
        } else if (alen === 2 && ispolytree) {
          var clipType = a[0], polytree = a[1];
          return this.Execute(clipType, polytree, ClipperLib2.PolyFillType.pftEvenOdd, ClipperLib2.PolyFillType.pftEvenOdd);
        }
      };
      ClipperLib2.Clipper.prototype.FixHoleLinkage = function(outRec) {
        if (outRec.FirstLeft === null || outRec.IsHole !== outRec.FirstLeft.IsHole && outRec.FirstLeft.Pts !== null)
          return;
        var orfl = outRec.FirstLeft;
        while (orfl !== null && (orfl.IsHole === outRec.IsHole || orfl.Pts === null))
          orfl = orfl.FirstLeft;
        outRec.FirstLeft = orfl;
      };
      ClipperLib2.Clipper.prototype.ExecuteInternal = function() {
        try {
          this.Reset();
          this.m_SortedEdges = null;
          this.m_Maxima = null;
          var botY = {}, topY = {};
          if (!this.PopScanbeam(botY)) {
            return false;
          }
          this.InsertLocalMinimaIntoAEL(botY.v);
          while (this.PopScanbeam(topY) || this.LocalMinimaPending()) {
            this.ProcessHorizontals();
            this.m_GhostJoins.length = 0;
            if (!this.ProcessIntersections(topY.v)) {
              return false;
            }
            this.ProcessEdgesAtTopOfScanbeam(topY.v);
            botY.v = topY.v;
            this.InsertLocalMinimaIntoAEL(botY.v);
          }
          var outRec, i, ilen;
          for (i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
            outRec = this.m_PolyOuts[i];
            if (outRec.Pts === null || outRec.IsOpen) continue;
            if ((outRec.IsHole ^ this.ReverseSolution) == this.Area$1(outRec) > 0)
              this.ReversePolyPtLinks(outRec.Pts);
          }
          this.JoinCommonEdges();
          for (i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
            outRec = this.m_PolyOuts[i];
            if (outRec.Pts === null)
              continue;
            else if (outRec.IsOpen)
              this.FixupOutPolyline(outRec);
            else
              this.FixupOutPolygon(outRec);
          }
          if (this.StrictlySimple) this.DoSimplePolygons();
          return true;
        } finally {
          this.m_Joins.length = 0;
          this.m_GhostJoins.length = 0;
        }
      };
      ClipperLib2.Clipper.prototype.DisposeAllPolyPts = function() {
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; ++i)
          this.DisposeOutRec(i);
        ClipperLib2.Clear(this.m_PolyOuts);
      };
      ClipperLib2.Clipper.prototype.AddJoin = function(Op1, Op2, OffPt) {
        var j = new ClipperLib2.Join();
        j.OutPt1 = Op1;
        j.OutPt2 = Op2;
        j.OffPt.X = OffPt.X;
        j.OffPt.Y = OffPt.Y;
        if (ClipperLib2.use_xyz) j.OffPt.Z = OffPt.Z;
        this.m_Joins.push(j);
      };
      ClipperLib2.Clipper.prototype.AddGhostJoin = function(Op, OffPt) {
        var j = new ClipperLib2.Join();
        j.OutPt1 = Op;
        j.OffPt.X = OffPt.X;
        j.OffPt.Y = OffPt.Y;
        if (ClipperLib2.use_xyz) j.OffPt.Z = OffPt.Z;
        this.m_GhostJoins.push(j);
      };
      ClipperLib2.Clipper.prototype.SetZ = function(pt2, e1, e2) {
        if (this.ZFillFunction !== null) {
          if (pt2.Z !== 0 || this.ZFillFunction === null) return;
          else if (ClipperLib2.IntPoint.op_Equality(pt2, e1.Bot)) pt2.Z = e1.Bot.Z;
          else if (ClipperLib2.IntPoint.op_Equality(pt2, e1.Top)) pt2.Z = e1.Top.Z;
          else if (ClipperLib2.IntPoint.op_Equality(pt2, e2.Bot)) pt2.Z = e2.Bot.Z;
          else if (ClipperLib2.IntPoint.op_Equality(pt2, e2.Top)) pt2.Z = e2.Top.Z;
          else this.ZFillFunction(e1.Bot, e1.Top, e2.Bot, e2.Top, pt2);
        }
      };
      ClipperLib2.Clipper.prototype.InsertLocalMinimaIntoAEL = function(botY) {
        var lm = {};
        var lb;
        var rb;
        while (this.PopLocalMinima(botY, lm)) {
          lb = lm.v.LeftBound;
          rb = lm.v.RightBound;
          var Op1 = null;
          if (lb === null) {
            this.InsertEdgeIntoAEL(rb, null);
            this.SetWindingCount(rb);
            if (this.IsContributing(rb))
              Op1 = this.AddOutPt(rb, rb.Bot);
          } else if (rb === null) {
            this.InsertEdgeIntoAEL(lb, null);
            this.SetWindingCount(lb);
            if (this.IsContributing(lb))
              Op1 = this.AddOutPt(lb, lb.Bot);
            this.InsertScanbeam(lb.Top.Y);
          } else {
            this.InsertEdgeIntoAEL(lb, null);
            this.InsertEdgeIntoAEL(rb, lb);
            this.SetWindingCount(lb);
            rb.WindCnt = lb.WindCnt;
            rb.WindCnt2 = lb.WindCnt2;
            if (this.IsContributing(lb))
              Op1 = this.AddLocalMinPoly(lb, rb, lb.Bot);
            this.InsertScanbeam(lb.Top.Y);
          }
          if (rb !== null) {
            if (ClipperLib2.ClipperBase.IsHorizontal(rb)) {
              if (rb.NextInLML !== null) {
                this.InsertScanbeam(rb.NextInLML.Top.Y);
              }
              this.AddEdgeToSEL(rb);
            } else {
              this.InsertScanbeam(rb.Top.Y);
            }
          }
          if (lb === null || rb === null) continue;
          if (Op1 !== null && ClipperLib2.ClipperBase.IsHorizontal(rb) && this.m_GhostJoins.length > 0 && rb.WindDelta !== 0) {
            for (var i = 0, ilen = this.m_GhostJoins.length; i < ilen; i++) {
              var j = this.m_GhostJoins[i];
              if (this.HorzSegmentsOverlap(j.OutPt1.Pt.X, j.OffPt.X, rb.Bot.X, rb.Top.X))
                this.AddJoin(j.OutPt1, Op1, j.OffPt);
            }
          }
          if (lb.OutIdx >= 0 && lb.PrevInAEL !== null && lb.PrevInAEL.Curr.X === lb.Bot.X && lb.PrevInAEL.OutIdx >= 0 && ClipperLib2.ClipperBase.SlopesEqual5(lb.PrevInAEL.Curr, lb.PrevInAEL.Top, lb.Curr, lb.Top, this.m_UseFullRange) && lb.WindDelta !== 0 && lb.PrevInAEL.WindDelta !== 0) {
            var Op2 = this.AddOutPt(lb.PrevInAEL, lb.Bot);
            this.AddJoin(Op1, Op2, lb.Top);
          }
          if (lb.NextInAEL !== rb) {
            if (rb.OutIdx >= 0 && rb.PrevInAEL.OutIdx >= 0 && ClipperLib2.ClipperBase.SlopesEqual5(rb.PrevInAEL.Curr, rb.PrevInAEL.Top, rb.Curr, rb.Top, this.m_UseFullRange) && rb.WindDelta !== 0 && rb.PrevInAEL.WindDelta !== 0) {
              var Op2 = this.AddOutPt(rb.PrevInAEL, rb.Bot);
              this.AddJoin(Op1, Op2, rb.Top);
            }
            var e = lb.NextInAEL;
            if (e !== null)
              while (e !== rb) {
                this.IntersectEdges(rb, e, lb.Curr);
                e = e.NextInAEL;
              }
          }
        }
      };
      ClipperLib2.Clipper.prototype.InsertEdgeIntoAEL = function(edge, startEdge) {
        if (this.m_ActiveEdges === null) {
          edge.PrevInAEL = null;
          edge.NextInAEL = null;
          this.m_ActiveEdges = edge;
        } else if (startEdge === null && this.E2InsertsBeforeE1(this.m_ActiveEdges, edge)) {
          edge.PrevInAEL = null;
          edge.NextInAEL = this.m_ActiveEdges;
          this.m_ActiveEdges.PrevInAEL = edge;
          this.m_ActiveEdges = edge;
        } else {
          if (startEdge === null)
            startEdge = this.m_ActiveEdges;
          while (startEdge.NextInAEL !== null && !this.E2InsertsBeforeE1(startEdge.NextInAEL, edge))
            startEdge = startEdge.NextInAEL;
          edge.NextInAEL = startEdge.NextInAEL;
          if (startEdge.NextInAEL !== null)
            startEdge.NextInAEL.PrevInAEL = edge;
          edge.PrevInAEL = startEdge;
          startEdge.NextInAEL = edge;
        }
      };
      ClipperLib2.Clipper.prototype.E2InsertsBeforeE1 = function(e1, e2) {
        if (e2.Curr.X === e1.Curr.X) {
          if (e2.Top.Y > e1.Top.Y)
            return e2.Top.X < ClipperLib2.Clipper.TopX(e1, e2.Top.Y);
          else
            return e1.Top.X > ClipperLib2.Clipper.TopX(e2, e1.Top.Y);
        } else
          return e2.Curr.X < e1.Curr.X;
      };
      ClipperLib2.Clipper.prototype.IsEvenOddFillType = function(edge) {
        if (edge.PolyTyp === ClipperLib2.PolyType.ptSubject)
          return this.m_SubjFillType === ClipperLib2.PolyFillType.pftEvenOdd;
        else
          return this.m_ClipFillType === ClipperLib2.PolyFillType.pftEvenOdd;
      };
      ClipperLib2.Clipper.prototype.IsEvenOddAltFillType = function(edge) {
        if (edge.PolyTyp === ClipperLib2.PolyType.ptSubject)
          return this.m_ClipFillType === ClipperLib2.PolyFillType.pftEvenOdd;
        else
          return this.m_SubjFillType === ClipperLib2.PolyFillType.pftEvenOdd;
      };
      ClipperLib2.Clipper.prototype.IsContributing = function(edge) {
        var pft, pft2;
        if (edge.PolyTyp === ClipperLib2.PolyType.ptSubject) {
          pft = this.m_SubjFillType;
          pft2 = this.m_ClipFillType;
        } else {
          pft = this.m_ClipFillType;
          pft2 = this.m_SubjFillType;
        }
        switch (pft) {
          case ClipperLib2.PolyFillType.pftEvenOdd:
            if (edge.WindDelta === 0 && edge.WindCnt !== 1)
              return false;
            break;
          case ClipperLib2.PolyFillType.pftNonZero:
            if (Math.abs(edge.WindCnt) !== 1)
              return false;
            break;
          case ClipperLib2.PolyFillType.pftPositive:
            if (edge.WindCnt !== 1)
              return false;
            break;
          default:
            if (edge.WindCnt !== -1)
              return false;
            break;
        }
        switch (this.m_ClipType) {
          case ClipperLib2.ClipType.ctIntersection:
            switch (pft2) {
              case ClipperLib2.PolyFillType.pftEvenOdd:
              case ClipperLib2.PolyFillType.pftNonZero:
                return edge.WindCnt2 !== 0;
              case ClipperLib2.PolyFillType.pftPositive:
                return edge.WindCnt2 > 0;
              default:
                return edge.WindCnt2 < 0;
            }
          case ClipperLib2.ClipType.ctUnion:
            switch (pft2) {
              case ClipperLib2.PolyFillType.pftEvenOdd:
              case ClipperLib2.PolyFillType.pftNonZero:
                return edge.WindCnt2 === 0;
              case ClipperLib2.PolyFillType.pftPositive:
                return edge.WindCnt2 <= 0;
              default:
                return edge.WindCnt2 >= 0;
            }
          case ClipperLib2.ClipType.ctDifference:
            if (edge.PolyTyp === ClipperLib2.PolyType.ptSubject)
              switch (pft2) {
                case ClipperLib2.PolyFillType.pftEvenOdd:
                case ClipperLib2.PolyFillType.pftNonZero:
                  return edge.WindCnt2 === 0;
                case ClipperLib2.PolyFillType.pftPositive:
                  return edge.WindCnt2 <= 0;
                default:
                  return edge.WindCnt2 >= 0;
              }
            else
              switch (pft2) {
                case ClipperLib2.PolyFillType.pftEvenOdd:
                case ClipperLib2.PolyFillType.pftNonZero:
                  return edge.WindCnt2 !== 0;
                case ClipperLib2.PolyFillType.pftPositive:
                  return edge.WindCnt2 > 0;
                default:
                  return edge.WindCnt2 < 0;
              }
          case ClipperLib2.ClipType.ctXor:
            if (edge.WindDelta === 0)
              switch (pft2) {
                case ClipperLib2.PolyFillType.pftEvenOdd:
                case ClipperLib2.PolyFillType.pftNonZero:
                  return edge.WindCnt2 === 0;
                case ClipperLib2.PolyFillType.pftPositive:
                  return edge.WindCnt2 <= 0;
                default:
                  return edge.WindCnt2 >= 0;
              }
            else
              return true;
        }
        return true;
      };
      ClipperLib2.Clipper.prototype.SetWindingCount = function(edge) {
        var e = edge.PrevInAEL;
        while (e !== null && (e.PolyTyp !== edge.PolyTyp || e.WindDelta === 0))
          e = e.PrevInAEL;
        if (e === null) {
          var pft = edge.PolyTyp === ClipperLib2.PolyType.ptSubject ? this.m_SubjFillType : this.m_ClipFillType;
          if (edge.WindDelta === 0) {
            edge.WindCnt = pft === ClipperLib2.PolyFillType.pftNegative ? -1 : 1;
          } else {
            edge.WindCnt = edge.WindDelta;
          }
          edge.WindCnt2 = 0;
          e = this.m_ActiveEdges;
        } else if (edge.WindDelta === 0 && this.m_ClipType !== ClipperLib2.ClipType.ctUnion) {
          edge.WindCnt = 1;
          edge.WindCnt2 = e.WindCnt2;
          e = e.NextInAEL;
        } else if (this.IsEvenOddFillType(edge)) {
          if (edge.WindDelta === 0) {
            var Inside = true;
            var e2 = e.PrevInAEL;
            while (e2 !== null) {
              if (e2.PolyTyp === e.PolyTyp && e2.WindDelta !== 0)
                Inside = !Inside;
              e2 = e2.PrevInAEL;
            }
            edge.WindCnt = Inside ? 0 : 1;
          } else {
            edge.WindCnt = edge.WindDelta;
          }
          edge.WindCnt2 = e.WindCnt2;
          e = e.NextInAEL;
        } else {
          if (e.WindCnt * e.WindDelta < 0) {
            if (Math.abs(e.WindCnt) > 1) {
              if (e.WindDelta * edge.WindDelta < 0)
                edge.WindCnt = e.WindCnt;
              else
                edge.WindCnt = e.WindCnt + edge.WindDelta;
            } else
              edge.WindCnt = edge.WindDelta === 0 ? 1 : edge.WindDelta;
          } else {
            if (edge.WindDelta === 0)
              edge.WindCnt = e.WindCnt < 0 ? e.WindCnt - 1 : e.WindCnt + 1;
            else if (e.WindDelta * edge.WindDelta < 0)
              edge.WindCnt = e.WindCnt;
            else
              edge.WindCnt = e.WindCnt + edge.WindDelta;
          }
          edge.WindCnt2 = e.WindCnt2;
          e = e.NextInAEL;
        }
        if (this.IsEvenOddAltFillType(edge)) {
          while (e !== edge) {
            if (e.WindDelta !== 0)
              edge.WindCnt2 = edge.WindCnt2 === 0 ? 1 : 0;
            e = e.NextInAEL;
          }
        } else {
          while (e !== edge) {
            edge.WindCnt2 += e.WindDelta;
            e = e.NextInAEL;
          }
        }
      };
      ClipperLib2.Clipper.prototype.AddEdgeToSEL = function(edge) {
        if (this.m_SortedEdges === null) {
          this.m_SortedEdges = edge;
          edge.PrevInSEL = null;
          edge.NextInSEL = null;
        } else {
          edge.NextInSEL = this.m_SortedEdges;
          edge.PrevInSEL = null;
          this.m_SortedEdges.PrevInSEL = edge;
          this.m_SortedEdges = edge;
        }
      };
      ClipperLib2.Clipper.prototype.PopEdgeFromSEL = function(e) {
        e.v = this.m_SortedEdges;
        if (e.v === null) {
          return false;
        }
        var oldE = e.v;
        this.m_SortedEdges = e.v.NextInSEL;
        if (this.m_SortedEdges !== null) {
          this.m_SortedEdges.PrevInSEL = null;
        }
        oldE.NextInSEL = null;
        oldE.PrevInSEL = null;
        return true;
      };
      ClipperLib2.Clipper.prototype.CopyAELToSEL = function() {
        var e = this.m_ActiveEdges;
        this.m_SortedEdges = e;
        while (e !== null) {
          e.PrevInSEL = e.PrevInAEL;
          e.NextInSEL = e.NextInAEL;
          e = e.NextInAEL;
        }
      };
      ClipperLib2.Clipper.prototype.SwapPositionsInSEL = function(edge1, edge2) {
        if (edge1.NextInSEL === null && edge1.PrevInSEL === null)
          return;
        if (edge2.NextInSEL === null && edge2.PrevInSEL === null)
          return;
        if (edge1.NextInSEL === edge2) {
          var next = edge2.NextInSEL;
          if (next !== null)
            next.PrevInSEL = edge1;
          var prev = edge1.PrevInSEL;
          if (prev !== null)
            prev.NextInSEL = edge2;
          edge2.PrevInSEL = prev;
          edge2.NextInSEL = edge1;
          edge1.PrevInSEL = edge2;
          edge1.NextInSEL = next;
        } else if (edge2.NextInSEL === edge1) {
          var next = edge1.NextInSEL;
          if (next !== null)
            next.PrevInSEL = edge2;
          var prev = edge2.PrevInSEL;
          if (prev !== null)
            prev.NextInSEL = edge1;
          edge1.PrevInSEL = prev;
          edge1.NextInSEL = edge2;
          edge2.PrevInSEL = edge1;
          edge2.NextInSEL = next;
        } else {
          var next = edge1.NextInSEL;
          var prev = edge1.PrevInSEL;
          edge1.NextInSEL = edge2.NextInSEL;
          if (edge1.NextInSEL !== null)
            edge1.NextInSEL.PrevInSEL = edge1;
          edge1.PrevInSEL = edge2.PrevInSEL;
          if (edge1.PrevInSEL !== null)
            edge1.PrevInSEL.NextInSEL = edge1;
          edge2.NextInSEL = next;
          if (edge2.NextInSEL !== null)
            edge2.NextInSEL.PrevInSEL = edge2;
          edge2.PrevInSEL = prev;
          if (edge2.PrevInSEL !== null)
            edge2.PrevInSEL.NextInSEL = edge2;
        }
        if (edge1.PrevInSEL === null)
          this.m_SortedEdges = edge1;
        else if (edge2.PrevInSEL === null)
          this.m_SortedEdges = edge2;
      };
      ClipperLib2.Clipper.prototype.AddLocalMaxPoly = function(e1, e2, pt2) {
        this.AddOutPt(e1, pt2);
        if (e2.WindDelta === 0) this.AddOutPt(e2, pt2);
        if (e1.OutIdx === e2.OutIdx) {
          e1.OutIdx = -1;
          e2.OutIdx = -1;
        } else if (e1.OutIdx < e2.OutIdx)
          this.AppendPolygon(e1, e2);
        else
          this.AppendPolygon(e2, e1);
      };
      ClipperLib2.Clipper.prototype.AddLocalMinPoly = function(e1, e2, pt2) {
        var result;
        var e, prevE;
        if (ClipperLib2.ClipperBase.IsHorizontal(e2) || e1.Dx > e2.Dx) {
          result = this.AddOutPt(e1, pt2);
          e2.OutIdx = e1.OutIdx;
          e1.Side = ClipperLib2.EdgeSide.esLeft;
          e2.Side = ClipperLib2.EdgeSide.esRight;
          e = e1;
          if (e.PrevInAEL === e2)
            prevE = e2.PrevInAEL;
          else
            prevE = e.PrevInAEL;
        } else {
          result = this.AddOutPt(e2, pt2);
          e1.OutIdx = e2.OutIdx;
          e1.Side = ClipperLib2.EdgeSide.esRight;
          e2.Side = ClipperLib2.EdgeSide.esLeft;
          e = e2;
          if (e.PrevInAEL === e1)
            prevE = e1.PrevInAEL;
          else
            prevE = e.PrevInAEL;
        }
        if (prevE !== null && prevE.OutIdx >= 0 && prevE.Top.Y < pt2.Y && e.Top.Y < pt2.Y) {
          var xPrev = ClipperLib2.Clipper.TopX(prevE, pt2.Y);
          var xE = ClipperLib2.Clipper.TopX(e, pt2.Y);
          if (xPrev === xE && e.WindDelta !== 0 && prevE.WindDelta !== 0 && ClipperLib2.ClipperBase.SlopesEqual5(new ClipperLib2.IntPoint2(xPrev, pt2.Y), prevE.Top, new ClipperLib2.IntPoint2(xE, pt2.Y), e.Top, this.m_UseFullRange)) {
            var outPt = this.AddOutPt(prevE, pt2);
            this.AddJoin(result, outPt, e.Top);
          }
        }
        return result;
      };
      ClipperLib2.Clipper.prototype.AddOutPt = function(e, pt2) {
        if (e.OutIdx < 0) {
          var outRec = this.CreateOutRec();
          outRec.IsOpen = e.WindDelta === 0;
          var newOp = new ClipperLib2.OutPt();
          outRec.Pts = newOp;
          newOp.Idx = outRec.Idx;
          newOp.Pt.X = pt2.X;
          newOp.Pt.Y = pt2.Y;
          if (ClipperLib2.use_xyz) newOp.Pt.Z = pt2.Z;
          newOp.Next = newOp;
          newOp.Prev = newOp;
          if (!outRec.IsOpen)
            this.SetHoleState(e, outRec);
          e.OutIdx = outRec.Idx;
          return newOp;
        } else {
          var outRec = this.m_PolyOuts[e.OutIdx];
          var op = outRec.Pts;
          var ToFront = e.Side === ClipperLib2.EdgeSide.esLeft;
          if (ToFront && ClipperLib2.IntPoint.op_Equality(pt2, op.Pt))
            return op;
          else if (!ToFront && ClipperLib2.IntPoint.op_Equality(pt2, op.Prev.Pt))
            return op.Prev;
          var newOp = new ClipperLib2.OutPt();
          newOp.Idx = outRec.Idx;
          newOp.Pt.X = pt2.X;
          newOp.Pt.Y = pt2.Y;
          if (ClipperLib2.use_xyz) newOp.Pt.Z = pt2.Z;
          newOp.Next = op;
          newOp.Prev = op.Prev;
          newOp.Prev.Next = newOp;
          op.Prev = newOp;
          if (ToFront)
            outRec.Pts = newOp;
          return newOp;
        }
      };
      ClipperLib2.Clipper.prototype.GetLastOutPt = function(e) {
        var outRec = this.m_PolyOuts[e.OutIdx];
        if (e.Side === ClipperLib2.EdgeSide.esLeft) {
          return outRec.Pts;
        } else {
          return outRec.Pts.Prev;
        }
      };
      ClipperLib2.Clipper.prototype.SwapPoints = function(pt1, pt2) {
        var tmp = new ClipperLib2.IntPoint1(pt1.Value);
        pt1.Value.X = pt2.Value.X;
        pt1.Value.Y = pt2.Value.Y;
        if (ClipperLib2.use_xyz) pt1.Value.Z = pt2.Value.Z;
        pt2.Value.X = tmp.X;
        pt2.Value.Y = tmp.Y;
        if (ClipperLib2.use_xyz) pt2.Value.Z = tmp.Z;
      };
      ClipperLib2.Clipper.prototype.HorzSegmentsOverlap = function(seg1a, seg1b, seg2a, seg2b) {
        var tmp;
        if (seg1a > seg1b) {
          tmp = seg1a;
          seg1a = seg1b;
          seg1b = tmp;
        }
        if (seg2a > seg2b) {
          tmp = seg2a;
          seg2a = seg2b;
          seg2b = tmp;
        }
        return seg1a < seg2b && seg2a < seg1b;
      };
      ClipperLib2.Clipper.prototype.SetHoleState = function(e, outRec) {
        var e2 = e.PrevInAEL;
        var eTmp = null;
        while (e2 !== null) {
          if (e2.OutIdx >= 0 && e2.WindDelta !== 0) {
            if (eTmp === null)
              eTmp = e2;
            else if (eTmp.OutIdx === e2.OutIdx)
              eTmp = null;
          }
          e2 = e2.PrevInAEL;
        }
        if (eTmp === null) {
          outRec.FirstLeft = null;
          outRec.IsHole = false;
        } else {
          outRec.FirstLeft = this.m_PolyOuts[eTmp.OutIdx];
          outRec.IsHole = !outRec.FirstLeft.IsHole;
        }
      };
      ClipperLib2.Clipper.prototype.GetDx = function(pt1, pt2) {
        if (pt1.Y === pt2.Y)
          return ClipperLib2.ClipperBase.horizontal;
        else
          return (pt2.X - pt1.X) / (pt2.Y - pt1.Y);
      };
      ClipperLib2.Clipper.prototype.FirstIsBottomPt = function(btmPt1, btmPt2) {
        var p = btmPt1.Prev;
        while (ClipperLib2.IntPoint.op_Equality(p.Pt, btmPt1.Pt) && p !== btmPt1)
          p = p.Prev;
        var dx1p = Math.abs(this.GetDx(btmPt1.Pt, p.Pt));
        p = btmPt1.Next;
        while (ClipperLib2.IntPoint.op_Equality(p.Pt, btmPt1.Pt) && p !== btmPt1)
          p = p.Next;
        var dx1n = Math.abs(this.GetDx(btmPt1.Pt, p.Pt));
        p = btmPt2.Prev;
        while (ClipperLib2.IntPoint.op_Equality(p.Pt, btmPt2.Pt) && p !== btmPt2)
          p = p.Prev;
        var dx2p = Math.abs(this.GetDx(btmPt2.Pt, p.Pt));
        p = btmPt2.Next;
        while (ClipperLib2.IntPoint.op_Equality(p.Pt, btmPt2.Pt) && p !== btmPt2)
          p = p.Next;
        var dx2n = Math.abs(this.GetDx(btmPt2.Pt, p.Pt));
        if (Math.max(dx1p, dx1n) === Math.max(dx2p, dx2n) && Math.min(dx1p, dx1n) === Math.min(dx2p, dx2n)) {
          return this.Area(btmPt1) > 0;
        } else {
          return dx1p >= dx2p && dx1p >= dx2n || dx1n >= dx2p && dx1n >= dx2n;
        }
      };
      ClipperLib2.Clipper.prototype.GetBottomPt = function(pp) {
        var dups = null;
        var p = pp.Next;
        while (p !== pp) {
          if (p.Pt.Y > pp.Pt.Y) {
            pp = p;
            dups = null;
          } else if (p.Pt.Y === pp.Pt.Y && p.Pt.X <= pp.Pt.X) {
            if (p.Pt.X < pp.Pt.X) {
              dups = null;
              pp = p;
            } else {
              if (p.Next !== pp && p.Prev !== pp)
                dups = p;
            }
          }
          p = p.Next;
        }
        if (dups !== null) {
          while (dups !== p) {
            if (!this.FirstIsBottomPt(p, dups))
              pp = dups;
            dups = dups.Next;
            while (ClipperLib2.IntPoint.op_Inequality(dups.Pt, pp.Pt))
              dups = dups.Next;
          }
        }
        return pp;
      };
      ClipperLib2.Clipper.prototype.GetLowermostRec = function(outRec1, outRec2) {
        if (outRec1.BottomPt === null)
          outRec1.BottomPt = this.GetBottomPt(outRec1.Pts);
        if (outRec2.BottomPt === null)
          outRec2.BottomPt = this.GetBottomPt(outRec2.Pts);
        var bPt1 = outRec1.BottomPt;
        var bPt2 = outRec2.BottomPt;
        if (bPt1.Pt.Y > bPt2.Pt.Y)
          return outRec1;
        else if (bPt1.Pt.Y < bPt2.Pt.Y)
          return outRec2;
        else if (bPt1.Pt.X < bPt2.Pt.X)
          return outRec1;
        else if (bPt1.Pt.X > bPt2.Pt.X)
          return outRec2;
        else if (bPt1.Next === bPt1)
          return outRec2;
        else if (bPt2.Next === bPt2)
          return outRec1;
        else if (this.FirstIsBottomPt(bPt1, bPt2))
          return outRec1;
        else
          return outRec2;
      };
      ClipperLib2.Clipper.prototype.OutRec1RightOfOutRec2 = function(outRec1, outRec2) {
        do {
          outRec1 = outRec1.FirstLeft;
          if (outRec1 === outRec2)
            return true;
        } while (outRec1 !== null);
        return false;
      };
      ClipperLib2.Clipper.prototype.GetOutRec = function(idx) {
        var outrec = this.m_PolyOuts[idx];
        while (outrec !== this.m_PolyOuts[outrec.Idx])
          outrec = this.m_PolyOuts[outrec.Idx];
        return outrec;
      };
      ClipperLib2.Clipper.prototype.AppendPolygon = function(e1, e2) {
        var outRec1 = this.m_PolyOuts[e1.OutIdx];
        var outRec2 = this.m_PolyOuts[e2.OutIdx];
        var holeStateRec;
        if (this.OutRec1RightOfOutRec2(outRec1, outRec2))
          holeStateRec = outRec2;
        else if (this.OutRec1RightOfOutRec2(outRec2, outRec1))
          holeStateRec = outRec1;
        else
          holeStateRec = this.GetLowermostRec(outRec1, outRec2);
        var p1_lft = outRec1.Pts;
        var p1_rt = p1_lft.Prev;
        var p2_lft = outRec2.Pts;
        var p2_rt = p2_lft.Prev;
        if (e1.Side === ClipperLib2.EdgeSide.esLeft) {
          if (e2.Side === ClipperLib2.EdgeSide.esLeft) {
            this.ReversePolyPtLinks(p2_lft);
            p2_lft.Next = p1_lft;
            p1_lft.Prev = p2_lft;
            p1_rt.Next = p2_rt;
            p2_rt.Prev = p1_rt;
            outRec1.Pts = p2_rt;
          } else {
            p2_rt.Next = p1_lft;
            p1_lft.Prev = p2_rt;
            p2_lft.Prev = p1_rt;
            p1_rt.Next = p2_lft;
            outRec1.Pts = p2_lft;
          }
        } else {
          if (e2.Side === ClipperLib2.EdgeSide.esRight) {
            this.ReversePolyPtLinks(p2_lft);
            p1_rt.Next = p2_rt;
            p2_rt.Prev = p1_rt;
            p2_lft.Next = p1_lft;
            p1_lft.Prev = p2_lft;
          } else {
            p1_rt.Next = p2_lft;
            p2_lft.Prev = p1_rt;
            p1_lft.Prev = p2_rt;
            p2_rt.Next = p1_lft;
          }
        }
        outRec1.BottomPt = null;
        if (holeStateRec === outRec2) {
          if (outRec2.FirstLeft !== outRec1)
            outRec1.FirstLeft = outRec2.FirstLeft;
          outRec1.IsHole = outRec2.IsHole;
        }
        outRec2.Pts = null;
        outRec2.BottomPt = null;
        outRec2.FirstLeft = outRec1;
        var OKIdx = e1.OutIdx;
        var ObsoleteIdx = e2.OutIdx;
        e1.OutIdx = -1;
        e2.OutIdx = -1;
        var e = this.m_ActiveEdges;
        while (e !== null) {
          if (e.OutIdx === ObsoleteIdx) {
            e.OutIdx = OKIdx;
            e.Side = e1.Side;
            break;
          }
          e = e.NextInAEL;
        }
        outRec2.Idx = outRec1.Idx;
      };
      ClipperLib2.Clipper.prototype.ReversePolyPtLinks = function(pp) {
        if (pp === null)
          return;
        var pp1;
        var pp2;
        pp1 = pp;
        do {
          pp2 = pp1.Next;
          pp1.Next = pp1.Prev;
          pp1.Prev = pp2;
          pp1 = pp2;
        } while (pp1 !== pp);
      };
      ClipperLib2.Clipper.SwapSides = function(edge1, edge2) {
        var side = edge1.Side;
        edge1.Side = edge2.Side;
        edge2.Side = side;
      };
      ClipperLib2.Clipper.SwapPolyIndexes = function(edge1, edge2) {
        var outIdx = edge1.OutIdx;
        edge1.OutIdx = edge2.OutIdx;
        edge2.OutIdx = outIdx;
      };
      ClipperLib2.Clipper.prototype.IntersectEdges = function(e1, e2, pt2) {
        var e1Contributing = e1.OutIdx >= 0;
        var e2Contributing = e2.OutIdx >= 0;
        if (ClipperLib2.use_xyz)
          this.SetZ(pt2, e1, e2);
        if (ClipperLib2.use_lines) {
          if (e1.WindDelta === 0 || e2.WindDelta === 0) {
            if (e1.WindDelta === 0 && e2.WindDelta === 0) return;
            else if (e1.PolyTyp === e2.PolyTyp && e1.WindDelta !== e2.WindDelta && this.m_ClipType === ClipperLib2.ClipType.ctUnion) {
              if (e1.WindDelta === 0) {
                if (e2Contributing) {
                  this.AddOutPt(e1, pt2);
                  if (e1Contributing)
                    e1.OutIdx = -1;
                }
              } else {
                if (e1Contributing) {
                  this.AddOutPt(e2, pt2);
                  if (e2Contributing)
                    e2.OutIdx = -1;
                }
              }
            } else if (e1.PolyTyp !== e2.PolyTyp) {
              if (e1.WindDelta === 0 && Math.abs(e2.WindCnt) === 1 && (this.m_ClipType !== ClipperLib2.ClipType.ctUnion || e2.WindCnt2 === 0)) {
                this.AddOutPt(e1, pt2);
                if (e1Contributing)
                  e1.OutIdx = -1;
              } else if (e2.WindDelta === 0 && Math.abs(e1.WindCnt) === 1 && (this.m_ClipType !== ClipperLib2.ClipType.ctUnion || e1.WindCnt2 === 0)) {
                this.AddOutPt(e2, pt2);
                if (e2Contributing)
                  e2.OutIdx = -1;
              }
            }
            return;
          }
        }
        if (e1.PolyTyp === e2.PolyTyp) {
          if (this.IsEvenOddFillType(e1)) {
            var oldE1WindCnt = e1.WindCnt;
            e1.WindCnt = e2.WindCnt;
            e2.WindCnt = oldE1WindCnt;
          } else {
            if (e1.WindCnt + e2.WindDelta === 0)
              e1.WindCnt = -e1.WindCnt;
            else
              e1.WindCnt += e2.WindDelta;
            if (e2.WindCnt - e1.WindDelta === 0)
              e2.WindCnt = -e2.WindCnt;
            else
              e2.WindCnt -= e1.WindDelta;
          }
        } else {
          if (!this.IsEvenOddFillType(e2))
            e1.WindCnt2 += e2.WindDelta;
          else
            e1.WindCnt2 = e1.WindCnt2 === 0 ? 1 : 0;
          if (!this.IsEvenOddFillType(e1))
            e2.WindCnt2 -= e1.WindDelta;
          else
            e2.WindCnt2 = e2.WindCnt2 === 0 ? 1 : 0;
        }
        var e1FillType, e2FillType, e1FillType2, e2FillType2;
        if (e1.PolyTyp === ClipperLib2.PolyType.ptSubject) {
          e1FillType = this.m_SubjFillType;
          e1FillType2 = this.m_ClipFillType;
        } else {
          e1FillType = this.m_ClipFillType;
          e1FillType2 = this.m_SubjFillType;
        }
        if (e2.PolyTyp === ClipperLib2.PolyType.ptSubject) {
          e2FillType = this.m_SubjFillType;
          e2FillType2 = this.m_ClipFillType;
        } else {
          e2FillType = this.m_ClipFillType;
          e2FillType2 = this.m_SubjFillType;
        }
        var e1Wc, e2Wc;
        switch (e1FillType) {
          case ClipperLib2.PolyFillType.pftPositive:
            e1Wc = e1.WindCnt;
            break;
          case ClipperLib2.PolyFillType.pftNegative:
            e1Wc = -e1.WindCnt;
            break;
          default:
            e1Wc = Math.abs(e1.WindCnt);
            break;
        }
        switch (e2FillType) {
          case ClipperLib2.PolyFillType.pftPositive:
            e2Wc = e2.WindCnt;
            break;
          case ClipperLib2.PolyFillType.pftNegative:
            e2Wc = -e2.WindCnt;
            break;
          default:
            e2Wc = Math.abs(e2.WindCnt);
            break;
        }
        if (e1Contributing && e2Contributing) {
          if (e1Wc !== 0 && e1Wc !== 1 || e2Wc !== 0 && e2Wc !== 1 || e1.PolyTyp !== e2.PolyTyp && this.m_ClipType !== ClipperLib2.ClipType.ctXor) {
            this.AddLocalMaxPoly(e1, e2, pt2);
          } else {
            this.AddOutPt(e1, pt2);
            this.AddOutPt(e2, pt2);
            ClipperLib2.Clipper.SwapSides(e1, e2);
            ClipperLib2.Clipper.SwapPolyIndexes(e1, e2);
          }
        } else if (e1Contributing) {
          if (e2Wc === 0 || e2Wc === 1) {
            this.AddOutPt(e1, pt2);
            ClipperLib2.Clipper.SwapSides(e1, e2);
            ClipperLib2.Clipper.SwapPolyIndexes(e1, e2);
          }
        } else if (e2Contributing) {
          if (e1Wc === 0 || e1Wc === 1) {
            this.AddOutPt(e2, pt2);
            ClipperLib2.Clipper.SwapSides(e1, e2);
            ClipperLib2.Clipper.SwapPolyIndexes(e1, e2);
          }
        } else if ((e1Wc === 0 || e1Wc === 1) && (e2Wc === 0 || e2Wc === 1)) {
          var e1Wc2, e2Wc2;
          switch (e1FillType2) {
            case ClipperLib2.PolyFillType.pftPositive:
              e1Wc2 = e1.WindCnt2;
              break;
            case ClipperLib2.PolyFillType.pftNegative:
              e1Wc2 = -e1.WindCnt2;
              break;
            default:
              e1Wc2 = Math.abs(e1.WindCnt2);
              break;
          }
          switch (e2FillType2) {
            case ClipperLib2.PolyFillType.pftPositive:
              e2Wc2 = e2.WindCnt2;
              break;
            case ClipperLib2.PolyFillType.pftNegative:
              e2Wc2 = -e2.WindCnt2;
              break;
            default:
              e2Wc2 = Math.abs(e2.WindCnt2);
              break;
          }
          if (e1.PolyTyp !== e2.PolyTyp) {
            this.AddLocalMinPoly(e1, e2, pt2);
          } else if (e1Wc === 1 && e2Wc === 1)
            switch (this.m_ClipType) {
              case ClipperLib2.ClipType.ctIntersection:
                if (e1Wc2 > 0 && e2Wc2 > 0)
                  this.AddLocalMinPoly(e1, e2, pt2);
                break;
              case ClipperLib2.ClipType.ctUnion:
                if (e1Wc2 <= 0 && e2Wc2 <= 0)
                  this.AddLocalMinPoly(e1, e2, pt2);
                break;
              case ClipperLib2.ClipType.ctDifference:
                if (e1.PolyTyp === ClipperLib2.PolyType.ptClip && e1Wc2 > 0 && e2Wc2 > 0 || e1.PolyTyp === ClipperLib2.PolyType.ptSubject && e1Wc2 <= 0 && e2Wc2 <= 0)
                  this.AddLocalMinPoly(e1, e2, pt2);
                break;
              case ClipperLib2.ClipType.ctXor:
                this.AddLocalMinPoly(e1, e2, pt2);
                break;
            }
          else
            ClipperLib2.Clipper.SwapSides(e1, e2);
        }
      };
      ClipperLib2.Clipper.prototype.DeleteFromSEL = function(e) {
        var SelPrev = e.PrevInSEL;
        var SelNext = e.NextInSEL;
        if (SelPrev === null && SelNext === null && e !== this.m_SortedEdges)
          return;
        if (SelPrev !== null)
          SelPrev.NextInSEL = SelNext;
        else
          this.m_SortedEdges = SelNext;
        if (SelNext !== null)
          SelNext.PrevInSEL = SelPrev;
        e.NextInSEL = null;
        e.PrevInSEL = null;
      };
      ClipperLib2.Clipper.prototype.ProcessHorizontals = function() {
        var horzEdge = {};
        while (this.PopEdgeFromSEL(horzEdge)) {
          this.ProcessHorizontal(horzEdge.v);
        }
      };
      ClipperLib2.Clipper.prototype.GetHorzDirection = function(HorzEdge, $var) {
        if (HorzEdge.Bot.X < HorzEdge.Top.X) {
          $var.Left = HorzEdge.Bot.X;
          $var.Right = HorzEdge.Top.X;
          $var.Dir = ClipperLib2.Direction.dLeftToRight;
        } else {
          $var.Left = HorzEdge.Top.X;
          $var.Right = HorzEdge.Bot.X;
          $var.Dir = ClipperLib2.Direction.dRightToLeft;
        }
      };
      ClipperLib2.Clipper.prototype.ProcessHorizontal = function(horzEdge) {
        var $var = {
          Dir: null,
          Left: null,
          Right: null
        };
        this.GetHorzDirection(horzEdge, $var);
        var dir = $var.Dir;
        var horzLeft = $var.Left;
        var horzRight = $var.Right;
        var IsOpen = horzEdge.WindDelta === 0;
        var eLastHorz = horzEdge, eMaxPair = null;
        while (eLastHorz.NextInLML !== null && ClipperLib2.ClipperBase.IsHorizontal(eLastHorz.NextInLML))
          eLastHorz = eLastHorz.NextInLML;
        if (eLastHorz.NextInLML === null)
          eMaxPair = this.GetMaximaPair(eLastHorz);
        var currMax = this.m_Maxima;
        if (currMax !== null) {
          if (dir === ClipperLib2.Direction.dLeftToRight) {
            while (currMax !== null && currMax.X <= horzEdge.Bot.X) {
              currMax = currMax.Next;
            }
            if (currMax !== null && currMax.X >= eLastHorz.Top.X) {
              currMax = null;
            }
          } else {
            while (currMax.Next !== null && currMax.Next.X < horzEdge.Bot.X) {
              currMax = currMax.Next;
            }
            if (currMax.X <= eLastHorz.Top.X) {
              currMax = null;
            }
          }
        }
        var op1 = null;
        for (; ; ) {
          var IsLastHorz = horzEdge === eLastHorz;
          var e = this.GetNextInAEL(horzEdge, dir);
          while (e !== null) {
            if (currMax !== null) {
              if (dir === ClipperLib2.Direction.dLeftToRight) {
                while (currMax !== null && currMax.X < e.Curr.X) {
                  if (horzEdge.OutIdx >= 0 && !IsOpen) {
                    this.AddOutPt(horzEdge, new ClipperLib2.IntPoint2(currMax.X, horzEdge.Bot.Y));
                  }
                  currMax = currMax.Next;
                }
              } else {
                while (currMax !== null && currMax.X > e.Curr.X) {
                  if (horzEdge.OutIdx >= 0 && !IsOpen) {
                    this.AddOutPt(horzEdge, new ClipperLib2.IntPoint2(currMax.X, horzEdge.Bot.Y));
                  }
                  currMax = currMax.Prev;
                }
              }
            }
            if (dir === ClipperLib2.Direction.dLeftToRight && e.Curr.X > horzRight || dir === ClipperLib2.Direction.dRightToLeft && e.Curr.X < horzLeft) {
              break;
            }
            if (e.Curr.X === horzEdge.Top.X && horzEdge.NextInLML !== null && e.Dx < horzEdge.NextInLML.Dx)
              break;
            if (horzEdge.OutIdx >= 0 && !IsOpen) {
              if (ClipperLib2.use_xyz) {
                if (dir === ClipperLib2.Direction.dLeftToRight)
                  this.SetZ(e.Curr, horzEdge, e);
                else this.SetZ(e.Curr, e, horzEdge);
              }
              op1 = this.AddOutPt(horzEdge, e.Curr);
              var eNextHorz = this.m_SortedEdges;
              while (eNextHorz !== null) {
                if (eNextHorz.OutIdx >= 0 && this.HorzSegmentsOverlap(horzEdge.Bot.X, horzEdge.Top.X, eNextHorz.Bot.X, eNextHorz.Top.X)) {
                  var op2 = this.GetLastOutPt(eNextHorz);
                  this.AddJoin(op2, op1, eNextHorz.Top);
                }
                eNextHorz = eNextHorz.NextInSEL;
              }
              this.AddGhostJoin(op1, horzEdge.Bot);
            }
            if (e === eMaxPair && IsLastHorz) {
              if (horzEdge.OutIdx >= 0) {
                this.AddLocalMaxPoly(horzEdge, eMaxPair, horzEdge.Top);
              }
              this.DeleteFromAEL(horzEdge);
              this.DeleteFromAEL(eMaxPair);
              return;
            }
            if (dir === ClipperLib2.Direction.dLeftToRight) {
              var Pt = new ClipperLib2.IntPoint2(e.Curr.X, horzEdge.Curr.Y);
              this.IntersectEdges(horzEdge, e, Pt);
            } else {
              var Pt = new ClipperLib2.IntPoint2(e.Curr.X, horzEdge.Curr.Y);
              this.IntersectEdges(e, horzEdge, Pt);
            }
            var eNext = this.GetNextInAEL(e, dir);
            this.SwapPositionsInAEL(horzEdge, e);
            e = eNext;
          }
          if (horzEdge.NextInLML === null || !ClipperLib2.ClipperBase.IsHorizontal(horzEdge.NextInLML)) {
            break;
          }
          horzEdge = this.UpdateEdgeIntoAEL(horzEdge);
          if (horzEdge.OutIdx >= 0) {
            this.AddOutPt(horzEdge, horzEdge.Bot);
          }
          $var = {
            Dir: dir,
            Left: horzLeft,
            Right: horzRight
          };
          this.GetHorzDirection(horzEdge, $var);
          dir = $var.Dir;
          horzLeft = $var.Left;
          horzRight = $var.Right;
        }
        if (horzEdge.OutIdx >= 0 && op1 === null) {
          op1 = this.GetLastOutPt(horzEdge);
          var eNextHorz = this.m_SortedEdges;
          while (eNextHorz !== null) {
            if (eNextHorz.OutIdx >= 0 && this.HorzSegmentsOverlap(horzEdge.Bot.X, horzEdge.Top.X, eNextHorz.Bot.X, eNextHorz.Top.X)) {
              var op2 = this.GetLastOutPt(eNextHorz);
              this.AddJoin(op2, op1, eNextHorz.Top);
            }
            eNextHorz = eNextHorz.NextInSEL;
          }
          this.AddGhostJoin(op1, horzEdge.Top);
        }
        if (horzEdge.NextInLML !== null) {
          if (horzEdge.OutIdx >= 0) {
            op1 = this.AddOutPt(horzEdge, horzEdge.Top);
            horzEdge = this.UpdateEdgeIntoAEL(horzEdge);
            if (horzEdge.WindDelta === 0) {
              return;
            }
            var ePrev = horzEdge.PrevInAEL;
            var eNext = horzEdge.NextInAEL;
            if (ePrev !== null && ePrev.Curr.X === horzEdge.Bot.X && ePrev.Curr.Y === horzEdge.Bot.Y && ePrev.WindDelta === 0 && (ePrev.OutIdx >= 0 && ePrev.Curr.Y > ePrev.Top.Y && ClipperLib2.ClipperBase.SlopesEqual3(horzEdge, ePrev, this.m_UseFullRange))) {
              var op2 = this.AddOutPt(ePrev, horzEdge.Bot);
              this.AddJoin(op1, op2, horzEdge.Top);
            } else if (eNext !== null && eNext.Curr.X === horzEdge.Bot.X && eNext.Curr.Y === horzEdge.Bot.Y && eNext.WindDelta !== 0 && eNext.OutIdx >= 0 && eNext.Curr.Y > eNext.Top.Y && ClipperLib2.ClipperBase.SlopesEqual3(horzEdge, eNext, this.m_UseFullRange)) {
              var op2 = this.AddOutPt(eNext, horzEdge.Bot);
              this.AddJoin(op1, op2, horzEdge.Top);
            }
          } else {
            horzEdge = this.UpdateEdgeIntoAEL(horzEdge);
          }
        } else {
          if (horzEdge.OutIdx >= 0) {
            this.AddOutPt(horzEdge, horzEdge.Top);
          }
          this.DeleteFromAEL(horzEdge);
        }
      };
      ClipperLib2.Clipper.prototype.GetNextInAEL = function(e, Direction) {
        return Direction === ClipperLib2.Direction.dLeftToRight ? e.NextInAEL : e.PrevInAEL;
      };
      ClipperLib2.Clipper.prototype.IsMinima = function(e) {
        return e !== null && e.Prev.NextInLML !== e && e.Next.NextInLML !== e;
      };
      ClipperLib2.Clipper.prototype.IsMaxima = function(e, Y) {
        return e !== null && e.Top.Y === Y && e.NextInLML === null;
      };
      ClipperLib2.Clipper.prototype.IsIntermediate = function(e, Y) {
        return e.Top.Y === Y && e.NextInLML !== null;
      };
      ClipperLib2.Clipper.prototype.GetMaximaPair = function(e) {
        if (ClipperLib2.IntPoint.op_Equality(e.Next.Top, e.Top) && e.Next.NextInLML === null) {
          return e.Next;
        } else {
          if (ClipperLib2.IntPoint.op_Equality(e.Prev.Top, e.Top) && e.Prev.NextInLML === null) {
            return e.Prev;
          } else {
            return null;
          }
        }
      };
      ClipperLib2.Clipper.prototype.GetMaximaPairEx = function(e) {
        var result = this.GetMaximaPair(e);
        if (result === null || result.OutIdx === ClipperLib2.ClipperBase.Skip || result.NextInAEL === result.PrevInAEL && !ClipperLib2.ClipperBase.IsHorizontal(result)) {
          return null;
        }
        return result;
      };
      ClipperLib2.Clipper.prototype.ProcessIntersections = function(topY) {
        if (this.m_ActiveEdges === null)
          return true;
        try {
          this.BuildIntersectList(topY);
          if (this.m_IntersectList.length === 0)
            return true;
          if (this.m_IntersectList.length === 1 || this.FixupIntersectionOrder())
            this.ProcessIntersectList();
          else
            return false;
        } catch ($$e2) {
          this.m_SortedEdges = null;
          this.m_IntersectList.length = 0;
          ClipperLib2.Error("ProcessIntersections error");
        }
        this.m_SortedEdges = null;
        return true;
      };
      ClipperLib2.Clipper.prototype.BuildIntersectList = function(topY) {
        if (this.m_ActiveEdges === null)
          return;
        var e = this.m_ActiveEdges;
        this.m_SortedEdges = e;
        while (e !== null) {
          e.PrevInSEL = e.PrevInAEL;
          e.NextInSEL = e.NextInAEL;
          e.Curr.X = ClipperLib2.Clipper.TopX(e, topY);
          e = e.NextInAEL;
        }
        var isModified = true;
        while (isModified && this.m_SortedEdges !== null) {
          isModified = false;
          e = this.m_SortedEdges;
          while (e.NextInSEL !== null) {
            var eNext = e.NextInSEL;
            var pt2 = new ClipperLib2.IntPoint0();
            if (e.Curr.X > eNext.Curr.X) {
              this.IntersectPoint(e, eNext, pt2);
              if (pt2.Y < topY) {
                pt2 = new ClipperLib2.IntPoint2(ClipperLib2.Clipper.TopX(e, topY), topY);
              }
              var newNode = new ClipperLib2.IntersectNode();
              newNode.Edge1 = e;
              newNode.Edge2 = eNext;
              newNode.Pt.X = pt2.X;
              newNode.Pt.Y = pt2.Y;
              if (ClipperLib2.use_xyz) newNode.Pt.Z = pt2.Z;
              this.m_IntersectList.push(newNode);
              this.SwapPositionsInSEL(e, eNext);
              isModified = true;
            } else
              e = eNext;
          }
          if (e.PrevInSEL !== null)
            e.PrevInSEL.NextInSEL = null;
          else
            break;
        }
        this.m_SortedEdges = null;
      };
      ClipperLib2.Clipper.prototype.EdgesAdjacent = function(inode) {
        return inode.Edge1.NextInSEL === inode.Edge2 || inode.Edge1.PrevInSEL === inode.Edge2;
      };
      ClipperLib2.Clipper.IntersectNodeSort = function(node1, node2) {
        return node2.Pt.Y - node1.Pt.Y;
      };
      ClipperLib2.Clipper.prototype.FixupIntersectionOrder = function() {
        this.m_IntersectList.sort(this.m_IntersectNodeComparer);
        this.CopyAELToSEL();
        var cnt = this.m_IntersectList.length;
        for (var i = 0; i < cnt; i++) {
          if (!this.EdgesAdjacent(this.m_IntersectList[i])) {
            var j = i + 1;
            while (j < cnt && !this.EdgesAdjacent(this.m_IntersectList[j]))
              j++;
            if (j === cnt)
              return false;
            var tmp = this.m_IntersectList[i];
            this.m_IntersectList[i] = this.m_IntersectList[j];
            this.m_IntersectList[j] = tmp;
          }
          this.SwapPositionsInSEL(this.m_IntersectList[i].Edge1, this.m_IntersectList[i].Edge2);
        }
        return true;
      };
      ClipperLib2.Clipper.prototype.ProcessIntersectList = function() {
        for (var i = 0, ilen = this.m_IntersectList.length; i < ilen; i++) {
          var iNode = this.m_IntersectList[i];
          this.IntersectEdges(iNode.Edge1, iNode.Edge2, iNode.Pt);
          this.SwapPositionsInAEL(iNode.Edge1, iNode.Edge2);
        }
        this.m_IntersectList.length = 0;
      };
      var R1 = function(a) {
        return a < 0 ? Math.ceil(a - 0.5) : Math.round(a);
      };
      var R2 = function(a) {
        return a < 0 ? Math.ceil(a - 0.5) : Math.floor(a + 0.5);
      };
      var R3 = function(a) {
        return a < 0 ? -Math.round(Math.abs(a)) : Math.round(a);
      };
      var R4 = function(a) {
        if (a < 0) {
          a -= 0.5;
          return a < -2147483648 ? Math.ceil(a) : a | 0;
        } else {
          a += 0.5;
          return a > 2147483647 ? Math.floor(a) : a | 0;
        }
      };
      if (browser.msie) ClipperLib2.Clipper.Round = R1;
      else if (browser.chromium) ClipperLib2.Clipper.Round = R3;
      else if (browser.safari) ClipperLib2.Clipper.Round = R4;
      else ClipperLib2.Clipper.Round = R2;
      ClipperLib2.Clipper.TopX = function(edge, currentY) {
        if (currentY === edge.Top.Y)
          return edge.Top.X;
        return edge.Bot.X + ClipperLib2.Clipper.Round(edge.Dx * (currentY - edge.Bot.Y));
      };
      ClipperLib2.Clipper.prototype.IntersectPoint = function(edge1, edge2, ip) {
        ip.X = 0;
        ip.Y = 0;
        var b1, b2;
        if (edge1.Dx === edge2.Dx) {
          ip.Y = edge1.Curr.Y;
          ip.X = ClipperLib2.Clipper.TopX(edge1, ip.Y);
          return;
        }
        if (edge1.Delta.X === 0) {
          ip.X = edge1.Bot.X;
          if (ClipperLib2.ClipperBase.IsHorizontal(edge2)) {
            ip.Y = edge2.Bot.Y;
          } else {
            b2 = edge2.Bot.Y - edge2.Bot.X / edge2.Dx;
            ip.Y = ClipperLib2.Clipper.Round(ip.X / edge2.Dx + b2);
          }
        } else if (edge2.Delta.X === 0) {
          ip.X = edge2.Bot.X;
          if (ClipperLib2.ClipperBase.IsHorizontal(edge1)) {
            ip.Y = edge1.Bot.Y;
          } else {
            b1 = edge1.Bot.Y - edge1.Bot.X / edge1.Dx;
            ip.Y = ClipperLib2.Clipper.Round(ip.X / edge1.Dx + b1);
          }
        } else {
          b1 = edge1.Bot.X - edge1.Bot.Y * edge1.Dx;
          b2 = edge2.Bot.X - edge2.Bot.Y * edge2.Dx;
          var q = (b2 - b1) / (edge1.Dx - edge2.Dx);
          ip.Y = ClipperLib2.Clipper.Round(q);
          if (Math.abs(edge1.Dx) < Math.abs(edge2.Dx))
            ip.X = ClipperLib2.Clipper.Round(edge1.Dx * q + b1);
          else
            ip.X = ClipperLib2.Clipper.Round(edge2.Dx * q + b2);
        }
        if (ip.Y < edge1.Top.Y || ip.Y < edge2.Top.Y) {
          if (edge1.Top.Y > edge2.Top.Y) {
            ip.Y = edge1.Top.Y;
            ip.X = ClipperLib2.Clipper.TopX(edge2, edge1.Top.Y);
            return ip.X < edge1.Top.X;
          } else
            ip.Y = edge2.Top.Y;
          if (Math.abs(edge1.Dx) < Math.abs(edge2.Dx))
            ip.X = ClipperLib2.Clipper.TopX(edge1, ip.Y);
          else
            ip.X = ClipperLib2.Clipper.TopX(edge2, ip.Y);
        }
        if (ip.Y > edge1.Curr.Y) {
          ip.Y = edge1.Curr.Y;
          if (Math.abs(edge1.Dx) > Math.abs(edge2.Dx))
            ip.X = ClipperLib2.Clipper.TopX(edge2, ip.Y);
          else
            ip.X = ClipperLib2.Clipper.TopX(edge1, ip.Y);
        }
      };
      ClipperLib2.Clipper.prototype.ProcessEdgesAtTopOfScanbeam = function(topY) {
        var e = this.m_ActiveEdges;
        while (e !== null) {
          var IsMaximaEdge = this.IsMaxima(e, topY);
          if (IsMaximaEdge) {
            var eMaxPair = this.GetMaximaPairEx(e);
            IsMaximaEdge = eMaxPair === null || !ClipperLib2.ClipperBase.IsHorizontal(eMaxPair);
          }
          if (IsMaximaEdge) {
            if (this.StrictlySimple) {
              this.InsertMaxima(e.Top.X);
            }
            var ePrev = e.PrevInAEL;
            this.DoMaxima(e);
            if (ePrev === null)
              e = this.m_ActiveEdges;
            else
              e = ePrev.NextInAEL;
          } else {
            if (this.IsIntermediate(e, topY) && ClipperLib2.ClipperBase.IsHorizontal(e.NextInLML)) {
              e = this.UpdateEdgeIntoAEL(e);
              if (e.OutIdx >= 0)
                this.AddOutPt(e, e.Bot);
              this.AddEdgeToSEL(e);
            } else {
              e.Curr.X = ClipperLib2.Clipper.TopX(e, topY);
              e.Curr.Y = topY;
            }
            if (ClipperLib2.use_xyz) {
              if (e.Top.Y === topY) e.Curr.Z = e.Top.Z;
              else if (e.Bot.Y === topY) e.Curr.Z = e.Bot.Z;
              else e.Curr.Z = 0;
            }
            if (this.StrictlySimple) {
              var ePrev = e.PrevInAEL;
              if (e.OutIdx >= 0 && e.WindDelta !== 0 && ePrev !== null && ePrev.OutIdx >= 0 && ePrev.Curr.X === e.Curr.X && ePrev.WindDelta !== 0) {
                var ip = new ClipperLib2.IntPoint1(e.Curr);
                if (ClipperLib2.use_xyz) {
                  this.SetZ(ip, ePrev, e);
                }
                var op = this.AddOutPt(ePrev, ip);
                var op2 = this.AddOutPt(e, ip);
                this.AddJoin(op, op2, ip);
              }
            }
            e = e.NextInAEL;
          }
        }
        this.ProcessHorizontals();
        this.m_Maxima = null;
        e = this.m_ActiveEdges;
        while (e !== null) {
          if (this.IsIntermediate(e, topY)) {
            var op = null;
            if (e.OutIdx >= 0)
              op = this.AddOutPt(e, e.Top);
            e = this.UpdateEdgeIntoAEL(e);
            var ePrev = e.PrevInAEL;
            var eNext = e.NextInAEL;
            if (ePrev !== null && ePrev.Curr.X === e.Bot.X && ePrev.Curr.Y === e.Bot.Y && op !== null && ePrev.OutIdx >= 0 && ePrev.Curr.Y === ePrev.Top.Y && ClipperLib2.ClipperBase.SlopesEqual5(e.Curr, e.Top, ePrev.Curr, ePrev.Top, this.m_UseFullRange) && e.WindDelta !== 0 && ePrev.WindDelta !== 0) {
              var op2 = this.AddOutPt(ePrev2, e.Bot);
              this.AddJoin(op, op2, e.Top);
            } else if (eNext !== null && eNext.Curr.X === e.Bot.X && eNext.Curr.Y === e.Bot.Y && op !== null && eNext.OutIdx >= 0 && eNext.Curr.Y === eNext.Top.Y && ClipperLib2.ClipperBase.SlopesEqual5(e.Curr, e.Top, eNext.Curr, eNext.Top, this.m_UseFullRange) && e.WindDelta !== 0 && eNext.WindDelta !== 0) {
              var op2 = this.AddOutPt(eNext, e.Bot);
              this.AddJoin(op, op2, e.Top);
            }
          }
          e = e.NextInAEL;
        }
      };
      ClipperLib2.Clipper.prototype.DoMaxima = function(e) {
        var eMaxPair = this.GetMaximaPairEx(e);
        if (eMaxPair === null) {
          if (e.OutIdx >= 0)
            this.AddOutPt(e, e.Top);
          this.DeleteFromAEL(e);
          return;
        }
        var eNext = e.NextInAEL;
        while (eNext !== null && eNext !== eMaxPair) {
          this.IntersectEdges(e, eNext, e.Top);
          this.SwapPositionsInAEL(e, eNext);
          eNext = e.NextInAEL;
        }
        if (e.OutIdx === -1 && eMaxPair.OutIdx === -1) {
          this.DeleteFromAEL(e);
          this.DeleteFromAEL(eMaxPair);
        } else if (e.OutIdx >= 0 && eMaxPair.OutIdx >= 0) {
          if (e.OutIdx >= 0) this.AddLocalMaxPoly(e, eMaxPair, e.Top);
          this.DeleteFromAEL(e);
          this.DeleteFromAEL(eMaxPair);
        } else if (ClipperLib2.use_lines && e.WindDelta === 0) {
          if (e.OutIdx >= 0) {
            this.AddOutPt(e, e.Top);
            e.OutIdx = ClipperLib2.ClipperBase.Unassigned;
          }
          this.DeleteFromAEL(e);
          if (eMaxPair.OutIdx >= 0) {
            this.AddOutPt(eMaxPair, e.Top);
            eMaxPair.OutIdx = ClipperLib2.ClipperBase.Unassigned;
          }
          this.DeleteFromAEL(eMaxPair);
        } else
          ClipperLib2.Error("DoMaxima error");
      };
      ClipperLib2.Clipper.ReversePaths = function(polys) {
        for (var i = 0, len = polys.length; i < len; i++)
          polys[i].reverse();
      };
      ClipperLib2.Clipper.Orientation = function(poly) {
        return ClipperLib2.Clipper.Area(poly) >= 0;
      };
      ClipperLib2.Clipper.prototype.PointCount = function(pts) {
        if (pts === null)
          return 0;
        var result = 0;
        var p = pts;
        do {
          result++;
          p = p.Next;
        } while (p !== pts);
        return result;
      };
      ClipperLib2.Clipper.prototype.BuildResult = function(polyg) {
        ClipperLib2.Clear(polyg);
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          var outRec = this.m_PolyOuts[i];
          if (outRec.Pts === null)
            continue;
          var p = outRec.Pts.Prev;
          var cnt = this.PointCount(p);
          if (cnt < 2)
            continue;
          var pg = new Array(cnt);
          for (var j = 0; j < cnt; j++) {
            pg[j] = p.Pt;
            p = p.Prev;
          }
          polyg.push(pg);
        }
      };
      ClipperLib2.Clipper.prototype.BuildResult2 = function(polytree) {
        polytree.Clear();
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          var outRec = this.m_PolyOuts[i];
          var cnt = this.PointCount(outRec.Pts);
          if (outRec.IsOpen && cnt < 2 || !outRec.IsOpen && cnt < 3)
            continue;
          this.FixHoleLinkage(outRec);
          var pn = new ClipperLib2.PolyNode();
          polytree.m_AllPolys.push(pn);
          outRec.PolyNode = pn;
          pn.m_polygon.length = cnt;
          var op = outRec.Pts.Prev;
          for (var j = 0; j < cnt; j++) {
            pn.m_polygon[j] = op.Pt;
            op = op.Prev;
          }
        }
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          var outRec = this.m_PolyOuts[i];
          if (outRec.PolyNode === null)
            continue;
          else if (outRec.IsOpen) {
            outRec.PolyNode.IsOpen = true;
            polytree.AddChild(outRec.PolyNode);
          } else if (outRec.FirstLeft !== null && outRec.FirstLeft.PolyNode !== null)
            outRec.FirstLeft.PolyNode.AddChild(outRec.PolyNode);
          else
            polytree.AddChild(outRec.PolyNode);
        }
      };
      ClipperLib2.Clipper.prototype.FixupOutPolyline = function(outRec) {
        var pp = outRec.Pts;
        var lastPP = pp.Prev;
        while (pp !== lastPP) {
          pp = pp.Next;
          if (ClipperLib2.IntPoint.op_Equality(pp.Pt, pp.Prev.Pt)) {
            if (pp === lastPP) {
              lastPP = pp.Prev;
            }
            var tmpPP = pp.Prev;
            tmpPP.Next = pp.Next;
            pp.Next.Prev = tmpPP;
            pp = tmpPP;
          }
        }
        if (pp === pp.Prev) {
          outRec.Pts = null;
        }
      };
      ClipperLib2.Clipper.prototype.FixupOutPolygon = function(outRec) {
        var lastOK = null;
        outRec.BottomPt = null;
        var pp = outRec.Pts;
        var preserveCol = this.PreserveCollinear || this.StrictlySimple;
        for (; ; ) {
          if (pp.Prev === pp || pp.Prev === pp.Next) {
            outRec.Pts = null;
            return;
          }
          if (ClipperLib2.IntPoint.op_Equality(pp.Pt, pp.Next.Pt) || ClipperLib2.IntPoint.op_Equality(pp.Pt, pp.Prev.Pt) || ClipperLib2.ClipperBase.SlopesEqual4(pp.Prev.Pt, pp.Pt, pp.Next.Pt, this.m_UseFullRange) && (!preserveCol || !this.Pt2IsBetweenPt1AndPt3(pp.Prev.Pt, pp.Pt, pp.Next.Pt))) {
            lastOK = null;
            pp.Prev.Next = pp.Next;
            pp.Next.Prev = pp.Prev;
            pp = pp.Prev;
          } else if (pp === lastOK)
            break;
          else {
            if (lastOK === null)
              lastOK = pp;
            pp = pp.Next;
          }
        }
        outRec.Pts = pp;
      };
      ClipperLib2.Clipper.prototype.DupOutPt = function(outPt, InsertAfter) {
        var result = new ClipperLib2.OutPt();
        result.Pt.X = outPt.Pt.X;
        result.Pt.Y = outPt.Pt.Y;
        if (ClipperLib2.use_xyz) result.Pt.Z = outPt.Pt.Z;
        result.Idx = outPt.Idx;
        if (InsertAfter) {
          result.Next = outPt.Next;
          result.Prev = outPt;
          outPt.Next.Prev = result;
          outPt.Next = result;
        } else {
          result.Prev = outPt.Prev;
          result.Next = outPt;
          outPt.Prev.Next = result;
          outPt.Prev = result;
        }
        return result;
      };
      ClipperLib2.Clipper.prototype.GetOverlap = function(a1, a2, b1, b2, $val) {
        if (a1 < a2) {
          if (b1 < b2) {
            $val.Left = Math.max(a1, b1);
            $val.Right = Math.min(a2, b2);
          } else {
            $val.Left = Math.max(a1, b2);
            $val.Right = Math.min(a2, b1);
          }
        } else {
          if (b1 < b2) {
            $val.Left = Math.max(a2, b1);
            $val.Right = Math.min(a1, b2);
          } else {
            $val.Left = Math.max(a2, b2);
            $val.Right = Math.min(a1, b1);
          }
        }
        return $val.Left < $val.Right;
      };
      ClipperLib2.Clipper.prototype.JoinHorz = function(op1, op1b, op2, op2b, Pt, DiscardLeft) {
        var Dir1 = op1.Pt.X > op1b.Pt.X ? ClipperLib2.Direction.dRightToLeft : ClipperLib2.Direction.dLeftToRight;
        var Dir2 = op2.Pt.X > op2b.Pt.X ? ClipperLib2.Direction.dRightToLeft : ClipperLib2.Direction.dLeftToRight;
        if (Dir1 === Dir2)
          return false;
        if (Dir1 === ClipperLib2.Direction.dLeftToRight) {
          while (op1.Next.Pt.X <= Pt.X && op1.Next.Pt.X >= op1.Pt.X && op1.Next.Pt.Y === Pt.Y)
            op1 = op1.Next;
          if (DiscardLeft && op1.Pt.X !== Pt.X)
            op1 = op1.Next;
          op1b = this.DupOutPt(op1, !DiscardLeft);
          if (ClipperLib2.IntPoint.op_Inequality(op1b.Pt, Pt)) {
            op1 = op1b;
            op1.Pt.X = Pt.X;
            op1.Pt.Y = Pt.Y;
            if (ClipperLib2.use_xyz) op1.Pt.Z = Pt.Z;
            op1b = this.DupOutPt(op1, !DiscardLeft);
          }
        } else {
          while (op1.Next.Pt.X >= Pt.X && op1.Next.Pt.X <= op1.Pt.X && op1.Next.Pt.Y === Pt.Y)
            op1 = op1.Next;
          if (!DiscardLeft && op1.Pt.X !== Pt.X)
            op1 = op1.Next;
          op1b = this.DupOutPt(op1, DiscardLeft);
          if (ClipperLib2.IntPoint.op_Inequality(op1b.Pt, Pt)) {
            op1 = op1b;
            op1.Pt.X = Pt.X;
            op1.Pt.Y = Pt.Y;
            if (ClipperLib2.use_xyz) op1.Pt.Z = Pt.Z;
            op1b = this.DupOutPt(op1, DiscardLeft);
          }
        }
        if (Dir2 === ClipperLib2.Direction.dLeftToRight) {
          while (op2.Next.Pt.X <= Pt.X && op2.Next.Pt.X >= op2.Pt.X && op2.Next.Pt.Y === Pt.Y)
            op2 = op2.Next;
          if (DiscardLeft && op2.Pt.X !== Pt.X)
            op2 = op2.Next;
          op2b = this.DupOutPt(op2, !DiscardLeft);
          if (ClipperLib2.IntPoint.op_Inequality(op2b.Pt, Pt)) {
            op2 = op2b;
            op2.Pt.X = Pt.X;
            op2.Pt.Y = Pt.Y;
            if (ClipperLib2.use_xyz) op2.Pt.Z = Pt.Z;
            op2b = this.DupOutPt(op2, !DiscardLeft);
          }
        } else {
          while (op2.Next.Pt.X >= Pt.X && op2.Next.Pt.X <= op2.Pt.X && op2.Next.Pt.Y === Pt.Y)
            op2 = op2.Next;
          if (!DiscardLeft && op2.Pt.X !== Pt.X)
            op2 = op2.Next;
          op2b = this.DupOutPt(op2, DiscardLeft);
          if (ClipperLib2.IntPoint.op_Inequality(op2b.Pt, Pt)) {
            op2 = op2b;
            op2.Pt.X = Pt.X;
            op2.Pt.Y = Pt.Y;
            if (ClipperLib2.use_xyz) op2.Pt.Z = Pt.Z;
            op2b = this.DupOutPt(op2, DiscardLeft);
          }
        }
        if (Dir1 === ClipperLib2.Direction.dLeftToRight === DiscardLeft) {
          op1.Prev = op2;
          op2.Next = op1;
          op1b.Next = op2b;
          op2b.Prev = op1b;
        } else {
          op1.Next = op2;
          op2.Prev = op1;
          op1b.Prev = op2b;
          op2b.Next = op1b;
        }
        return true;
      };
      ClipperLib2.Clipper.prototype.JoinPoints = function(j, outRec1, outRec2) {
        var op1 = j.OutPt1, op1b = new ClipperLib2.OutPt();
        var op2 = j.OutPt2, op2b = new ClipperLib2.OutPt();
        var isHorizontal = j.OutPt1.Pt.Y === j.OffPt.Y;
        if (isHorizontal && ClipperLib2.IntPoint.op_Equality(j.OffPt, j.OutPt1.Pt) && ClipperLib2.IntPoint.op_Equality(j.OffPt, j.OutPt2.Pt)) {
          if (outRec1 !== outRec2) return false;
          op1b = j.OutPt1.Next;
          while (op1b !== op1 && ClipperLib2.IntPoint.op_Equality(op1b.Pt, j.OffPt))
            op1b = op1b.Next;
          var reverse1 = op1b.Pt.Y > j.OffPt.Y;
          op2b = j.OutPt2.Next;
          while (op2b !== op2 && ClipperLib2.IntPoint.op_Equality(op2b.Pt, j.OffPt))
            op2b = op2b.Next;
          var reverse2 = op2b.Pt.Y > j.OffPt.Y;
          if (reverse1 === reverse2)
            return false;
          if (reverse1) {
            op1b = this.DupOutPt(op1, false);
            op2b = this.DupOutPt(op2, true);
            op1.Prev = op2;
            op2.Next = op1;
            op1b.Next = op2b;
            op2b.Prev = op1b;
            j.OutPt1 = op1;
            j.OutPt2 = op1b;
            return true;
          } else {
            op1b = this.DupOutPt(op1, true);
            op2b = this.DupOutPt(op2, false);
            op1.Next = op2;
            op2.Prev = op1;
            op1b.Prev = op2b;
            op2b.Next = op1b;
            j.OutPt1 = op1;
            j.OutPt2 = op1b;
            return true;
          }
        } else if (isHorizontal) {
          op1b = op1;
          while (op1.Prev.Pt.Y === op1.Pt.Y && op1.Prev !== op1b && op1.Prev !== op2)
            op1 = op1.Prev;
          while (op1b.Next.Pt.Y === op1b.Pt.Y && op1b.Next !== op1 && op1b.Next !== op2)
            op1b = op1b.Next;
          if (op1b.Next === op1 || op1b.Next === op2)
            return false;
          op2b = op2;
          while (op2.Prev.Pt.Y === op2.Pt.Y && op2.Prev !== op2b && op2.Prev !== op1b)
            op2 = op2.Prev;
          while (op2b.Next.Pt.Y === op2b.Pt.Y && op2b.Next !== op2 && op2b.Next !== op1)
            op2b = op2b.Next;
          if (op2b.Next === op2 || op2b.Next === op1)
            return false;
          var $val = {
            Left: null,
            Right: null
          };
          if (!this.GetOverlap(op1.Pt.X, op1b.Pt.X, op2.Pt.X, op2b.Pt.X, $val))
            return false;
          var Left = $val.Left;
          var Right = $val.Right;
          var Pt = new ClipperLib2.IntPoint0();
          var DiscardLeftSide;
          if (op1.Pt.X >= Left && op1.Pt.X <= Right) {
            Pt.X = op1.Pt.X;
            Pt.Y = op1.Pt.Y;
            if (ClipperLib2.use_xyz) Pt.Z = op1.Pt.Z;
            DiscardLeftSide = op1.Pt.X > op1b.Pt.X;
          } else if (op2.Pt.X >= Left && op2.Pt.X <= Right) {
            Pt.X = op2.Pt.X;
            Pt.Y = op2.Pt.Y;
            if (ClipperLib2.use_xyz) Pt.Z = op2.Pt.Z;
            DiscardLeftSide = op2.Pt.X > op2b.Pt.X;
          } else if (op1b.Pt.X >= Left && op1b.Pt.X <= Right) {
            Pt.X = op1b.Pt.X;
            Pt.Y = op1b.Pt.Y;
            if (ClipperLib2.use_xyz) Pt.Z = op1b.Pt.Z;
            DiscardLeftSide = op1b.Pt.X > op1.Pt.X;
          } else {
            Pt.X = op2b.Pt.X;
            Pt.Y = op2b.Pt.Y;
            if (ClipperLib2.use_xyz) Pt.Z = op2b.Pt.Z;
            DiscardLeftSide = op2b.Pt.X > op2.Pt.X;
          }
          j.OutPt1 = op1;
          j.OutPt2 = op2;
          return this.JoinHorz(op1, op1b, op2, op2b, Pt, DiscardLeftSide);
        } else {
          op1b = op1.Next;
          while (ClipperLib2.IntPoint.op_Equality(op1b.Pt, op1.Pt) && op1b !== op1)
            op1b = op1b.Next;
          var Reverse1 = op1b.Pt.Y > op1.Pt.Y || !ClipperLib2.ClipperBase.SlopesEqual4(op1.Pt, op1b.Pt, j.OffPt, this.m_UseFullRange);
          if (Reverse1) {
            op1b = op1.Prev;
            while (ClipperLib2.IntPoint.op_Equality(op1b.Pt, op1.Pt) && op1b !== op1)
              op1b = op1b.Prev;
            if (op1b.Pt.Y > op1.Pt.Y || !ClipperLib2.ClipperBase.SlopesEqual4(op1.Pt, op1b.Pt, j.OffPt, this.m_UseFullRange))
              return false;
          }
          op2b = op2.Next;
          while (ClipperLib2.IntPoint.op_Equality(op2b.Pt, op2.Pt) && op2b !== op2)
            op2b = op2b.Next;
          var Reverse2 = op2b.Pt.Y > op2.Pt.Y || !ClipperLib2.ClipperBase.SlopesEqual4(op2.Pt, op2b.Pt, j.OffPt, this.m_UseFullRange);
          if (Reverse2) {
            op2b = op2.Prev;
            while (ClipperLib2.IntPoint.op_Equality(op2b.Pt, op2.Pt) && op2b !== op2)
              op2b = op2b.Prev;
            if (op2b.Pt.Y > op2.Pt.Y || !ClipperLib2.ClipperBase.SlopesEqual4(op2.Pt, op2b.Pt, j.OffPt, this.m_UseFullRange))
              return false;
          }
          if (op1b === op1 || op2b === op2 || op1b === op2b || outRec1 === outRec2 && Reverse1 === Reverse2)
            return false;
          if (Reverse1) {
            op1b = this.DupOutPt(op1, false);
            op2b = this.DupOutPt(op2, true);
            op1.Prev = op2;
            op2.Next = op1;
            op1b.Next = op2b;
            op2b.Prev = op1b;
            j.OutPt1 = op1;
            j.OutPt2 = op1b;
            return true;
          } else {
            op1b = this.DupOutPt(op1, true);
            op2b = this.DupOutPt(op2, false);
            op1.Next = op2;
            op2.Prev = op1;
            op1b.Prev = op2b;
            op2b.Next = op1b;
            j.OutPt1 = op1;
            j.OutPt2 = op1b;
            return true;
          }
        }
      };
      ClipperLib2.Clipper.GetBounds = function(paths) {
        var i = 0, cnt = paths.length;
        while (i < cnt && paths[i].length === 0) i++;
        if (i === cnt) return new ClipperLib2.IntRect(0, 0, 0, 0);
        var result = new ClipperLib2.IntRect();
        result.left = paths[i][0].X;
        result.right = result.left;
        result.top = paths[i][0].Y;
        result.bottom = result.top;
        for (; i < cnt; i++)
          for (var j = 0, jlen = paths[i].length; j < jlen; j++) {
            if (paths[i][j].X < result.left) result.left = paths[i][j].X;
            else if (paths[i][j].X > result.right) result.right = paths[i][j].X;
            if (paths[i][j].Y < result.top) result.top = paths[i][j].Y;
            else if (paths[i][j].Y > result.bottom) result.bottom = paths[i][j].Y;
          }
        return result;
      };
      ClipperLib2.Clipper.prototype.GetBounds2 = function(ops) {
        var opStart = ops;
        var result = new ClipperLib2.IntRect();
        result.left = ops.Pt.X;
        result.right = ops.Pt.X;
        result.top = ops.Pt.Y;
        result.bottom = ops.Pt.Y;
        ops = ops.Next;
        while (ops !== opStart) {
          if (ops.Pt.X < result.left)
            result.left = ops.Pt.X;
          if (ops.Pt.X > result.right)
            result.right = ops.Pt.X;
          if (ops.Pt.Y < result.top)
            result.top = ops.Pt.Y;
          if (ops.Pt.Y > result.bottom)
            result.bottom = ops.Pt.Y;
          ops = ops.Next;
        }
        return result;
      };
      ClipperLib2.Clipper.PointInPolygon = function(pt2, path) {
        var result = 0, cnt = path.length;
        if (cnt < 3)
          return 0;
        var ip = path[0];
        for (var i = 1; i <= cnt; ++i) {
          var ipNext = i === cnt ? path[0] : path[i];
          if (ipNext.Y === pt2.Y) {
            if (ipNext.X === pt2.X || ip.Y === pt2.Y && ipNext.X > pt2.X === ip.X < pt2.X)
              return -1;
          }
          if (ip.Y < pt2.Y !== ipNext.Y < pt2.Y) {
            if (ip.X >= pt2.X) {
              if (ipNext.X > pt2.X)
                result = 1 - result;
              else {
                var d = (ip.X - pt2.X) * (ipNext.Y - pt2.Y) - (ipNext.X - pt2.X) * (ip.Y - pt2.Y);
                if (d === 0)
                  return -1;
                else if (d > 0 === ipNext.Y > ip.Y)
                  result = 1 - result;
              }
            } else {
              if (ipNext.X > pt2.X) {
                var d = (ip.X - pt2.X) * (ipNext.Y - pt2.Y) - (ipNext.X - pt2.X) * (ip.Y - pt2.Y);
                if (d === 0)
                  return -1;
                else if (d > 0 === ipNext.Y > ip.Y)
                  result = 1 - result;
              }
            }
          }
          ip = ipNext;
        }
        return result;
      };
      ClipperLib2.Clipper.prototype.PointInPolygon = function(pt2, op) {
        var result = 0;
        var startOp = op;
        var ptx = pt2.X, pty = pt2.Y;
        var poly0x = op.Pt.X, poly0y = op.Pt.Y;
        do {
          op = op.Next;
          var poly1x = op.Pt.X, poly1y = op.Pt.Y;
          if (poly1y === pty) {
            if (poly1x === ptx || poly0y === pty && poly1x > ptx === poly0x < ptx)
              return -1;
          }
          if (poly0y < pty !== poly1y < pty) {
            if (poly0x >= ptx) {
              if (poly1x > ptx)
                result = 1 - result;
              else {
                var d = (poly0x - ptx) * (poly1y - pty) - (poly1x - ptx) * (poly0y - pty);
                if (d === 0)
                  return -1;
                if (d > 0 === poly1y > poly0y)
                  result = 1 - result;
              }
            } else {
              if (poly1x > ptx) {
                var d = (poly0x - ptx) * (poly1y - pty) - (poly1x - ptx) * (poly0y - pty);
                if (d === 0)
                  return -1;
                if (d > 0 === poly1y > poly0y)
                  result = 1 - result;
              }
            }
          }
          poly0x = poly1x;
          poly0y = poly1y;
        } while (startOp !== op);
        return result;
      };
      ClipperLib2.Clipper.prototype.Poly2ContainsPoly1 = function(outPt1, outPt2) {
        var op = outPt1;
        do {
          var res = this.PointInPolygon(op.Pt, outPt2);
          if (res >= 0)
            return res > 0;
          op = op.Next;
        } while (op !== outPt1);
        return true;
      };
      ClipperLib2.Clipper.prototype.FixupFirstLefts1 = function(OldOutRec, NewOutRec) {
        var outRec, firstLeft;
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          outRec = this.m_PolyOuts[i];
          firstLeft = ClipperLib2.Clipper.ParseFirstLeft(outRec.FirstLeft);
          if (outRec.Pts !== null && firstLeft === OldOutRec) {
            if (this.Poly2ContainsPoly1(outRec.Pts, NewOutRec.Pts))
              outRec.FirstLeft = NewOutRec;
          }
        }
      };
      ClipperLib2.Clipper.prototype.FixupFirstLefts2 = function(innerOutRec, outerOutRec) {
        var orfl = outerOutRec.FirstLeft;
        var outRec, firstLeft;
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          outRec = this.m_PolyOuts[i];
          if (outRec.Pts === null || outRec === outerOutRec || outRec === innerOutRec)
            continue;
          firstLeft = ClipperLib2.Clipper.ParseFirstLeft(outRec.FirstLeft);
          if (firstLeft !== orfl && firstLeft !== innerOutRec && firstLeft !== outerOutRec)
            continue;
          if (this.Poly2ContainsPoly1(outRec.Pts, innerOutRec.Pts))
            outRec.FirstLeft = innerOutRec;
          else if (this.Poly2ContainsPoly1(outRec.Pts, outerOutRec.Pts))
            outRec.FirstLeft = outerOutRec;
          else if (outRec.FirstLeft === innerOutRec || outRec.FirstLeft === outerOutRec)
            outRec.FirstLeft = orfl;
        }
      };
      ClipperLib2.Clipper.prototype.FixupFirstLefts3 = function(OldOutRec, NewOutRec) {
        var outRec;
        var firstLeft;
        for (var i = 0, ilen = this.m_PolyOuts.length; i < ilen; i++) {
          outRec = this.m_PolyOuts[i];
          firstLeft = ClipperLib2.Clipper.ParseFirstLeft(outRec.FirstLeft);
          if (outRec.Pts !== null && firstLeft === OldOutRec)
            outRec.FirstLeft = NewOutRec;
        }
      };
      ClipperLib2.Clipper.ParseFirstLeft = function(FirstLeft) {
        while (FirstLeft !== null && FirstLeft.Pts === null)
          FirstLeft = FirstLeft.FirstLeft;
        return FirstLeft;
      };
      ClipperLib2.Clipper.prototype.JoinCommonEdges = function() {
        for (var i = 0, ilen = this.m_Joins.length; i < ilen; i++) {
          var join = this.m_Joins[i];
          var outRec1 = this.GetOutRec(join.OutPt1.Idx);
          var outRec2 = this.GetOutRec(join.OutPt2.Idx);
          if (outRec1.Pts === null || outRec2.Pts === null)
            continue;
          if (outRec1.IsOpen || outRec2.IsOpen) {
            continue;
          }
          var holeStateRec;
          if (outRec1 === outRec2)
            holeStateRec = outRec1;
          else if (this.OutRec1RightOfOutRec2(outRec1, outRec2))
            holeStateRec = outRec2;
          else if (this.OutRec1RightOfOutRec2(outRec2, outRec1))
            holeStateRec = outRec1;
          else
            holeStateRec = this.GetLowermostRec(outRec1, outRec2);
          if (!this.JoinPoints(join, outRec1, outRec2)) continue;
          if (outRec1 === outRec2) {
            outRec1.Pts = join.OutPt1;
            outRec1.BottomPt = null;
            outRec2 = this.CreateOutRec();
            outRec2.Pts = join.OutPt2;
            this.UpdateOutPtIdxs(outRec2);
            if (this.Poly2ContainsPoly1(outRec2.Pts, outRec1.Pts)) {
              outRec2.IsHole = !outRec1.IsHole;
              outRec2.FirstLeft = outRec1;
              if (this.m_UsingPolyTree)
                this.FixupFirstLefts2(outRec2, outRec1);
              if ((outRec2.IsHole ^ this.ReverseSolution) == this.Area$1(outRec2) > 0)
                this.ReversePolyPtLinks(outRec2.Pts);
            } else if (this.Poly2ContainsPoly1(outRec1.Pts, outRec2.Pts)) {
              outRec2.IsHole = outRec1.IsHole;
              outRec1.IsHole = !outRec2.IsHole;
              outRec2.FirstLeft = outRec1.FirstLeft;
              outRec1.FirstLeft = outRec2;
              if (this.m_UsingPolyTree)
                this.FixupFirstLefts2(outRec1, outRec2);
              if ((outRec1.IsHole ^ this.ReverseSolution) == this.Area$1(outRec1) > 0)
                this.ReversePolyPtLinks(outRec1.Pts);
            } else {
              outRec2.IsHole = outRec1.IsHole;
              outRec2.FirstLeft = outRec1.FirstLeft;
              if (this.m_UsingPolyTree)
                this.FixupFirstLefts1(outRec1, outRec2);
            }
          } else {
            outRec2.Pts = null;
            outRec2.BottomPt = null;
            outRec2.Idx = outRec1.Idx;
            outRec1.IsHole = holeStateRec.IsHole;
            if (holeStateRec === outRec2)
              outRec1.FirstLeft = outRec2.FirstLeft;
            outRec2.FirstLeft = outRec1;
            if (this.m_UsingPolyTree)
              this.FixupFirstLefts3(outRec2, outRec1);
          }
        }
      };
      ClipperLib2.Clipper.prototype.UpdateOutPtIdxs = function(outrec) {
        var op = outrec.Pts;
        do {
          op.Idx = outrec.Idx;
          op = op.Prev;
        } while (op !== outrec.Pts);
      };
      ClipperLib2.Clipper.prototype.DoSimplePolygons = function() {
        var i = 0;
        while (i < this.m_PolyOuts.length) {
          var outrec = this.m_PolyOuts[i++];
          var op = outrec.Pts;
          if (op === null || outrec.IsOpen)
            continue;
          do {
            var op2 = op.Next;
            while (op2 !== outrec.Pts) {
              if (ClipperLib2.IntPoint.op_Equality(op.Pt, op2.Pt) && op2.Next !== op && op2.Prev !== op) {
                var op3 = op.Prev;
                var op4 = op2.Prev;
                op.Prev = op4;
                op4.Next = op;
                op2.Prev = op3;
                op3.Next = op2;
                outrec.Pts = op;
                var outrec2 = this.CreateOutRec();
                outrec2.Pts = op2;
                this.UpdateOutPtIdxs(outrec2);
                if (this.Poly2ContainsPoly1(outrec2.Pts, outrec.Pts)) {
                  outrec2.IsHole = !outrec.IsHole;
                  outrec2.FirstLeft = outrec;
                  if (this.m_UsingPolyTree) this.FixupFirstLefts2(outrec2, outrec);
                } else if (this.Poly2ContainsPoly1(outrec.Pts, outrec2.Pts)) {
                  outrec2.IsHole = outrec.IsHole;
                  outrec.IsHole = !outrec2.IsHole;
                  outrec2.FirstLeft = outrec.FirstLeft;
                  outrec.FirstLeft = outrec2;
                  if (this.m_UsingPolyTree) this.FixupFirstLefts2(outrec, outrec2);
                } else {
                  outrec2.IsHole = outrec.IsHole;
                  outrec2.FirstLeft = outrec.FirstLeft;
                  if (this.m_UsingPolyTree) this.FixupFirstLefts1(outrec, outrec2);
                }
                op2 = op;
              }
              op2 = op2.Next;
            }
            op = op.Next;
          } while (op !== outrec.Pts);
        }
      };
      ClipperLib2.Clipper.Area = function(poly) {
        if (!Array.isArray(poly))
          return 0;
        var cnt = poly.length;
        if (cnt < 3)
          return 0;
        var a = 0;
        for (var i = 0, j = cnt - 1; i < cnt; ++i) {
          a += (poly[j].X + poly[i].X) * (poly[j].Y - poly[i].Y);
          j = i;
        }
        return -a * 0.5;
      };
      ClipperLib2.Clipper.prototype.Area = function(op) {
        var opFirst = op;
        if (op === null) return 0;
        var a = 0;
        do {
          a = a + (op.Prev.Pt.X + op.Pt.X) * (op.Prev.Pt.Y - op.Pt.Y);
          op = op.Next;
        } while (op !== opFirst);
        return a * 0.5;
      };
      ClipperLib2.Clipper.prototype.Area$1 = function(outRec) {
        return this.Area(outRec.Pts);
      };
      ClipperLib2.Clipper.SimplifyPolygon = function(poly, fillType) {
        var result = new Array();
        var c = new ClipperLib2.Clipper(0);
        c.StrictlySimple = true;
        c.AddPath(poly, ClipperLib2.PolyType.ptSubject, true);
        c.Execute(ClipperLib2.ClipType.ctUnion, result, fillType, fillType);
        return result;
      };
      ClipperLib2.Clipper.SimplifyPolygons = function(polys, fillType) {
        if (typeof fillType === "undefined") fillType = ClipperLib2.PolyFillType.pftEvenOdd;
        var result = new Array();
        var c = new ClipperLib2.Clipper(0);
        c.StrictlySimple = true;
        c.AddPaths(polys, ClipperLib2.PolyType.ptSubject, true);
        c.Execute(ClipperLib2.ClipType.ctUnion, result, fillType, fillType);
        return result;
      };
      ClipperLib2.Clipper.DistanceSqrd = function(pt1, pt2) {
        var dx = pt1.X - pt2.X;
        var dy = pt1.Y - pt2.Y;
        return dx * dx + dy * dy;
      };
      ClipperLib2.Clipper.DistanceFromLineSqrd = function(pt2, ln1, ln2) {
        var A = ln1.Y - ln2.Y;
        var B = ln2.X - ln1.X;
        var C = A * ln1.X + B * ln1.Y;
        C = A * pt2.X + B * pt2.Y - C;
        return C * C / (A * A + B * B);
      };
      ClipperLib2.Clipper.SlopesNearCollinear = function(pt1, pt2, pt3, distSqrd) {
        if (Math.abs(pt1.X - pt2.X) > Math.abs(pt1.Y - pt2.Y)) {
          if (pt1.X > pt2.X === pt1.X < pt3.X)
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt1, pt2, pt3) < distSqrd;
          else if (pt2.X > pt1.X === pt2.X < pt3.X)
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt2, pt1, pt3) < distSqrd;
          else
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt3, pt1, pt2) < distSqrd;
        } else {
          if (pt1.Y > pt2.Y === pt1.Y < pt3.Y)
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt1, pt2, pt3) < distSqrd;
          else if (pt2.Y > pt1.Y === pt2.Y < pt3.Y)
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt2, pt1, pt3) < distSqrd;
          else
            return ClipperLib2.Clipper.DistanceFromLineSqrd(pt3, pt1, pt2) < distSqrd;
        }
      };
      ClipperLib2.Clipper.PointsAreClose = function(pt1, pt2, distSqrd) {
        var dx = pt1.X - pt2.X;
        var dy = pt1.Y - pt2.Y;
        return dx * dx + dy * dy <= distSqrd;
      };
      ClipperLib2.Clipper.ExcludeOp = function(op) {
        var result = op.Prev;
        result.Next = op.Next;
        op.Next.Prev = result;
        result.Idx = 0;
        return result;
      };
      ClipperLib2.Clipper.CleanPolygon = function(path, distance) {
        if (typeof distance === "undefined") distance = 1.415;
        var cnt = path.length;
        if (cnt === 0)
          return new Array();
        var outPts = new Array(cnt);
        for (var i = 0; i < cnt; ++i)
          outPts[i] = new ClipperLib2.OutPt();
        for (var i = 0; i < cnt; ++i) {
          outPts[i].Pt = path[i];
          outPts[i].Next = outPts[(i + 1) % cnt];
          outPts[i].Next.Prev = outPts[i];
          outPts[i].Idx = 0;
        }
        var distSqrd = distance * distance;
        var op = outPts[0];
        while (op.Idx === 0 && op.Next !== op.Prev) {
          if (ClipperLib2.Clipper.PointsAreClose(op.Pt, op.Prev.Pt, distSqrd)) {
            op = ClipperLib2.Clipper.ExcludeOp(op);
            cnt--;
          } else if (ClipperLib2.Clipper.PointsAreClose(op.Prev.Pt, op.Next.Pt, distSqrd)) {
            ClipperLib2.Clipper.ExcludeOp(op.Next);
            op = ClipperLib2.Clipper.ExcludeOp(op);
            cnt -= 2;
          } else if (ClipperLib2.Clipper.SlopesNearCollinear(op.Prev.Pt, op.Pt, op.Next.Pt, distSqrd)) {
            op = ClipperLib2.Clipper.ExcludeOp(op);
            cnt--;
          } else {
            op.Idx = 1;
            op = op.Next;
          }
        }
        if (cnt < 3)
          cnt = 0;
        var result = new Array(cnt);
        for (var i = 0; i < cnt; ++i) {
          result[i] = new ClipperLib2.IntPoint1(op.Pt);
          op = op.Next;
        }
        outPts = null;
        return result;
      };
      ClipperLib2.Clipper.CleanPolygons = function(polys, distance) {
        var result = new Array(polys.length);
        for (var i = 0, ilen = polys.length; i < ilen; i++)
          result[i] = ClipperLib2.Clipper.CleanPolygon(polys[i], distance);
        return result;
      };
      ClipperLib2.Clipper.Minkowski = function(pattern, path, IsSum, IsClosed) {
        var delta = IsClosed ? 1 : 0;
        var polyCnt = pattern.length;
        var pathCnt = path.length;
        var result = new Array();
        if (IsSum)
          for (var i = 0; i < pathCnt; i++) {
            var p = new Array(polyCnt);
            for (var j = 0, jlen = pattern.length, ip = pattern[j]; j < jlen; j++, ip = pattern[j])
              p[j] = new ClipperLib2.IntPoint2(path[i].X + ip.X, path[i].Y + ip.Y);
            result.push(p);
          }
        else
          for (var i = 0; i < pathCnt; i++) {
            var p = new Array(polyCnt);
            for (var j = 0, jlen = pattern.length, ip = pattern[j]; j < jlen; j++, ip = pattern[j])
              p[j] = new ClipperLib2.IntPoint2(path[i].X - ip.X, path[i].Y - ip.Y);
            result.push(p);
          }
        var quads = new Array();
        for (var i = 0; i < pathCnt - 1 + delta; i++)
          for (var j = 0; j < polyCnt; j++) {
            var quad = new Array();
            quad.push(result[i % pathCnt][j % polyCnt]);
            quad.push(result[(i + 1) % pathCnt][j % polyCnt]);
            quad.push(result[(i + 1) % pathCnt][(j + 1) % polyCnt]);
            quad.push(result[i % pathCnt][(j + 1) % polyCnt]);
            if (!ClipperLib2.Clipper.Orientation(quad))
              quad.reverse();
            quads.push(quad);
          }
        return quads;
      };
      ClipperLib2.Clipper.MinkowskiSum = function(pattern, path_or_paths, pathIsClosed) {
        if (!(path_or_paths[0] instanceof Array)) {
          var path = path_or_paths;
          var paths = ClipperLib2.Clipper.Minkowski(pattern, path, true, pathIsClosed);
          var c = new ClipperLib2.Clipper();
          c.AddPaths(paths, ClipperLib2.PolyType.ptSubject, true);
          c.Execute(ClipperLib2.ClipType.ctUnion, paths, ClipperLib2.PolyFillType.pftNonZero, ClipperLib2.PolyFillType.pftNonZero);
          return paths;
        } else {
          var paths = path_or_paths;
          var solution = new ClipperLib2.Paths();
          var c = new ClipperLib2.Clipper();
          for (var i = 0; i < paths.length; ++i) {
            var tmp = ClipperLib2.Clipper.Minkowski(pattern, paths[i], true, pathIsClosed);
            c.AddPaths(tmp, ClipperLib2.PolyType.ptSubject, true);
            if (pathIsClosed) {
              var path = ClipperLib2.Clipper.TranslatePath(paths[i], pattern[0]);
              c.AddPath(path, ClipperLib2.PolyType.ptClip, true);
            }
          }
          c.Execute(
            ClipperLib2.ClipType.ctUnion,
            solution,
            ClipperLib2.PolyFillType.pftNonZero,
            ClipperLib2.PolyFillType.pftNonZero
          );
          return solution;
        }
      };
      ClipperLib2.Clipper.TranslatePath = function(path, delta) {
        var outPath = new ClipperLib2.Path();
        for (var i = 0; i < path.length; i++)
          outPath.push(new ClipperLib2.IntPoint2(path[i].X + delta.X, path[i].Y + delta.Y));
        return outPath;
      };
      ClipperLib2.Clipper.MinkowskiDiff = function(poly1, poly2) {
        var paths = ClipperLib2.Clipper.Minkowski(poly1, poly2, false, true);
        var c = new ClipperLib2.Clipper();
        c.AddPaths(paths, ClipperLib2.PolyType.ptSubject, true);
        c.Execute(ClipperLib2.ClipType.ctUnion, paths, ClipperLib2.PolyFillType.pftNonZero, ClipperLib2.PolyFillType.pftNonZero);
        return paths;
      };
      ClipperLib2.Clipper.PolyTreeToPaths = function(polytree) {
        var result = new Array();
        ClipperLib2.Clipper.AddPolyNodeToPaths(polytree, ClipperLib2.Clipper.NodeType.ntAny, result);
        return result;
      };
      ClipperLib2.Clipper.AddPolyNodeToPaths = function(polynode, nt, paths) {
        var match = true;
        switch (nt) {
          case ClipperLib2.Clipper.NodeType.ntOpen:
            return;
          case ClipperLib2.Clipper.NodeType.ntClosed:
            match = !polynode.IsOpen;
            break;
          default:
            break;
        }
        if (polynode.m_polygon.length > 0 && match)
          paths.push(polynode.m_polygon);
        for (var $i3 = 0, $t3 = polynode.Childs(), $l3 = $t3.length, pn = $t3[$i3]; $i3 < $l3; $i3++, pn = $t3[$i3])
          ClipperLib2.Clipper.AddPolyNodeToPaths(pn, nt, paths);
      };
      ClipperLib2.Clipper.OpenPathsFromPolyTree = function(polytree) {
        var result = new ClipperLib2.Paths();
        for (var i = 0, ilen = polytree.ChildCount(); i < ilen; i++)
          if (polytree.Childs()[i].IsOpen)
            result.push(polytree.Childs()[i].m_polygon);
        return result;
      };
      ClipperLib2.Clipper.ClosedPathsFromPolyTree = function(polytree) {
        var result = new ClipperLib2.Paths();
        ClipperLib2.Clipper.AddPolyNodeToPaths(polytree, ClipperLib2.Clipper.NodeType.ntClosed, result);
        return result;
      };
      Inherit(ClipperLib2.Clipper, ClipperLib2.ClipperBase);
      ClipperLib2.Clipper.NodeType = {
        ntAny: 0,
        ntOpen: 1,
        ntClosed: 2
      };
      ClipperLib2.ClipperOffset = function(miterLimit, arcTolerance) {
        if (typeof miterLimit === "undefined") miterLimit = 2;
        if (typeof arcTolerance === "undefined") arcTolerance = ClipperLib2.ClipperOffset.def_arc_tolerance;
        this.m_destPolys = new ClipperLib2.Paths();
        this.m_srcPoly = new ClipperLib2.Path();
        this.m_destPoly = new ClipperLib2.Path();
        this.m_normals = new Array();
        this.m_delta = 0;
        this.m_sinA = 0;
        this.m_sin = 0;
        this.m_cos = 0;
        this.m_miterLim = 0;
        this.m_StepsPerRad = 0;
        this.m_lowest = new ClipperLib2.IntPoint0();
        this.m_polyNodes = new ClipperLib2.PolyNode();
        this.MiterLimit = miterLimit;
        this.ArcTolerance = arcTolerance;
        this.m_lowest.X = -1;
      };
      ClipperLib2.ClipperOffset.two_pi = 6.28318530717959;
      ClipperLib2.ClipperOffset.def_arc_tolerance = 0.25;
      ClipperLib2.ClipperOffset.prototype.Clear = function() {
        ClipperLib2.Clear(this.m_polyNodes.Childs());
        this.m_lowest.X = -1;
      };
      ClipperLib2.ClipperOffset.Round = ClipperLib2.Clipper.Round;
      ClipperLib2.ClipperOffset.prototype.AddPath = function(path, joinType, endType) {
        var highI = path.length - 1;
        if (highI < 0)
          return;
        var newNode = new ClipperLib2.PolyNode();
        newNode.m_jointype = joinType;
        newNode.m_endtype = endType;
        if (endType === ClipperLib2.EndType.etClosedLine || endType === ClipperLib2.EndType.etClosedPolygon)
          while (highI > 0 && ClipperLib2.IntPoint.op_Equality(path[0], path[highI]))
            highI--;
        newNode.m_polygon.push(path[0]);
        var j = 0, k = 0;
        for (var i = 1; i <= highI; i++)
          if (ClipperLib2.IntPoint.op_Inequality(newNode.m_polygon[j], path[i])) {
            j++;
            newNode.m_polygon.push(path[i]);
            if (path[i].Y > newNode.m_polygon[k].Y || path[i].Y === newNode.m_polygon[k].Y && path[i].X < newNode.m_polygon[k].X)
              k = j;
          }
        if (endType === ClipperLib2.EndType.etClosedPolygon && j < 2) return;
        this.m_polyNodes.AddChild(newNode);
        if (endType !== ClipperLib2.EndType.etClosedPolygon)
          return;
        if (this.m_lowest.X < 0)
          this.m_lowest = new ClipperLib2.IntPoint2(this.m_polyNodes.ChildCount() - 1, k);
        else {
          var ip = this.m_polyNodes.Childs()[this.m_lowest.X].m_polygon[this.m_lowest.Y];
          if (newNode.m_polygon[k].Y > ip.Y || newNode.m_polygon[k].Y === ip.Y && newNode.m_polygon[k].X < ip.X)
            this.m_lowest = new ClipperLib2.IntPoint2(this.m_polyNodes.ChildCount() - 1, k);
        }
      };
      ClipperLib2.ClipperOffset.prototype.AddPaths = function(paths, joinType, endType) {
        for (var i = 0, ilen = paths.length; i < ilen; i++)
          this.AddPath(paths[i], joinType, endType);
      };
      ClipperLib2.ClipperOffset.prototype.FixOrientations = function() {
        if (this.m_lowest.X >= 0 && !ClipperLib2.Clipper.Orientation(this.m_polyNodes.Childs()[this.m_lowest.X].m_polygon)) {
          for (var i = 0; i < this.m_polyNodes.ChildCount(); i++) {
            var node = this.m_polyNodes.Childs()[i];
            if (node.m_endtype === ClipperLib2.EndType.etClosedPolygon || node.m_endtype === ClipperLib2.EndType.etClosedLine && ClipperLib2.Clipper.Orientation(node.m_polygon))
              node.m_polygon.reverse();
          }
        } else {
          for (var i = 0; i < this.m_polyNodes.ChildCount(); i++) {
            var node = this.m_polyNodes.Childs()[i];
            if (node.m_endtype === ClipperLib2.EndType.etClosedLine && !ClipperLib2.Clipper.Orientation(node.m_polygon))
              node.m_polygon.reverse();
          }
        }
      };
      ClipperLib2.ClipperOffset.GetUnitNormal = function(pt1, pt2) {
        var dx = pt2.X - pt1.X;
        var dy = pt2.Y - pt1.Y;
        if (dx === 0 && dy === 0)
          return new ClipperLib2.DoublePoint2(0, 0);
        var f = 1 / Math.sqrt(dx * dx + dy * dy);
        dx *= f;
        dy *= f;
        return new ClipperLib2.DoublePoint2(dy, -dx);
      };
      ClipperLib2.ClipperOffset.prototype.DoOffset = function(delta) {
        this.m_destPolys = new Array();
        this.m_delta = delta;
        if (ClipperLib2.ClipperBase.near_zero(delta)) {
          for (var i = 0; i < this.m_polyNodes.ChildCount(); i++) {
            var node = this.m_polyNodes.Childs()[i];
            if (node.m_endtype === ClipperLib2.EndType.etClosedPolygon)
              this.m_destPolys.push(node.m_polygon);
          }
          return;
        }
        if (this.MiterLimit > 2)
          this.m_miterLim = 2 / (this.MiterLimit * this.MiterLimit);
        else
          this.m_miterLim = 0.5;
        var y;
        if (this.ArcTolerance <= 0)
          y = ClipperLib2.ClipperOffset.def_arc_tolerance;
        else if (this.ArcTolerance > Math.abs(delta) * ClipperLib2.ClipperOffset.def_arc_tolerance)
          y = Math.abs(delta) * ClipperLib2.ClipperOffset.def_arc_tolerance;
        else
          y = this.ArcTolerance;
        var steps = 3.14159265358979 / Math.acos(1 - y / Math.abs(delta));
        this.m_sin = Math.sin(ClipperLib2.ClipperOffset.two_pi / steps);
        this.m_cos = Math.cos(ClipperLib2.ClipperOffset.two_pi / steps);
        this.m_StepsPerRad = steps / ClipperLib2.ClipperOffset.two_pi;
        if (delta < 0)
          this.m_sin = -this.m_sin;
        for (var i = 0; i < this.m_polyNodes.ChildCount(); i++) {
          var node = this.m_polyNodes.Childs()[i];
          this.m_srcPoly = node.m_polygon;
          var len = this.m_srcPoly.length;
          if (len === 0 || delta <= 0 && (len < 3 || node.m_endtype !== ClipperLib2.EndType.etClosedPolygon))
            continue;
          this.m_destPoly = new Array();
          if (len === 1) {
            if (node.m_jointype === ClipperLib2.JoinType.jtRound) {
              var X = 1, Y = 0;
              for (var j = 1; j <= steps; j++) {
                this.m_destPoly.push(new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].X + X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].Y + Y * delta)));
                var X2 = X;
                X = X * this.m_cos - this.m_sin * Y;
                Y = X2 * this.m_sin + Y * this.m_cos;
              }
            } else {
              var X = -1, Y = -1;
              for (var j = 0; j < 4; ++j) {
                this.m_destPoly.push(new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].X + X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].Y + Y * delta)));
                if (X < 0)
                  X = 1;
                else if (Y < 0)
                  Y = 1;
                else
                  X = -1;
              }
            }
            this.m_destPolys.push(this.m_destPoly);
            continue;
          }
          this.m_normals.length = 0;
          for (var j = 0; j < len - 1; j++)
            this.m_normals.push(ClipperLib2.ClipperOffset.GetUnitNormal(this.m_srcPoly[j], this.m_srcPoly[j + 1]));
          if (node.m_endtype === ClipperLib2.EndType.etClosedLine || node.m_endtype === ClipperLib2.EndType.etClosedPolygon)
            this.m_normals.push(ClipperLib2.ClipperOffset.GetUnitNormal(this.m_srcPoly[len - 1], this.m_srcPoly[0]));
          else
            this.m_normals.push(new ClipperLib2.DoublePoint1(this.m_normals[len - 2]));
          if (node.m_endtype === ClipperLib2.EndType.etClosedPolygon) {
            var k = len - 1;
            for (var j = 0; j < len; j++)
              k = this.OffsetPoint(j, k, node.m_jointype);
            this.m_destPolys.push(this.m_destPoly);
          } else if (node.m_endtype === ClipperLib2.EndType.etClosedLine) {
            var k = len - 1;
            for (var j = 0; j < len; j++)
              k = this.OffsetPoint(j, k, node.m_jointype);
            this.m_destPolys.push(this.m_destPoly);
            this.m_destPoly = new Array();
            var n2 = this.m_normals[len - 1];
            for (var j = len - 1; j > 0; j--)
              this.m_normals[j] = new ClipperLib2.DoublePoint2(-this.m_normals[j - 1].X, -this.m_normals[j - 1].Y);
            this.m_normals[0] = new ClipperLib2.DoublePoint2(-n2.X, -n2.Y);
            k = 0;
            for (var j = len - 1; j >= 0; j--)
              k = this.OffsetPoint(j, k, node.m_jointype);
            this.m_destPolys.push(this.m_destPoly);
          } else {
            var k = 0;
            for (var j = 1; j < len - 1; ++j)
              k = this.OffsetPoint(j, k, node.m_jointype);
            var pt1;
            if (node.m_endtype === ClipperLib2.EndType.etOpenButt) {
              var j = len - 1;
              pt1 = new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_normals[j].X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_normals[j].Y * delta));
              this.m_destPoly.push(pt1);
              pt1 = new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X - this.m_normals[j].X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y - this.m_normals[j].Y * delta));
              this.m_destPoly.push(pt1);
            } else {
              var j = len - 1;
              k = len - 2;
              this.m_sinA = 0;
              this.m_normals[j] = new ClipperLib2.DoublePoint2(-this.m_normals[j].X, -this.m_normals[j].Y);
              if (node.m_endtype === ClipperLib2.EndType.etOpenSquare)
                this.DoSquare(j, k);
              else
                this.DoRound(j, k);
            }
            for (var j = len - 1; j > 0; j--)
              this.m_normals[j] = new ClipperLib2.DoublePoint2(-this.m_normals[j - 1].X, -this.m_normals[j - 1].Y);
            this.m_normals[0] = new ClipperLib2.DoublePoint2(-this.m_normals[1].X, -this.m_normals[1].Y);
            k = len - 1;
            for (var j = k - 1; j > 0; --j)
              k = this.OffsetPoint(j, k, node.m_jointype);
            if (node.m_endtype === ClipperLib2.EndType.etOpenButt) {
              pt1 = new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].X - this.m_normals[0].X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].Y - this.m_normals[0].Y * delta));
              this.m_destPoly.push(pt1);
              pt1 = new ClipperLib2.IntPoint2(ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].X + this.m_normals[0].X * delta), ClipperLib2.ClipperOffset.Round(this.m_srcPoly[0].Y + this.m_normals[0].Y * delta));
              this.m_destPoly.push(pt1);
            } else {
              k = 1;
              this.m_sinA = 0;
              if (node.m_endtype === ClipperLib2.EndType.etOpenSquare)
                this.DoSquare(0, 1);
              else
                this.DoRound(0, 1);
            }
            this.m_destPolys.push(this.m_destPoly);
          }
        }
      };
      ClipperLib2.ClipperOffset.prototype.Execute = function() {
        var a = arguments, ispolytree = a[0] instanceof ClipperLib2.PolyTree;
        if (!ispolytree) {
          var solution = a[0], delta = a[1];
          ClipperLib2.Clear(solution);
          this.FixOrientations();
          this.DoOffset(delta);
          var clpr = new ClipperLib2.Clipper(0);
          clpr.AddPaths(this.m_destPolys, ClipperLib2.PolyType.ptSubject, true);
          if (delta > 0) {
            clpr.Execute(ClipperLib2.ClipType.ctUnion, solution, ClipperLib2.PolyFillType.pftPositive, ClipperLib2.PolyFillType.pftPositive);
          } else {
            var r = ClipperLib2.Clipper.GetBounds(this.m_destPolys);
            var outer = new ClipperLib2.Path();
            outer.push(new ClipperLib2.IntPoint2(r.left - 10, r.bottom + 10));
            outer.push(new ClipperLib2.IntPoint2(r.right + 10, r.bottom + 10));
            outer.push(new ClipperLib2.IntPoint2(r.right + 10, r.top - 10));
            outer.push(new ClipperLib2.IntPoint2(r.left - 10, r.top - 10));
            clpr.AddPath(outer, ClipperLib2.PolyType.ptSubject, true);
            clpr.ReverseSolution = true;
            clpr.Execute(ClipperLib2.ClipType.ctUnion, solution, ClipperLib2.PolyFillType.pftNegative, ClipperLib2.PolyFillType.pftNegative);
            if (solution.length > 0)
              solution.splice(0, 1);
          }
        } else {
          var solution = a[0], delta = a[1];
          solution.Clear();
          this.FixOrientations();
          this.DoOffset(delta);
          var clpr = new ClipperLib2.Clipper(0);
          clpr.AddPaths(this.m_destPolys, ClipperLib2.PolyType.ptSubject, true);
          if (delta > 0) {
            clpr.Execute(ClipperLib2.ClipType.ctUnion, solution, ClipperLib2.PolyFillType.pftPositive, ClipperLib2.PolyFillType.pftPositive);
          } else {
            var r = ClipperLib2.Clipper.GetBounds(this.m_destPolys);
            var outer = new ClipperLib2.Path();
            outer.push(new ClipperLib2.IntPoint2(r.left - 10, r.bottom + 10));
            outer.push(new ClipperLib2.IntPoint2(r.right + 10, r.bottom + 10));
            outer.push(new ClipperLib2.IntPoint2(r.right + 10, r.top - 10));
            outer.push(new ClipperLib2.IntPoint2(r.left - 10, r.top - 10));
            clpr.AddPath(outer, ClipperLib2.PolyType.ptSubject, true);
            clpr.ReverseSolution = true;
            clpr.Execute(ClipperLib2.ClipType.ctUnion, solution, ClipperLib2.PolyFillType.pftNegative, ClipperLib2.PolyFillType.pftNegative);
            if (solution.ChildCount() === 1 && solution.Childs()[0].ChildCount() > 0) {
              var outerNode = solution.Childs()[0];
              solution.Childs()[0] = outerNode.Childs()[0];
              solution.Childs()[0].m_Parent = solution;
              for (var i = 1; i < outerNode.ChildCount(); i++)
                solution.AddChild(outerNode.Childs()[i]);
            } else
              solution.Clear();
          }
        }
      };
      ClipperLib2.ClipperOffset.prototype.OffsetPoint = function(j, k, jointype) {
        this.m_sinA = this.m_normals[k].X * this.m_normals[j].Y - this.m_normals[j].X * this.m_normals[k].Y;
        if (Math.abs(this.m_sinA * this.m_delta) < 1) {
          var cosA = this.m_normals[k].X * this.m_normals[j].X + this.m_normals[j].Y * this.m_normals[k].Y;
          if (cosA > 0) {
            this.m_destPoly.push(new ClipperLib2.IntPoint2(
              ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_normals[k].X * this.m_delta),
              ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_normals[k].Y * this.m_delta)
            ));
            return k;
          }
        } else if (this.m_sinA > 1)
          this.m_sinA = 1;
        else if (this.m_sinA < -1)
          this.m_sinA = -1;
        if (this.m_sinA * this.m_delta < 0) {
          this.m_destPoly.push(new ClipperLib2.IntPoint2(
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_normals[k].X * this.m_delta),
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_normals[k].Y * this.m_delta)
          ));
          this.m_destPoly.push(new ClipperLib2.IntPoint1(this.m_srcPoly[j]));
          this.m_destPoly.push(new ClipperLib2.IntPoint2(
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_normals[j].X * this.m_delta),
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_normals[j].Y * this.m_delta)
          ));
        } else
          switch (jointype) {
            case ClipperLib2.JoinType.jtMiter: {
              var r = 1 + (this.m_normals[j].X * this.m_normals[k].X + this.m_normals[j].Y * this.m_normals[k].Y);
              if (r >= this.m_miterLim)
                this.DoMiter(j, k, r);
              else
                this.DoSquare(j, k);
              break;
            }
            case ClipperLib2.JoinType.jtSquare:
              this.DoSquare(j, k);
              break;
            case ClipperLib2.JoinType.jtRound:
              this.DoRound(j, k);
              break;
          }
        k = j;
        return k;
      };
      ClipperLib2.ClipperOffset.prototype.DoSquare = function(j, k) {
        var dx = Math.tan(Math.atan2(
          this.m_sinA,
          this.m_normals[k].X * this.m_normals[j].X + this.m_normals[k].Y * this.m_normals[j].Y
        ) / 4);
        this.m_destPoly.push(new ClipperLib2.IntPoint2(
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_delta * (this.m_normals[k].X - this.m_normals[k].Y * dx)),
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_delta * (this.m_normals[k].Y + this.m_normals[k].X * dx))
        ));
        this.m_destPoly.push(new ClipperLib2.IntPoint2(
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_delta * (this.m_normals[j].X + this.m_normals[j].Y * dx)),
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_delta * (this.m_normals[j].Y - this.m_normals[j].X * dx))
        ));
      };
      ClipperLib2.ClipperOffset.prototype.DoMiter = function(j, k, r) {
        var q = this.m_delta / r;
        this.m_destPoly.push(new ClipperLib2.IntPoint2(
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + (this.m_normals[k].X + this.m_normals[j].X) * q),
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + (this.m_normals[k].Y + this.m_normals[j].Y) * q)
        ));
      };
      ClipperLib2.ClipperOffset.prototype.DoRound = function(j, k) {
        var a = Math.atan2(
          this.m_sinA,
          this.m_normals[k].X * this.m_normals[j].X + this.m_normals[k].Y * this.m_normals[j].Y
        );
        var steps = Math.max(ClipperLib2.Cast_Int32(ClipperLib2.ClipperOffset.Round(this.m_StepsPerRad * Math.abs(a))), 1);
        var X = this.m_normals[k].X, Y = this.m_normals[k].Y, X2;
        for (var i = 0; i < steps; ++i) {
          this.m_destPoly.push(new ClipperLib2.IntPoint2(
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + X * this.m_delta),
            ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + Y * this.m_delta)
          ));
          X2 = X;
          X = X * this.m_cos - this.m_sin * Y;
          Y = X2 * this.m_sin + Y * this.m_cos;
        }
        this.m_destPoly.push(new ClipperLib2.IntPoint2(
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].X + this.m_normals[j].X * this.m_delta),
          ClipperLib2.ClipperOffset.Round(this.m_srcPoly[j].Y + this.m_normals[j].Y * this.m_delta)
        ));
      };
      ClipperLib2.Error = function(message) {
        try {
          throw new Error(message);
        } catch (err) {
          alert(err.message);
        }
      };
      ClipperLib2.JS = {};
      ClipperLib2.JS.AreaOfPolygon = function(poly, scale) {
        if (!scale) scale = 1;
        return ClipperLib2.Clipper.Area(poly) / (scale * scale);
      };
      ClipperLib2.JS.AreaOfPolygons = function(poly, scale) {
        if (!scale) scale = 1;
        var area = 0;
        for (var i = 0; i < poly.length; i++) {
          area += ClipperLib2.Clipper.Area(poly[i]);
        }
        return area / (scale * scale);
      };
      ClipperLib2.JS.BoundsOfPath = function(path, scale) {
        return ClipperLib2.JS.BoundsOfPaths([path], scale);
      };
      ClipperLib2.JS.BoundsOfPaths = function(paths, scale) {
        if (!scale) scale = 1;
        var bounds = ClipperLib2.Clipper.GetBounds(paths);
        bounds.left /= scale;
        bounds.bottom /= scale;
        bounds.right /= scale;
        bounds.top /= scale;
        return bounds;
      };
      ClipperLib2.JS.Clean = function(polygon, delta) {
        if (!(polygon instanceof Array)) return [];
        var isPolygons = polygon[0] instanceof Array;
        var polygon = ClipperLib2.JS.Clone(polygon);
        if (typeof delta !== "number" || delta === null) {
          ClipperLib2.Error("Delta is not a number in Clean().");
          return polygon;
        }
        if (polygon.length === 0 || polygon.length === 1 && polygon[0].length === 0 || delta < 0) return polygon;
        if (!isPolygons) polygon = [polygon];
        var k_length = polygon.length;
        var len, poly, result, d, p, j, i;
        var results = [];
        for (var k = 0; k < k_length; k++) {
          poly = polygon[k];
          len = poly.length;
          if (len === 0) continue;
          else if (len < 3) {
            result = poly;
            results.push(result);
            continue;
          }
          result = poly;
          d = delta * delta;
          p = poly[0];
          j = 1;
          for (i = 1; i < len; i++) {
            if ((poly[i].X - p.X) * (poly[i].X - p.X) + (poly[i].Y - p.Y) * (poly[i].Y - p.Y) <= d)
              continue;
            result[j] = poly[i];
            p = poly[i];
            j++;
          }
          p = poly[j - 1];
          if ((poly[0].X - p.X) * (poly[0].X - p.X) + (poly[0].Y - p.Y) * (poly[0].Y - p.Y) <= d)
            j--;
          if (j < len)
            result.splice(j, len - j);
          if (result.length) results.push(result);
        }
        if (!isPolygons && results.length) results = results[0];
        else if (!isPolygons && results.length === 0) results = [];
        else if (isPolygons && results.length === 0) results = [
          []
        ];
        return results;
      };
      ClipperLib2.JS.Clone = function(polygon) {
        if (!(polygon instanceof Array)) return [];
        if (polygon.length === 0) return [];
        else if (polygon.length === 1 && polygon[0].length === 0) return [
          []
        ];
        var isPolygons = polygon[0] instanceof Array;
        if (!isPolygons) polygon = [polygon];
        var len = polygon.length, plen, i, j, result;
        var results = new Array(len);
        for (i = 0; i < len; i++) {
          plen = polygon[i].length;
          result = new Array(plen);
          for (j = 0; j < plen; j++) {
            result[j] = {
              X: polygon[i][j].X,
              Y: polygon[i][j].Y
            };
          }
          results[i] = result;
        }
        if (!isPolygons) results = results[0];
        return results;
      };
      ClipperLib2.JS.Lighten = function(polygon, tolerance) {
        if (!(polygon instanceof Array)) return [];
        if (typeof tolerance !== "number" || tolerance === null) {
          ClipperLib2.Error("Tolerance is not a number in Lighten().");
          return ClipperLib2.JS.Clone(polygon);
        }
        if (polygon.length === 0 || polygon.length === 1 && polygon[0].length === 0 || tolerance < 0) {
          return ClipperLib2.JS.Clone(polygon);
        }
        var isPolygons = polygon[0] instanceof Array;
        if (!isPolygons) polygon = [polygon];
        var i, j, poly, k, poly2, plen, A, B, P, d, rem, addlast;
        var bxax, byay, l, ax, ay;
        var len = polygon.length;
        var toleranceSq = tolerance * tolerance;
        var results = [];
        for (i = 0; i < len; i++) {
          poly = polygon[i];
          plen = poly.length;
          if (plen === 0) continue;
          for (k = 0; k < 1e6; k++) {
            poly2 = [];
            plen = poly.length;
            if (poly[plen - 1].X !== poly[0].X || poly[plen - 1].Y !== poly[0].Y) {
              addlast = 1;
              poly.push(
                {
                  X: poly[0].X,
                  Y: poly[0].Y
                }
              );
              plen = poly.length;
            } else addlast = 0;
            rem = [];
            for (j = 0; j < plen - 2; j++) {
              A = poly[j];
              P = poly[j + 1];
              B = poly[j + 2];
              ax = A.X;
              ay = A.Y;
              bxax = B.X - ax;
              byay = B.Y - ay;
              if (bxax !== 0 || byay !== 0) {
                l = ((P.X - ax) * bxax + (P.Y - ay) * byay) / (bxax * bxax + byay * byay);
                if (l > 1) {
                  ax = B.X;
                  ay = B.Y;
                } else if (l > 0) {
                  ax += bxax * l;
                  ay += byay * l;
                }
              }
              bxax = P.X - ax;
              byay = P.Y - ay;
              d = bxax * bxax + byay * byay;
              if (d <= toleranceSq) {
                rem[j + 1] = 1;
                j++;
              }
            }
            poly2.push(
              {
                X: poly[0].X,
                Y: poly[0].Y
              }
            );
            for (j = 1; j < plen - 1; j++)
              if (!rem[j]) poly2.push(
                {
                  X: poly[j].X,
                  Y: poly[j].Y
                }
              );
            poly2.push(
              {
                X: poly[plen - 1].X,
                Y: poly[plen - 1].Y
              }
            );
            if (addlast) poly.pop();
            if (!rem.length) break;
            else poly = poly2;
          }
          plen = poly2.length;
          if (poly2[plen - 1].X === poly2[0].X && poly2[plen - 1].Y === poly2[0].Y) {
            poly2.pop();
          }
          if (poly2.length > 2)
            results.push(poly2);
        }
        if (!isPolygons) {
          results = results[0];
        }
        if (typeof results === "undefined") {
          results = [];
        }
        return results;
      };
      ClipperLib2.JS.PerimeterOfPath = function(path, closed, scale) {
        if (typeof path === "undefined") return 0;
        var sqrt = Math.sqrt;
        var perimeter = 0;
        var p1, p2, p1x = 0, p1y = 0, p2x = 0, p2y = 0;
        var j = path.length;
        if (j < 2) return 0;
        if (closed) {
          path[j] = path[0];
          j++;
        }
        while (--j) {
          p1 = path[j];
          p1x = p1.X;
          p1y = p1.Y;
          p2 = path[j - 1];
          p2x = p2.X;
          p2y = p2.Y;
          perimeter += sqrt((p1x - p2x) * (p1x - p2x) + (p1y - p2y) * (p1y - p2y));
        }
        if (closed) path.pop();
        return perimeter / scale;
      };
      ClipperLib2.JS.PerimeterOfPaths = function(paths, closed, scale) {
        if (!scale) scale = 1;
        var perimeter = 0;
        for (var i = 0; i < paths.length; i++) {
          perimeter += ClipperLib2.JS.PerimeterOfPath(paths[i], closed, scale);
        }
        return perimeter;
      };
      ClipperLib2.JS.ScaleDownPath = function(path, scale) {
        var i, p;
        if (!scale) scale = 1;
        i = path.length;
        while (i--) {
          p = path[i];
          p.X = p.X / scale;
          p.Y = p.Y / scale;
        }
      };
      ClipperLib2.JS.ScaleDownPaths = function(paths, scale) {
        var i, j, p;
        if (!scale) scale = 1;
        i = paths.length;
        while (i--) {
          j = paths[i].length;
          while (j--) {
            p = paths[i][j];
            p.X = p.X / scale;
            p.Y = p.Y / scale;
          }
        }
      };
      ClipperLib2.JS.ScaleUpPath = function(path, scale) {
        var i, p, round = Math.round;
        if (!scale) scale = 1;
        i = path.length;
        while (i--) {
          p = path[i];
          p.X = round(p.X * scale);
          p.Y = round(p.Y * scale);
        }
      };
      ClipperLib2.JS.ScaleUpPaths = function(paths, scale) {
        var i, j, p, round = Math.round;
        if (!scale) scale = 1;
        i = paths.length;
        while (i--) {
          j = paths[i].length;
          while (j--) {
            p = paths[i][j];
            p.X = round(p.X * scale);
            p.Y = round(p.Y * scale);
          }
        }
      };
      ClipperLib2.ExPolygons = function() {
        return [];
      };
      ClipperLib2.ExPolygon = function() {
        this.outer = null;
        this.holes = null;
      };
      ClipperLib2.JS.AddOuterPolyNodeToExPolygons = function(polynode, expolygons) {
        var ep = new ClipperLib2.ExPolygon();
        ep.outer = polynode.Contour();
        var childs = polynode.Childs();
        var ilen = childs.length;
        ep.holes = new Array(ilen);
        var node, n2, i, j, childs2, jlen;
        for (i = 0; i < ilen; i++) {
          node = childs[i];
          ep.holes[i] = node.Contour();
          for (j = 0, childs2 = node.Childs(), jlen = childs2.length; j < jlen; j++) {
            n2 = childs2[j];
            ClipperLib2.JS.AddOuterPolyNodeToExPolygons(n2, expolygons);
          }
        }
        expolygons.push(ep);
      };
      ClipperLib2.JS.ExPolygonsToPaths = function(expolygons) {
        var a, i, alen, ilen;
        var paths = new ClipperLib2.Paths();
        for (a = 0, alen = expolygons.length; a < alen; a++) {
          paths.push(expolygons[a].outer);
          for (i = 0, ilen = expolygons[a].holes.length; i < ilen; i++) {
            paths.push(expolygons[a].holes[i]);
          }
        }
        return paths;
      };
      ClipperLib2.JS.PolyTreeToExPolygons = function(polytree) {
        var expolygons = new ClipperLib2.ExPolygons();
        var node, i, childs, ilen;
        for (i = 0, childs = polytree.Childs(), ilen = childs.length; i < ilen; i++) {
          node = childs[i];
          ClipperLib2.JS.AddOuterPolyNodeToExPolygons(node, expolygons);
        }
        return expolygons;
      };
    })();
  }
});

// <stdin>
var stdin_exports = {};
__export(stdin_exports, {
  ALL_LAYERS: () => ALL_LAYERS,
  DEFAULT_PRINT: () => DEFAULT_PRINT,
  EVIDENCE_LABEL: () => EVIDENCE_LABEL,
  FITS: () => FITS,
  FORMULA_ROWS: () => FORMULA_ROWS,
  LAYERS: () => LAYERS,
  MEASURE_FIELDS: () => MEASURE_FIELDS,
  PARAM_FIELDS: () => PARAM_FIELDS,
  PIECE_DEFINITIONS: () => PIECE_DEFINITIONS,
  PRINT_LAYERS: () => PRINT_LAYERS,
  SIZES: () => SIZES,
  SOURCES: () => SOURCES,
  STYLES: () => STYLES,
  allCutLines: () => allCutLines,
  assertExportable: () => assertExportable,
  auditDraft: () => auditDraft,
  baseProvenance: () => baseProvenance,
  buildScene: () => buildScene,
  changeFit: () => changeFit,
  changeSize: () => changeSize,
  createProject: () => createProject,
  cutLine: () => cutLine,
  draftShirt: () => draftShirt,
  exportPdf: () => exportPdf,
  exportSvg: () => exportSvg,
  fa: () => fa,
  figureType: () => figureType,
  fitParameters: () => fitParameters,
  itemsBox: () => itemsBox,
  paperSize: () => paperSize,
  planTiles: () => planTiles,
  pointInside: () => pointInside,
  printLayers: () => printLayers,
  rawWidths: () => rawWidths,
  sectionWidth: () => sectionWidth,
  selfCrosses: () => selfCrosses,
  standardMeasures: () => standardMeasures,
  svgPath: () => svgPath,
  textBox: () => textBox,
  validateProject: () => validateProject,
  xml: () => xml
});
module.exports = __toCommonJS(stdin_exports);

// olgoo/shirt-mueller/src/core/fields.ts
var EVIDENCE_LABEL = { document: "\u0633\u0646\u062F", source: "\u0645\u0646\u0628\u0639", assumption: "\u0641\u0631\u0636" };
var SOURCES = {
  shirts: { title: "M. M\xFCller & Sohn \xB7 Pattern Construction for Shirts", url: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/", note: "\u0645\u0686 \u06F6\u060C \u062F\u0648 \u067E\u06CC\u0644\u06CC \u06F2\u066B\u06F5\u060C \u0686\u0627\u06A9 \u06F1\u06F2\u060C \u067E\u0627\u06CC\u0647 \u06F3\u066B\u06F2 \u0648 \u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u06F4\u066B\u06F2\u061B \u0627\u06CC\u0646 \u0645\u0642\u0627\u062F\u06CC\u0631 \u0627\u0632 \u0645\u062F\u0644 \u0631\u06AF\u0644\u0627\u0646 \u0622\u0632\u0627\u062F\u0646\u062F\u060C \u0646\u0647 \u0645\u062E\u062A\u0635\u0627\u062A \u0628\u0644\u0648\u06A9 \u06A9\u0644\u0627\u0633\u06CC\u06A9." },
  conductors: { title: "M. M\xFCller & Sohn \xB7 Dress Shirts for Musicians and Conductors", url: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/", note: "\u0633\u062C\u0627\u0641 \u06F3\u060C \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u06F1\u066B\u06F5\u060C \u062F\u06A9\u0645\u0647\u0654 \u0627\u0648\u0644 \u06F6 \u0648 \u0641\u0627\u0635\u0644\u0647\u0654 \u06F9\u066B\u06F5\u061B \u06A9\u0646\u062A\u0631\u0644 \u0637\u0648\u0644 \u06CC\u0642\u0647 \u062F\u0631 CB." },
  charts: { title: "M. M\xFCller & Sohn \xB7 Measurement Charts for Men\u2019s Wear", url: "https://www.muellerundsohn.com/en/shop/measurement-charts-for-mens-wear/", note: "\u062A\u0623\u06CC\u06CC\u062F \u062A\u0641\u0627\u0648\u062A \u062F\u0648\u0631 \u06AF\u0631\u062F\u0646 \u0648 \u062F\u0648\u0631 \u062E\u0637 \u06CC\u0642\u0647\u061B \u0627\u0639\u062F\u0627\u062F \u06A9\u0627\u0645\u0644 \u062C\u062F\u0627\u0648\u0644 A \u0648 B \u0641\u0642\u0637 \u0627\u0632 \u0633\u0646\u062F \u06A9\u0627\u0631\u0628\u0631 \u0631\u0648\u0646\u0648\u06CC\u0633\u06CC \u0634\u062F\u0647\u200C\u0627\u0646\u062F." },
  sleeves: { title: "Werdedesigner \xB7 Basiswissen", url: "https://www.werdedesigner.com/basiswissen/", note: "\u0622\u0633\u062A\u06CC\u0646 \u0646\u0627\u0645\u062A\u0642\u0627\u0631\u0646 \u0648 \u0644\u0632\u0648\u0645 \u0686\u0631\u062A \u062C\u0644\u0648 \u0648 \u067E\u0634\u062A. \u0628\u062D\u062B \u0622\u0632\u0627\u062F\u06CC \u0628\u0644\u0648\u06A9 \u0632\u0646\u0627\u0646\u0647\u060C \u062F\u0644\u06CC\u0644 \u0631\u062F \u06CC\u0627 \u0627\u062B\u0628\u0627\u062A \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0633\u0646 \u067E\u06CC\u0631\u0627\u0647\u0646 \u0646\u06CC\u0633\u062A." },
  ease: { title: "Werdedesigner \xB7 Zugaben", url: "https://www.werdedesigner.com/zugaben/", note: "\u0622\u0632\u0627\u062F\u06CC \u062A\u0627\u0628\u0639 \u0645\u062F\u0644\u060C \u0645\u0627\u062F\u0647 \u0648 \u067E\u0631\u0648 \u0627\u0633\u062A\u061B \u0645\u0642\u062F\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC \u0628\u0631\u0627\u06CC \u0628\u0627\u0633\u0646 \u067E\u06CC\u0631\u0627\u0647\u0646 \u062A\u0639\u06CC\u06CC\u0646 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." }
};
var doc = "\u0627\u0632 \u0633\u0646\u062F \u067E\u06CC\u0648\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u061B \u0645\u062A\u0646 \u06A9\u0627\u0645\u0644 \u0635\u0641\u062D\u0647\u0654 \u06F4\u06F9 \u0628\u0647\u200C\u0637\u0648\u0631 \u0645\u0633\u062A\u0642\u0644 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A.";
var MEASURE_FIELDS = [
  { key: "height", label: "\u0642\u062F \u06A9\u0644", min: 145, max: 210, evidence: "document", reason: doc },
  { key: "chest", label: "\u062F\u0648\u0631 \u0633\u06CC\u0646\u0647", min: 76, max: 160, evidence: "document", reason: "\u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646\u060C \u0628\u062F\u0648\u0646 \u0622\u0632\u0627\u062F\u06CC\u061B \u0645\u062A\u0631 \u0627\u0641\u0642\u06CC \u0632\u06CC\u0631 \u0628\u063A\u0644." },
  { key: "waist", label: "\u062F\u0648\u0631 \u06A9\u0645\u0631", min: 60, max: 175, evidence: "document", reason: "\u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u062F\u0631 \u06A9\u0645\u0631 \u0637\u0628\u06CC\u0639\u06CC\u061B \u0634\u06A9\u0645 \u0631\u0627 \u062F\u0627\u062E\u0644 \u0646\u06A9\u0634\u06CC\u062F." },
  { key: "hip", label: "\u062F\u0648\u0631 \u0628\u0627\u0633\u0646", min: 76, max: 180, evidence: "document", reason: "\u0628\u0631\u062C\u0633\u062A\u0647\u200C\u062A\u0631\u06CC\u0646 \u0642\u0633\u0645\u062A \u0646\u0634\u06CC\u0645\u0646\u060C \u0628\u062F\u0648\u0646 \u0622\u0632\u0627\u062F\u06CC." },
  { key: "neck_girth", label: "\u062F\u0648\u0631 \u06AF\u0631\u062F\u0646", short: "neck_girth", min: 30, max: 58, evidence: "document", reason: "\u062F\u0648\u0631 \u06AF\u0631\u062F\u0646 \u0628\u062F\u0646\u061B \u0628\u0627 \u062F\u0648\u0631 \u062E\u0637 \u06CC\u0642\u0647 \u0645\u062A\u0641\u0627\u0648\u062A \u0627\u0633\u062A. \u062C\u062F\u0648\u0644 A \u0627\u06CC\u0646 \u0633\u062A\u0648\u0646 \u0631\u0627 \u0646\u062F\u0627\u0631\u062F." },
  { key: "sleeve_length", label: "\u0642\u062F \u0622\u0633\u062A\u06CC\u0646", min: 45, max: 85, evidence: "document", reason: "\u0627\u0632 \u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0645\u0686\u061B \u0627\u0631\u062A\u0641\u0627\u0639 \u0645\u0686 \u0627\u0632 \u0627\u0644\u06AF\u0648\u06CC \u0622\u0633\u062A\u06CC\u0646 \u06A9\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "shirt_length", label: "\u0642\u062F \u067E\u06CC\u0631\u0627\u0647\u0646", min: 60, max: 105, evidence: "assumption", reason: "\u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0645\u0633\u062A\u0642\u0644: \u06F0\u066B\u06F4\u06F3 \u0642\u062F \u06A9\u0644\u060C \u06AF\u0631\u062F \u0634\u062F\u0647\u061B \u0627\u0632 \u0645\u0647\u0631\u0647\u0654 \u06AF\u0631\u062F\u0646 \u062A\u0627 \u067E\u0627\u06CC\u06CC\u0646 \u0648\u0633\u0637 \u067E\u0634\u062A. \u0631\u0648\u06CC \u0628\u062F\u0646 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F." },
  { key: "back_waist_length", label: "\u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647\u0654 \u067E\u0634\u062A", min: 34, max: 57, evidence: "document", reason: "\u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0642\u062F \u06A9\u0644 \xF7 \u06F4\u061B \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0648\u0627\u0642\u0639\u06CC \u0628\u062F\u0646 \u0627\u0648\u0644\u0648\u06CC\u062A \u062F\u0627\u0631\u062F." },
  { key: "front_waist_length", label: "\u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647\u0654 \u062C\u0644\u0648", min: 34, max: 62, evidence: "assumption", reason: "\u0627\u0628\u062A\u062F\u0627 \u0628\u0631\u0627\u0628\u0631 \u0642\u062F \u067E\u0634\u062A. \u0627\u062E\u062A\u0644\u0627\u0641 \u0628\u0627 \u0642\u062F \u067E\u0634\u062A \u0628\u0647 \u0627\u0641\u0632\u0648\u0646\u0647\u0654 \u0637\u0648\u0644 CF \u0632\u06CC\u0631 \u062D\u0644\u0642\u0647 \u062A\u0628\u062F\u06CC\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0646\u0647 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0634\u0627\u0646\u0647\u061B \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0648 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u067E\u0631\u0648 \u0627\u0633\u062A." },
  { key: "shoulder_length", label: "\u0637\u0648\u0644 \u0633\u0631\u0634\u0627\u0646\u0647", min: 10, max: 23, evidence: "assumption", reason: "\u067E\u06CC\u0634\u200C\u0641\u0631\u0636: \u0633\u06CC\u0646\u0647 \xF7 \u06F1\u06F0 + \u06F4\u066B\u06F5. \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u06AF\u0631\u062F\u0646 \u062A\u0627 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0633\u0631\u0634\u0627\u0646\u0647 \u0631\u0627 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u06A9\u0646\u06CC\u062F." },
  { key: "shoulder_drop", label: "\u0627\u0641\u062A \u0633\u0631\u0634\u0627\u0646\u0647", min: 1, max: 7, evidence: "assumption", reason: "\u0627\u0641\u062A \u0639\u0645\u0648\u062F\u06CC \u06F3\u066B\u06F5\u061B \u0637\u0648\u0644 \u0645\u0648\u0631\u0628 \u0647\u0631 \u062F\u0648 \u0634\u0627\u0646\u0647 \u062F\u0642\u06CC\u0642\u0627\u064B \u0627\u0632 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0633\u0631\u0634\u0627\u0646\u0647 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "bicep_girth", label: "\u062F\u0648\u0631 \u0628\u0627\u0632\u0648", min: 22, max: 60, evidence: "assumption", reason: "\u062F\u0631 A: \u0628\u0631\u0622\u0648\u0631\u062F \u0645\u0633\u062A\u0642\u0644 \u06F0\u066B\u06F2 \u0633\u06CC\u0646\u0647 + \u06F1\u06F3. \u062F\u0631 B: \u062F\u0627\u062F\u0647\u0654 \u0633\u0646\u062F. \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "wrist_girth", label: "\u062F\u0648\u0631 \u0645\u0686", min: 13, max: 28, evidence: "assumption", reason: "\u062C\u062F\u0648\u0644 A \u0641\u0627\u0642\u062F \u0627\u06CC\u0646 \u0627\u0646\u062F\u0627\u0632\u0647 \u0627\u0633\u062A\u061B \u0645\u0642\u062F\u0627\u0631 \u0622\u063A\u0627\u0632\u06CC\u0646 \u0645\u0633\u062A\u0642\u0644 \u06F1\u06F7\u066B\u06F5 + \u06F0\u066B\u06F1(\u0633\u0627\u06CC\u0632\u2212\u06F5\u06F0)." },
  { key: "neckline_girth", label: "\u062F\u0648\u0631 \u062E\u0637 \u06CC\u0642\u0647\u0654 \u0645\u0631\u062C\u0639", short: "neckline_girth", min: 32, max: 65, evidence: "assumption", reason: "A: \u06AF\u0631\u062F\u0646 + \u06F3\u066B\u06F5 \u0628\u0647\u200C\u0639\u0646\u0648\u0627\u0646 \u0645\u0631\u062C\u0639 \u0645\u0633\u062A\u0642\u0644. B: \u0633\u062A\u0648\u0646 Ng \u0633\u0646\u062F. \u0641\u0642\u0637 \u0628\u0631\u0627\u06CC \u0645\u0642\u0627\u06CC\u0633\u0647\u061B \u06CC\u0642\u0647 \u0627\u0632 \u0647\u0646\u062F\u0633\u0647\u0654 \u0648\u0627\u0642\u0639\u06CC \u062A\u0646\u0647 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "waist_to_hip", label: "\u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646", min: 14, max: 26, evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u0627\u0632 \u06F2\u06F0\u061B \u0641\u0627\u0635\u0644\u0647\u0654 \u0639\u0645\u0648\u062F\u06CC \u06A9\u0645\u0631 \u0637\u0628\u06CC\u0639\u06CC \u062A\u0627 \u062E\u0637 \u0628\u0627\u0633\u0646 \u0631\u0627 \u0631\u0648\u06CC \u0628\u062F\u0646 \u0628\u0633\u0646\u062C\u06CC\u062F." },
  { key: "measured_scye_depth", label: "\u0639\u0645\u0642 \u062D\u0644\u0642\u0647\u0654 \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC\u200C\u0634\u062F\u0647", min: 0, max: 35, evidence: "document", reason: "\u0635\u0641\u0631 \u06CC\u0639\u0646\u06CC \u0641\u0631\u0645\u0648\u0644 \u0633\u06CC\u0646\u0647 \xF7 \u06F1\u06F0 + \u06F1\u06F2\u061B \u062F\u0631 \u063A\u06CC\u0631 \u0627\u06CC\u0646 \u0635\u0648\u0631\u062A \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u0628\u0627 \u0646\u0648\u0627\u0631 \u0645\u0642\u0648\u0627\u06CC\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "measured_back_width", label: "\u06A9\u0627\u0631\u0648\u0631 \u06A9\u0627\u0645\u0644 \u067E\u0634\u062A", min: 0, max: 60, evidence: "document", reason: "\u0635\u0641\u0631 \u06CC\u0639\u0646\u06CC \u0641\u0631\u0645\u0648\u0644 \u062E\u0627\u0645. \u0645\u0642\u062F\u0627\u0631 \u063A\u06CC\u0631\u0635\u0641\u0631\u060C \u0639\u0631\u0636 \u06A9\u0627\u0645\u0644 \u06A9\u062A\u0641 \u0628\u06CC\u0646 \u062F\u0648 \u062D\u0644\u0642\u0647 \u0627\u0633\u062A\u061B \u062F\u0631 \u0645\u062D\u0627\u0633\u0628\u0647 \u0646\u0635\u0641 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "front_neck_depth", label: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u062C\u0644\u0648", min: 5, max: 14, evidence: "assumption", reason: "\u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u06AF\u0631\u062F\u0646 \xF7 \u06F6 + \u06F2\u066B\u06F7\u06F5. \u0634\u06A9\u0644 \u0631\u0628\u0639\u200C\u0628\u06CC\u0636\u06CC \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A\u061B \u0645\u062E\u062A\u0635\u0627\u062A \u0635\u0641\u062D\u0647\u0654 \u06F4\u06F9 \u0646\u06CC\u0633\u062A." },
  { key: "back_neck_depth", label: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u067E\u0634\u062A", min: 1, max: 5, evidence: "assumption", reason: "\u06AF\u0648\u062F\u06CC \u06F2 \u0627\u0632 \u062E\u0637 \u067E\u0627\u06CC\u0647\u061B \u067E\u0633 \u0627\u0632 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0645\u0648\u0627\u0632\u06CC \u0634\u0627\u0646\u0647\u060C \u0645\u0646\u062D\u0646\u06CC \u067E\u0634\u062A \u062F\u0648\u0628\u0627\u0631\u0647 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." }
];
var PARAM_FIELDS = [
  { key: "chest_half_ease", label: "\u0622\u0632\u0627\u062F\u06CC \u0646\u0635\u0641 \u0633\u06CC\u0646\u0647", min: 4, max: 9, evidence: "document", reason: "\u062C\u0630\u0628 \u06F4\u2013\u06F6\u060C \u0645\u0639\u0645\u0648\u0644\u06CC \u06F6\u066B\u06F5\u2013\u06F8\u066B\u06F5 \u0648 \u0622\u0632\u0627\u062F \u062D\u062F\u0648\u062F \u06F9\u061B \u0631\u0648\u06CC \u06A9\u0644 \u062F\u0648\u0631 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u0627\u0633\u062A." },
  { key: "waist_ease", label: "\u0622\u0632\u0627\u062F\u06CC \u06A9\u0644 \u06A9\u0645\u0631", min: 4, max: 30, evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u062C\u0630\u0628 \u06F1\u06F0\u060C \u0645\u0639\u0645\u0648\u0644\u06CC \u06F1\u06F4\u060C \u0622\u0632\u0627\u062F \u06F1\u06F8\u061B \u0635\u0631\u0641\u0627\u064B \u0647\u062F\u0641 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647\u0654 \u0642\u0627\u0628\u0644 \u0648\u06CC\u0631\u0627\u06CC\u0634." },
  { key: "hip_ease", label: "\u0622\u0632\u0627\u062F\u06CC \u06A9\u0644 \u0628\u0627\u0633\u0646", min: 4, max: 32, evidence: "assumption", reason: "\u0627\u0628\u0647\u0627\u0645 \u0633\u0646\u062F \u062D\u0644\u200C\u0646\u0634\u062F\u0647 \u062F\u0631 \u0645\u0646\u0628\u0639 \u0627\u0648\u0644\u06CC\u0647\u061B \u06F1\u06F6 \u0631\u0648\u06CC \u06A9\u0644 \u062F\u0648\u0631 \u0642\u0627\u0646\u0648\u0646 \u0627\u062C\u0628\u0627\u0631\u06CC \u0646\u06CC\u0633\u062A. \u0634\u0631\u0648\u0639 \u06F1\u06F0 / \u06F1\u06F4 / \u06F1\u06F8 \u0648 \u0622\u0632\u0645\u0648\u0646 \u0645\u062A\u0642\u0627\u0644." },
  { key: "bicep_ease", label: "\u062D\u062F\u0627\u0642\u0644 \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648", min: 2, max: 12, evidence: "assumption", reason: "\u062D\u062F\u0627\u0642\u0644 \u0647\u062F\u0641 \u0639\u0631\u0636 \u0628\u0627\u0632\u0648\u061B \u0627\u06AF\u0631 \u0628\u0627 \u062D\u0644\u0642\u0647 \u0648 \u062A\u0627\u062C \u0633\u0627\u0632\u06AF\u0627\u0631 \u0646\u0628\u0627\u0634\u062F\u060C \u0635\u062F\u0648\u0631 \u062E\u0631\u0648\u062C\u06CC \u0645\u0633\u062F\u0648\u062F \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "cuff_ease", label: "\u0622\u0632\u0627\u062F\u06CC \u06A9\u0644 \u0645\u0686", min: 3, max: 9, evidence: "assumption", reason: "\u06F5 \u0628\u0631\u0627\u06CC \u0631\u0627\u062D\u062A\u06CC \u0645\u0686\u061B \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0645\u0686 \u062C\u062F\u0627 \u0627\u0641\u0632\u0648\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "cap_ease", label: "\u062E\u0648\u0631\u062F \u06A9\u0644 \u062A\u0627\u062C \u0622\u0633\u062A\u06CC\u0646", min: 0, max: 2, evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F0\u066B\u06F5 \u0628\u0631\u0627\u06CC \u067E\u0627\u0631\u0686\u0647\u0654 \u067E\u06CC\u0631\u0627\u0647\u0646\u06CC\u061B \u0628\u0647 \u062C\u0644\u0648 \u06F4\u06F0\u066A \u0648 \u067E\u0634\u062A \u06F6\u06F0\u066A\u060C \u0641\u0642\u0637 \u0628\u0627\u0644\u0627\u06CC \u0686\u0631\u062A\u200C\u0647\u0627 \u062A\u062E\u0635\u06CC\u0635 \u0645\u06CC\u200C\u06CC\u0627\u0628\u062F." },
  { key: "cap_subtract", label: "\u06A9\u0633\u0631 \u0627\u0631\u062A\u0641\u0627\u0639 \u062A\u0627\u062C \u0627\u0632 Ac/3", min: 3, max: 9, evidence: "assumption", reason: "\u0641\u0642\u0637 \u0645\u0642\u062F\u0627\u0631 \u06F6 \u0628\u0631\u0627\u06CC \u062A\u0627\u062C \u062A\u062E\u062A \u062C\u0630\u0628 \u0627\u0632 \u0633\u0646\u062F \u0627\u0633\u062A\u061B \u0645\u0639\u0645\u0648\u0644\u06CC \u06F5 \u0648 \u0622\u0632\u0627\u062F \u06F7 \u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC\u200C\u0627\u0646\u062F\u060C \u0646\u0647 \u0641\u0631\u0645\u0648\u0644 \u062A\u0623\u06CC\u06CC\u062F\u0634\u062F\u0647\u0654 \u0645\u0648\u0644\u0631." },
  { key: "scye_ease", label: "\u0627\u0641\u0632\u0648\u0646\u0647\u0654 \u0639\u0645\u0642 \u062D\u0644\u0642\u0647", min: 0, max: 4, evidence: "assumption", reason: "\u062C\u0630\u0628 \u06F0\u060C \u0645\u0639\u0645\u0648\u0644\u06CC \u06F1\u060C \u0622\u0632\u0627\u062F \u06F2\u061B \u067E\u0627\u0631\u0627\u0645\u062A\u0631 \u0637\u0631\u0627\u062D\u06CC \u0648 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u067E\u0631\u0648." },
  { key: "scye_raise", label: "\u0628\u0627\u0644\u0627\u0622\u0645\u062F\u0646 \u062E\u0637 \u062D\u0644\u0642\u0647", min: 0, max: 1, evidence: "document", reason: "\u0639\u0645\u0642 \u0646\u0647\u0627\u06CC\u06CC \u062D\u0644\u0642\u0647\u0654 \u067E\u06CC\u0631\u0627\u0647\u0646: Sd \u0645\u0646\u0647\u0627\u06CC \u06F0 \u062A\u0627 \u06F1\u061B \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u06F0\u066B\u06F5." },
  { key: "shoulder_shift", label: "\u0627\u0646\u062A\u0642\u0627\u0644 \u0634\u0627\u0646\u0647 \u0628\u0647 \u062C\u0644\u0648", min: 0, max: 3, evidence: "document", reason: "\u0627\u0646\u062A\u0642\u0627\u0644 \u0645\u0648\u0627\u0632\u06CC \u06F2 \u0627\u0632 \u0633\u0646\u062F\u061B \u062F\u0631 \u0627\u06CC\u0646 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u062C\u0647\u062A \u0639\u0645\u0648\u062F\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0646\u0647 \u0627\u0641\u0633\u062A \u0639\u0645\u0648\u062F \u0628\u0631 \u0634\u0627\u0646\u0647." },
  { key: "yoke_depth", label: "\u0639\u0645\u0642 \u06CC\u0648\u06A9", min: 7, max: 15, evidence: "document", reason: "\u0646\u0645\u0648\u0646\u0647\u0654 \u06F1\u06F0 \u0627\u0632 \u0633\u0646\u062F\u061B \u0645\u062D\u0644 \u0628\u0631\u0634 \u06CC\u0648\u06A9 \u0627\u0641\u0642\u06CC \u0627\u0633\u062A \u0648 \u062F\u0648 \u0644\u0628\u0647 \u0627\u0632 \u06CC\u06A9 \u0645\u0633\u06CC\u0631 \u0645\u0634\u062A\u0631\u06A9 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F." },
  { key: "cuff_height", label: "\u067E\u0647\u0646\u0627\u06CC \u0645\u0686 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647", min: 4, max: 9, evidence: "source", reason: "\u06F6 \u062F\u0631 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC \u067E\u06CC\u0631\u0627\u0647\u0646 \u0631\u06AF\u0644\u0627\u0646 \u0622\u0632\u0627\u062F\u061B \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0645\u062F\u0644 \u0627\u0642\u062A\u0628\u0627\u0633 \u0634\u062F\u0647 \u0627\u0633\u062A.", source: "shirts" },
  { key: "cuff_overlap", label: "\u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0645\u0686", min: 1.5, max: 4, evidence: "assumption", reason: "\u06F2\u066B\u06F5\u061B \u0627\u0632 \u062F\u0647\u0627\u0646\u0647\u0654 \u062F\u0648\u062E\u062A \u062C\u062F\u0627 \u0627\u0633\u062A. \u0645\u062D\u0644 \u062F\u06A9\u0645\u0647 \u0648 \u062C\u0627\u062F\u06A9\u0645\u0647 \u0645\u0634\u062E\u0635 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "pleat_intake", label: "\u06AF\u0648\u062F\u06CC \u0647\u0631 \u067E\u06CC\u0644\u06CC \u0622\u0633\u062A\u06CC\u0646", min: 1, max: 3.5, evidence: "source", reason: "\u062F\u0648 \u067E\u06CC\u0644\u06CC \u0628\u0627 \u06AF\u0648\u062F\u06CC \u06F2\u066B\u06F5 \u062F\u0631 \u0645\u0642\u0627\u0644\u0647\u0654 \u0631\u0633\u0645\u06CC\u061B \u0642\u0627\u0628\u0644 \u062A\u063A\u06CC\u06CC\u0631 \u0628\u0631\u0627\u06CC \u067E\u0631\u0648.", source: "shirts" },
  { key: "pleat_count", label: "\u062A\u0639\u062F\u0627\u062F \u067E\u06CC\u0644\u06CC \u0622\u0633\u062A\u06CC\u0646", min: 1, max: 3, step: 1, unit: "\u0639\u062F\u062F", evidence: "source", reason: "\u062F\u0648 \u067E\u06CC\u0644\u06CC \u062F\u0631 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC.", source: "shirts" },
  { key: "slit_length", label: "\u0642\u062F \u0686\u0627\u06A9 \u0622\u0633\u062A\u06CC\u0646", min: 8, max: 17, evidence: "source", reason: "\u0686\u0627\u06A9 \u06F1\u06F2 \u062F\u0631 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC \u067E\u06CC\u0631\u0627\u0647\u0646 \u0622\u0632\u0627\u062F.", source: "shirts" },
  { key: "slit_offset", label: "\u0686\u0627\u06A9 \u062A\u0627 \u0644\u0628\u0647\u0654 \u067E\u0634\u062A \u0622\u0633\u062A\u06CC\u0646", min: 4, max: 10, evidence: "assumption", reason: "\u06F7 \u0627\u0632 \u0644\u0628\u0647\u0654 \u0645\u0686\u0650 \u067E\u0634\u062A\u061B \u062C\u0645\u0644\u0647\u0654 \u0646\u0627\u0642\u0635 \u06F2\u066B\u06F5 \u0633\u0646\u062F \u0628\u0647 \u0642\u0627\u0646\u0648\u0646 \u0639\u0645\u0648\u0645\u06CC \u062A\u0628\u062F\u06CC\u0644 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." },
  { key: "tower_width", label: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0644\u0627\u06A9\u062A \u0628\u0631\u062C\u06CC", min: 1.8, max: 3.5, evidence: "assumption", reason: "\u06F2\u066B\u06F5 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647\u061B \u067E\u0648\u0633\u062A\u0647\u0654 \u0628\u0627\u0632\u0634\u062F\u0647 \u062F\u0648 \u067E\u0647\u0646\u0627 + \u06F2\u060C \u0628\u0627 \u0646\u0648\u06A9 \u06F2\u066B\u06F5 \u0648 \u062E\u0637 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0637\u0648\u0644 \u0686\u0627\u06A9." },
  { key: "underplacket_width", label: "\u067E\u0647\u0646\u0627\u06CC \u0646\u0648\u0627\u0631 \u0632\u06CC\u0631\u0686\u0627\u06A9", min: 2, max: 4.5, evidence: "assumption", reason: "\u0646\u0648\u0627\u0631 \u0628\u0627\u0632\u0634\u062F\u0647\u0654 \u06F3\u060C \u0628\u0627 \u062E\u0637 \u062A\u0627\u06CC \u0648\u0633\u0637\u061B \u0647\u0646\u062F\u0633\u0647\u0654 \u0627\u062C\u0631\u0627\u06CC\u06CC \u0628\u0627\u06CC\u062F \u062F\u0631 \u0645\u062A\u0642\u0627\u0644 \u0622\u0632\u0645\u0648\u062F\u0647 \u0634\u0648\u062F." },
  { key: "placket_width", label: "\u067E\u0647\u0646\u0627\u06CC \u0633\u062C\u0627\u0641 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647", min: 2.5, max: 4, evidence: "document", reason: "\u06F3\u061B \u0631\u0648\u06A9\u0634 \u0686\u067E \u0633\u0647 \u067E\u0647\u0646\u0627\u060C \u0631\u0648\u06A9\u0634 \u0631\u0627\u0633\u062A \u062F\u0648 \u067E\u0647\u0646\u0627. \u0631\u0648\u06A9\u0634\u200C\u0647\u0627 \u0628\u0647 \u0644\u0628\u0647\u0654 \u0645\u0648\u062C\u0648\u062F \u0648\u0635\u0644 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F \u0648 \u0628\u0647 \u062F\u0648\u0631 \u0644\u0628\u0627\u0633 \u0627\u0641\u0632\u0648\u062F\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F." },
  { key: "overlap", label: "\u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0631\u0648\u06CC CF", min: 1, max: 2, evidence: "document", reason: "\u06F1\u066B\u06F5 \u062F\u0631 \u0647\u0631 \u062C\u0644\u0648\u061B \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u062F\u0648\u0631\u0647\u0627 \u0647\u0645\u0648\u0627\u0631\u0647 \u062A\u0627 CF \u0648 \u0628\u062F\u0648\u0646 \u0634\u0645\u0627\u0631\u0634 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0627\u0633\u062A." },
  { key: "first_button", label: "\u062F\u06A9\u0645\u0647\u0654 \u0627\u0648\u0644 \u0632\u06CC\u0631 \u06CC\u0642\u0647", min: 4, max: 8, evidence: "document", reason: "\u06F6 \u0632\u06CC\u0631 \u0646\u0642\u0637\u0647\u0654 \u06CC\u0642\u0647 \u0631\u0648\u06CC CF\u061B \u0645\u0646\u0637\u0628\u0642 \u0628\u0627 \u0645\u0642\u0627\u0644\u0647\u0654 \u0631\u0633\u0645\u06CC \u062A\u0627\u06A9\u0633\u06CC\u062F\u0648.", source: "conductors" },
  { key: "button_spacing", label: "\u0641\u0627\u0635\u0644\u0647\u0654 \u062F\u06A9\u0645\u0647\u200C\u0647\u0627", min: 7, max: 11, evidence: "document", reason: "\u06F9\u066B\u06F5 \u062F\u0631 \u0645\u062F\u0644 \u062A\u0627\u06A9\u0633\u06CC\u062F\u0648\u061B \u0641\u0627\u0635\u0644\u0647\u0654 \u06F9\u066B\u06F2 \u0645\u062F\u0644 \u067E\u06CC\u0644\u06CC\u200C\u062F\u0627\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0633\u062A \u0648 \u0645\u062E\u0644\u0648\u0637 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.", source: "conductors" },
  { key: "buttonhole_length", label: "\u0637\u0648\u0644 \u062C\u0627\u062F\u06A9\u0645\u0647", min: 1, max: 2, evidence: "assumption", reason: "\u06F1\u066B\u06F3\u061B \u0628\u0627 \u0642\u0637\u0631 \u062F\u06A9\u0645\u0647 \u0648 \u0636\u062E\u0627\u0645\u062A \u067E\u0627\u0631\u0686\u0647 \u062A\u0637\u0628\u06CC\u0642 \u062F\u0647\u06CC\u062F." },
  { key: "collar_roll", label: "\u06AF\u0631\u062F\u0634 \u067E\u0627\u06CC\u0647 \u062F\u0631 CB", min: 0.4, max: 1.2, evidence: "document", reason: "\u06F0\u066B\u06F7 \u062F\u0631 \u067E\u0634\u062A \u0648 \u06F1\u066B\u06F4 \u062F\u0631 \u062C\u0644\u0648\u061B \u0637\u0648\u0644 \u0646\u0647\u0627\u06CC\u06CC \u0641\u0642\u0637 \u0628\u0627 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC CB \u062A\u0635\u062D\u06CC\u062D \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "stand_height", label: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0627\u06CC\u0647\u0654 \u06CC\u0642\u0647 \u062F\u0631 \u067E\u0634\u062A", min: 2.5, max: 4, evidence: "source", reason: "\u06F3\u066B\u06F2 \u062F\u0631 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC \u06CC\u0642\u0647\u0654 \u062F\u0648 \u062A\u06A9\u0647.", source: "shirts" },
  { key: "stand_front_height", label: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0627\u06CC\u0647 \u062F\u0631 \u062C\u0644\u0648", min: 2.2, max: 3.4, evidence: "source", reason: "\u06F2\u066B\u06F7 \u062F\u0631 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC \u06CC\u0642\u0647\u0654 \u062F\u0648 \u062A\u06A9\u0647\u061B \u06CC\u0642\u0647\u0654 \u062A\u0627\u06A9\u0633\u06CC\u062F\u0648 \u0645\u062F\u0644 \u0645\u062A\u0641\u0627\u0648\u062A\u06CC \u0627\u0633\u062A.", source: "shirts" },
  { key: "collar_width", label: "\u067E\u0647\u0646\u0627\u06CC \u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u06CC\u0642\u0647", min: 3.2, max: 6, evidence: "source", reason: "\u06F4\u066B\u06F2 \u0627\u0632 \u0645\u0642\u0627\u0644\u0647\u0654 \u0631\u0633\u0645\u06CC\u061B \u0634\u06A9\u0644 \u0646\u0648\u06A9 \u0648 \u06A9\u0646\u062A\u0631\u0644\u200C\u0647\u0627\u06CC \u0628\u0632\u06CC\u0647\u0654 \u0627\u06CC\u0646 \u0628\u0631\u0646\u0627\u0645\u0647 \u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A.", source: "shirts" },
  { key: "collar_tip", label: "\u0628\u06CC\u0631\u0648\u0646\u200C\u0622\u0645\u062F\u06AF\u06CC \u0646\u0648\u06A9 \u06CC\u0642\u0647", min: 0.5, max: 3, evidence: "assumption", reason: "\u06F1\u066B\u06F5\u061B \u0641\u0631\u0645 \u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u0633\u062A \u0648 \u062C\u0627\u06CC \u0645\u062E\u062A\u0635\u0627\u062A \u0645\u0646\u062A\u0634\u0631\u0646\u0634\u062F\u0647\u0654 \u0645\u0648\u0644\u0631 \u0631\u0627 \u0646\u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F." },
  { key: "hem_drop", label: "\u0627\u0641\u062A \u0647\u0644\u0627\u0644 \u067E\u0627\u06CC\u06CC\u0646", min: 0, max: 4, evidence: "assumption", reason: "\u06F2 \u062F\u0631 \u0648\u0633\u0637 \u067E\u0634\u062A\u061B \u0642\u062F \u067E\u06CC\u0631\u0627\u0647\u0646 \u0634\u0627\u0645\u0644 \u0627\u06CC\u0646 \u0627\u0641\u062A \u0627\u0633\u062A." },
  { key: "pocket_width", label: "\u067E\u0647\u0646\u0627\u06CC \u062C\u06CC\u0628", min: 9, max: 17, evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F1\u06F3\u061B \u062C\u06CC\u0628 \u0648\u0635\u0644\u0647\u200C\u0627\u06CC \u067E\u0646\u062C\u200C\u0636\u0644\u0639\u06CC \u0645\u0633\u062A\u0642\u0644 \u0628\u0627 \u0645\u062D\u0644 \u0646\u0635\u0628 \u0631\u0648\u06CC \u062C\u0644\u0648\u06CC \u0686\u067E." },
  { key: "pocket_height", label: "\u0642\u062F \u062C\u06CC\u0628", min: 10, max: 19, evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F1\u06F4\u061B \u0646\u0648\u06A9 \u062C\u06CC\u0628 \u06F2 \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u0627\u0636\u0644\u0627\u0639 \u0627\u0633\u062A. \u0633\u062C\u0627\u0641 \u0628\u0627\u0644\u0627\u06CC \u062C\u06CC\u0628 \u062F\u0631 \u0644\u0627\u06CC\u0647\u0654 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u0627\u0639\u0645\u0627\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "belly_share", label: "\u0633\u0647\u0645 \u0628\u0631\u062C\u0633\u062A\u06AF\u06CC \u0634\u06A9\u0645 \u062F\u0631 \u062C\u0644\u0648", min: 0, max: 0.6, step: 0.05, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u062C\u0627\u0628\u062C\u0627\u06CC\u06CC \u062B\u0627\u0628\u062A \u0639\u0631\u0636 \u0627\u0632 \u067E\u0634\u062A \u0628\u0647 \u062C\u0644\u0648 = max(\u06A9\u0645\u0631\u2212\u0633\u06CC\u0646\u0647\u060C\u06F0) \xD7 \u0633\u0647\u0645 \xF7 \u06F4. \u0627\u06CC\u0646 \u0628\u0644\u0648\u06A9 \u0631\u0633\u0645\u06CC \u0627\u0646\u062F\u0627\u0645 \u0634\u06A9\u0645\u200C\u062F\u0627\u0631 \u0646\u06CC\u0633\u062A." },
  { key: "seam_main", label: "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u0639\u0645\u0648\u0645\u06CC", min: 0.5, max: 2, evidence: "assumption", reason: "\u06F1\u061B \u0641\u0642\u0637 \u067E\u0633 \u0627\u0632 \u0633\u0627\u062E\u062A \u0627\u0644\u06AF\u0648\u06CC \u062E\u0627\u0644\u0635\u060C \u0628\u0627 \u0627\u0641\u0633\u062A \u0645\u0633\u062A\u0642\u0644 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0631\u0648\u06CC \u062E\u0637 \u062F\u0648\u0644\u0627 \u0635\u0641\u0631 \u0627\u0633\u062A." },
  { key: "seam_hem", label: "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u067E\u0627\u06CC\u06CC\u0646 \u0648 \u0633\u0631 \u062C\u06CC\u0628", min: 1.5, max: 4, evidence: "assumption", reason: "\u06F2\u066B\u06F5\u061B \u067E\u0648\u0634 \u0647\u0646\u062F\u0633\u06CC \u0645\u0633\u062A\u0642\u0644\u060C \u062F\u0631 \u0631\u0627\u0633\u062A\u0627\u06CC \u0639\u0645\u0648\u062F\u06CC \u067E\u0627\u06CC\u06CC\u0646 \u062A\u0646\u0647 \u0648 \u0628\u0627\u0644\u0627\u06CC \u062C\u06CC\u0628." }
];
var FITS = [
  { id: "slim", label: "\u062C\u0630\u0628", english: "Slim fit", range: [4, 6], half: 5 },
  { id: "regular", label: "\u0645\u0639\u0645\u0648\u0644\u06CC", english: "Regular fit", range: [6.5, 8.5], half: 7.5 },
  { id: "loose", label: "\u0622\u0632\u0627\u062F", english: "Loose fit", range: [9, 9], half: 9 }
];
var SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64];
var HEIGHT_A = [168, 171, 174, 177, 180, 182, 184, 186, 188, 190, 192];
var HEIGHT_B = [176, 177, 178, 179, 180, 181, 182, 183, 184, 184, 184];
var WAIST_A = [78, 82, 86, 90, 94, 98, 104, 110, 116, 122, 126];
var WAIST_B = [78, 82, 86, 90, 95, 100, 105, 110, 115, 120, 125];
var HIP_A = [90, 94, 98, 102, 106, 110, 116, 120, 124, 128, 132];
var HIP_B = [90, 94, 98, 102, 105, 108, 111, 114, 117, 120, 123];
var SLEEVE_A = [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71];
var SLEEVE_B = [62.5, 63, 63.5, 64, 64.5, 65, 65.5, 66, 66.5, 66.5, 66.5];
function rawWidths(chest) {
  const back = chest <= 112 ? chest * 0.2 - 1 : chest * 0.1 + 10.5;
  const scye = chest * 0.1 + 2;
  const front = chest <= 112 ? chest * 0.2 - 1 : chest / 2 - back - scye;
  return { back, scye, front };
}
function standardMeasures(table, size) {
  const i = SIZES.indexOf(size);
  if (i < 0) throw new Error("\u0633\u0627\u06CC\u0632 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u062F");
  const height = (table === "A" ? HEIGHT_A : HEIGHT_B)[i];
  const chest = size * 2;
  const neck = table === "B" ? 37 + i : chest / 4 + 15;
  return {
    height,
    chest,
    waist: (table === "A" ? WAIST_A : WAIST_B)[i],
    hip: (table === "A" ? HIP_A : HIP_B)[i],
    neck_girth: neck,
    neckline_girth: neck + 3.5,
    sleeve_length: (table === "A" ? SLEEVE_A : SLEEVE_B)[i],
    shirt_length: Math.round(height * 0.43),
    back_waist_length: height / 4,
    front_waist_length: height / 4,
    shoulder_length: chest / 10 + 4.5,
    shoulder_drop: 3.5,
    bicep_girth: table === "B" ? 30 + i : chest * 0.2 + 13,
    wrist_girth: table === "B" ? 16.5 + 0.3 * i : 17.5 + 0.1 * (size - 50),
    waist_to_hip: 20,
    measured_scye_depth: 0,
    measured_back_width: 0,
    front_neck_depth: neck / 6 + 2.75,
    back_neck_depth: 2
  };
}
function fitParameters(fit) {
  const i = fit === "slim" ? 0 : fit === "regular" ? 1 : 2;
  return {
    chest_half_ease: [5, 7.5, 9][i],
    waist_ease: [10, 14, 18][i],
    hip_ease: [10, 14, 18][i],
    bicep_ease: [3, 4, 5][i],
    cuff_ease: 5,
    cap_ease: 0.5,
    cap_subtract: [6, 5, 7][i],
    scye_ease: [0, 1, 2][i],
    scye_raise: 0.5,
    shoulder_shift: 2,
    yoke_depth: 10,
    cuff_height: 6,
    cuff_overlap: 2.5,
    pleat_intake: 2.5,
    pleat_count: 2,
    slit_length: 12,
    slit_offset: 7,
    tower_width: 2.5,
    underplacket_width: 3,
    placket_width: 3,
    overlap: 1.5,
    first_button: 6,
    button_spacing: 9.5,
    buttonhole_length: 1.3,
    collar_roll: 0.7,
    stand_height: 3.2,
    stand_front_height: 2.7,
    collar_width: 4.2,
    collar_tip: 1.5,
    hem_drop: 2,
    pocket_width: 13,
    pocket_height: 14,
    belly_share: 0.35,
    seam_main: 1,
    seam_hem: 2.5,
    back_ease_share: 0.25,
    scye_ease_share: 0.6,
    armhole_back_shape: 1,
    armhole_front_shape: 1.5,
    cap_front_shape: 0.55,
    cap_back_shape: 0.65,
    cap_front_ease_share: 0.4,
    front_notch_distance: 6,
    back_notch_distance: 6.5,
    collar_fall_roll: 1.2,
    stand_front_rise: 1.4,
    neck_curve_factor: 0.55228475,
    neck_min_ease: 1,
    abdomen_deduction: 0.75,
    pocket_cf_distance: 8.5,
    pocket_top_drop: 2.5
  };
}
PARAM_FIELDS.push(
  { key: "neck_min_ease", label: "\u062D\u062F\u0627\u0642\u0644 \u0622\u0632\u0627\u062F\u06CC \u062F\u0648\u0631 \u06AF\u0631\u062F\u0646", min: 0.5, max: 3, evidence: "assumption", reason: "\u062D\u062F\u0627\u0642\u0644 \u06F1 \u0631\u0648\u06CC \u06A9\u0644 \u062E\u0637 \u06CC\u0642\u0647 \u0628\u0631\u0627\u06CC \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u06CC\u0642\u0647\u0654 \u062A\u0646\u06AF\u061B \u0628\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647 \u06A9\u0646\u062A\u0631\u0644 \u06A9\u0646\u06CC\u062F\u060C \u0646\u0647 \u0628\u0627 \u0627\u0641\u0632\u0627\u06CC\u0634 \u067E\u0646\u0647\u0627\u0646 \u0637\u0648\u0644 \u067E\u0627\u06CC\u0647." },
  { key: "abdomen_deduction", label: "\u06A9\u0633\u0631 \u0639\u0631\u0636 \u0634\u06A9\u0645 \u0627\u0632 \u0631\u0628\u0639 \u06A9\u0645\u0631", min: 0.5, max: 1, evidence: "document", reason: "Abw = Wg/4 \u2212 \u06F0\u066B\u06F5 \u062A\u0627 \u06F1\u061B \u0627\u06AF\u0631 \u0627\u0632 Cw \u06A9\u0645\u062A\u0631 \u0634\u062F \u0647\u0645\u0627\u0646 Cw \u062F\u0631 \u0631\u0627\u0647\u0646\u0645\u0627 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "pocket_cf_distance", label: "\u062C\u06CC\u0628 \u062A\u0627 \u062E\u0637 \u0648\u0633\u0637 \u062C\u0644\u0648", min: 5, max: 13, evidence: "assumption", reason: "\u06F8\u066B\u06F5 \u0627\u0632 CF \u062A\u0627 \u0644\u0628\u0647\u0654 \u062F\u0627\u062E\u0644\u06CC \u062C\u06CC\u0628\u061B \u0645\u062D\u0644 \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627\u06CC\u062F \u0631\u0648\u06CC \u0645\u062A\u0642\u0627\u0644 \u062A\u0639\u06CC\u06CC\u0646 \u0634\u0648\u062F." },
  { key: "pocket_top_drop", label: "\u0628\u0627\u0644\u0627\u06CC \u062C\u06CC\u0628 \u0632\u06CC\u0631 \u062E\u0637 \u0633\u06CC\u0646\u0647", min: 0, max: 7, evidence: "assumption", reason: "\u06F2\u066B\u06F5 \u067E\u0627\u06CC\u06CC\u0646\u200C\u062A\u0631 \u0627\u0632 \u062E\u0637 \u0633\u06CC\u0646\u0647\u061B \u0633\u0631\u0627\u0633\u0631 \u062C\u06CC\u0628 \u0628\u0627\u06CC\u062F \u062F\u0631 \u0645\u0631\u0632 \u0648\u0627\u0642\u0639\u06CC \u062C\u0644\u0648\u06CC \u0686\u067E \u0628\u06AF\u0646\u062C\u062F." },
  { key: "back_ease_share", label: "\u0633\u0647\u0645 \u0622\u0632\u0627\u062F\u06CC \u067E\u0634\u062A", min: 0.15, max: 0.4, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F0\u066B\u06F2\u06F5 \u0627\u0632 \u0622\u0632\u0627\u062F\u06CC \u0646\u0635\u0641 \u0633\u06CC\u0646\u0647\u061B \u0633\u0647\u0645 \u062C\u0644\u0648 \u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647\u0654 \u067E\u0634\u062A \u0648 \u062D\u0644\u0642\u0647 \u0627\u0633\u062A." },
  { key: "scye_ease_share", label: "\u0633\u0647\u0645 \u0622\u0632\u0627\u062F\u06CC \u0639\u0631\u0636 \u062D\u0644\u0642\u0647", min: 0.35, max: 0.7, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F0\u066B\u06F6\u061B \u0645\u062C\u0645\u0648\u0639 \u0633\u0647\u0645 \u067E\u0634\u062A \u0648 \u062D\u0644\u0642\u0647 \u0628\u0627\u06CC\u062F \u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F1 \u0628\u0627\u0634\u062F." },
  { key: "armhole_back_shape", label: "\u0641\u0631\u0648\u0631\u0641\u062A\u06AF\u06CC \u062D\u0644\u0642\u0647\u0654 \u067E\u0634\u062A", min: 0.5, max: 2.5, evidence: "assumption", reason: "\u06F1 \u0627\u0632 \u062E\u0637 \u06A9\u0627\u0631\u0648\u0631 \u0628\u0647 \u062F\u0627\u062E\u0644\u061B \u0628\u0632\u06CC\u0647\u0654 \u062F\u0648 \u0642\u0633\u0645\u062A\u06CC \u0628\u0627 \u0645\u0645\u0627\u0633 \u0627\u0641\u0642\u06CC \u062F\u0631 \u0632\u06CC\u0631 \u0628\u063A\u0644\u060C \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A." },
  { key: "armhole_front_shape", label: "\u0641\u0631\u0648\u0631\u0641\u062A\u06AF\u06CC \u062D\u0644\u0642\u0647\u0654 \u062C\u0644\u0648", min: 0.5, max: 3, evidence: "assumption", reason: "\u06F1\u066B\u06F5 \u0627\u0632 \u062E\u0637 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u062C\u0644\u0648\u061B \u0628\u0631\u0627\u06CC \u067E\u0631\u0648 \u0642\u0627\u0628\u0644 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u0627\u0633\u062A." },
  { key: "cap_front_shape", label: "\u0636\u0631\u06CC\u0628 \u06A9\u0646\u062A\u0631\u0644 \u062A\u0627\u062C \u062C\u0644\u0648", min: 0.35, max: 0.85, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0646\u062A\u0631\u0644 \u0632\u06CC\u0631 \u0628\u063A\u0644\u0650 \u062C\u0644\u0648 \u0646\u0633\u0628\u062A \u0628\u0647 \u0627\u0631\u062A\u0641\u0627\u0639 \u062A\u0627\u062C\u061B \u0639\u0631\u0636 \u0645\u062C\u062F\u062F\u0627\u064B \u0627\u0632 \u0637\u0648\u0644 \u062F\u0648\u062E\u062A \u062D\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { key: "cap_back_shape", label: "\u0636\u0631\u06CC\u0628 \u06A9\u0646\u062A\u0631\u0644 \u062A\u0627\u062C \u067E\u0634\u062A", min: 0.35, max: 0.85, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0646\u062A\u0631\u0644 \u0633\u0645\u062A \u067E\u0634\u062A \u0646\u0633\u0628\u062A \u0628\u0647 \u0627\u0631\u062A\u0641\u0627\u0639 \u062A\u0627\u062C\u061B \u062A\u0641\u0627\u0648\u062A \u062C\u0644\u0648 \u0648 \u067E\u0634\u062A \u0622\u06AF\u0627\u0647\u0627\u0646\u0647 \u0627\u0633\u062A." },
  { key: "cap_front_ease_share", label: "\u0633\u0647\u0645 \u062E\u0648\u0631\u062F \u062A\u0627\u062C \u062C\u0644\u0648", min: 0.2, max: 0.5, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u0634\u0631\u0648\u0639 \u06F4\u06F0\u066A \u062E\u0648\u0631\u062F \u0628\u0631\u0627\u06CC \u062C\u0644\u0648 \u0648 \u0628\u0627\u0642\u06CC \u0628\u0631\u0627\u06CC \u067E\u0634\u062A\u061B \u0632\u06CC\u0631 \u0686\u0631\u062A\u200C\u0647\u0627 \u062E\u0648\u0631\u062F \u0635\u0641\u0631 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F." },
  { key: "front_notch_distance", label: "\u0641\u0627\u0635\u0644\u0647\u0654 \u0686\u0631\u062A \u062C\u0644\u0648 \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644", min: 3, max: 8, evidence: "assumption", reason: "\u0637\u0648\u0644 \u06A9\u0645\u0627\u0646\u06CC \u06F6 \u0631\u0648\u06CC \u0647\u0631 \u062F\u0648 \u062E\u0637 \u062F\u0648\u062E\u062A\u060C \u0646\u0647 \u0641\u0627\u0635\u0644\u0647\u0654 \u0645\u0633\u062A\u0642\u06CC\u0645." },
  { key: "back_notch_distance", label: "\u0641\u0627\u0635\u0644\u0647\u0654 \u062F\u0648\u0686\u0631\u062A \u067E\u0634\u062A \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644", min: 3, max: 8, evidence: "assumption", reason: "\u0637\u0648\u0644 \u06A9\u0645\u0627\u0646\u06CC \u06F6\u066B\u06F5 \u0631\u0648\u06CC \u062D\u0644\u0642\u0647 \u0648 \u062A\u0627\u062C\u061B \u0686\u0631\u062A \u062F\u0648\u0645 \u0639\u0644\u0627\u0645\u062A \u062A\u0634\u062E\u06CC\u0635 \u067E\u0634\u062A \u0627\u0633\u062A." },
  { key: "collar_fall_roll", label: "\u06AF\u0631\u062F\u0634 \u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u06CC\u0642\u0647", min: 0.7, max: 2, evidence: "source", reason: "\u06F1\u066B\u06F2 \u0627\u0632 \u0646\u0645\u0648\u0646\u0647\u0654 \u06CC\u0642\u0647\u0654 \u0631\u0633\u0645\u06CC\u061B \u0634\u06A9\u0644 \u0645\u0646\u062D\u0646\u06CC \u0627\u06CC\u0646 \u067E\u06CC\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0641\u0631\u0636 \u0627\u0633\u062A.", source: "shirts" },
  { key: "stand_front_rise", label: "\u0628\u0627\u0644\u0627\u0622\u0645\u062F\u06AF\u06CC \u062C\u0644\u0648\u06CC \u067E\u0627\u06CC\u0647", min: 0.7, max: 2, evidence: "document", reason: "\u06F1\u066B\u06F4 \u0627\u0632 \u0633\u0646\u062F \u0648 \u0646\u0645\u0648\u0646\u0647\u0654 \u062A\u0627\u06A9\u0633\u06CC\u062F\u0648\u061B \u062F\u0631 \u06CC\u0642\u0647\u0654 \u062F\u0648 \u062A\u06A9\u0647\u0654 \u0627\u06CC\u0646 \u0628\u0631\u0646\u0627\u0645\u0647 \u0627\u0642\u062A\u0628\u0627\u0633 \u0634\u062F\u0647 \u0627\u0633\u062A." },
  { key: "neck_curve_factor", label: "\u0636\u0631\u06CC\u0628 \u0627\u0646\u062D\u0646\u0627\u06CC \u0631\u0628\u0639\u200C\u0628\u06CC\u0636\u06CC \u06CC\u0642\u0647", min: 0.4, max: 0.7, step: 0.01, unit: "\u0646\u0633\u0628\u062A", evidence: "assumption", reason: "\u062A\u0642\u0631\u06CC\u0628 \u0628\u0632\u06CC\u0647\u0654 \u0631\u0628\u0639\u200C\u0628\u06CC\u0636\u06CC \u0628\u0627 \u06F0\u066B\u06F5\u06F5\u06F2\u06F2\u06F8\u06F4\u06F7\u06F5\u061B \u0647\u0646\u062F\u0633\u0647\u0654 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC\u060C \u0646\u0647 \u0645\u062E\u062A\u0635\u0627\u062A \u0645\u0646\u062A\u0634\u0631\u0646\u0634\u062F\u0647\u0654 \u06A9\u062A\u0627\u0628." }
);
function baseProvenance(table, fit) {
  const out = {};
  for (const field of [...MEASURE_FIELDS, ...PARAM_FIELDS]) {
    const group = MEASURE_FIELDS.some((f) => f.key === field.key) ? "m" : "p";
    let kind = field.evidence;
    if (group === "m" && ["neck_girth", "neckline_girth", "bicep_girth", "wrist_girth"].includes(field.key)) kind = table === "A" ? "assumption" : "document";
    if (field.key === "cap_subtract") kind = fit === "slim" ? "document" : "assumption";
    out[`${group}.${field.key}`] = { kind, reason: field.reason, ...field.source ? { url: SOURCES[field.source].url } : {} };
  }
  return out;
}
function createProject(table = "A", size = 50, fit = "regular") {
  return { version: 1, id: "new-local-project", name: "\u067E\u06CC\u0631\u0627\u0647\u0646 \u06A9\u0644\u0627\u0633\u06CC\u06A9 \u0645\u0631\u062F\u0627\u0646\u0647", table, size, fit, m: standardMeasures(table, size), p: fitParameters(fit), provenance: baseProvenance(table, fit), seamEnabled: false, pocketEnabled: true, updatedAt: "" };
}
function changeSize(project, table, size) {
  const provenance = { ...project.provenance };
  const defaults = baseProvenance(table, project.fit);
  for (const f of MEASURE_FIELDS) provenance[`m.${f.key}`] = defaults[`m.${f.key}`];
  return { ...project, table, size, m: standardMeasures(table, size), provenance };
}
function changeFit(project, fit) {
  const p = fitParameters(fit), provenance = { ...project.provenance }, defaults = baseProvenance(project.table, fit);
  const changed = ["chest_half_ease", "waist_ease", "hip_ease", "bicep_ease", "cap_subtract", "scye_ease"];
  for (const key of changed) {
    p[key] = fitParameters(fit)[key];
    provenance[`p.${key}`] = defaults[`p.${key}`];
  }
  return { ...project, fit, p: { ...project.p, ...Object.fromEntries(changed.map((k) => [k, p[k]])) }, provenance };
}
function figureType(m) {
  const drop = m.chest - m.waist;
  if (drop < 0) return { id: "belly", label: "\u0634\u06A9\u0645\u200C\u062F\u0627\u0631", note: "\u0628\u0644\u0648\u06A9 \u0645\u0647\u0646\u062F\u0633\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC\u061B \u0628\u0644\u0648\u06A9 \u0631\u0633\u0645\u06CC \u0634\u06A9\u0645\u200C\u062F\u0627\u0631 \u0645\u0648\u0644\u0631 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
  if (drop <= 6) return { id: "stocky", label: "\u062A\u0648\u067E\u0631", note: "\u0627\u062E\u062A\u0644\u0627\u0641 \u0633\u06CC\u0646\u0647 \u0648 \u06A9\u0645\u0631 \u06F0 \u062A\u0627 \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A." };
  if (drop >= 8 && drop <= 10) return { id: "normal", label: "\u0646\u0631\u0645\u0627\u0644", note: "\u0627\u062E\u062A\u0644\u0627\u0641 \u0633\u06CC\u0646\u0647 \u0648 \u06A9\u0645\u0631 \u06F8 \u062A\u0627 \u06F1\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A." };
  return { id: "individual", label: "\u0627\u0646\u062F\u0627\u0645 \u0634\u062E\u0635\u06CC", note: "\u0628\u06CC\u0646 \u0628\u0627\u0632\u0647\u200C\u0647\u0627\u06CC \u0633\u0646\u062F \u06CC\u0627 \u0628\u06CC\u0631\u0648\u0646 \u0627\u0632 \u0622\u0646\u200C\u0647\u0627\u061B \u0628\u062F\u0648\u0646 \u0637\u0628\u0642\u0647\u200C\u0628\u0646\u062F\u06CC \u0627\u062C\u0628\u0627\u0631\u06CC." };
}
function validateProject(raw) {
  if (!raw || typeof raw !== "object") throw new Error("\u0641\u0627\u06CC\u0644 \u067E\u0631\u0648\u0698\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A");
  const r = raw;
  if (r.version !== 1 || !["A", "B"].includes(String(r.table)) || !SIZES.includes(Number(r.size)) || !FITS.some((f) => f.id === r.fit)) throw new Error("\u0646\u0633\u062E\u0647\u060C \u062C\u062F\u0648\u0644\u060C \u0633\u0627\u06CC\u0632 \u06CC\u0627 \u0641\u0631\u0645 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u062F");
  const project = createProject(r.table, Number(r.size), r.fit);
  for (const [group, fields] of [["m", MEASURE_FIELDS], ["p", PARAM_FIELDS]]) {
    const values = r[group];
    for (const field of fields) {
      const v = values?.[field.key];
      if (typeof v !== "number" || !Number.isFinite(v) || v < field.min || v > field.max || field.step === 1 && !Number.isInteger(v)) throw new Error(`\u0645\u0642\u062F\u0627\u0631 \xAB${field.label}\xBB \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A`);
      project[group][field.key] = v;
    }
  }
  if (project.m.shoulder_drop >= project.m.shoulder_length) throw new Error("\u0627\u0641\u062A \u0634\u0627\u0646\u0647 \u0628\u0627\u06CC\u062F \u0627\u0632 \u0637\u0648\u0644 \u0633\u0631\u0634\u0627\u0646\u0647 \u06A9\u0645\u062A\u0631 \u0628\u0627\u0634\u062F");
  project.name = typeof r.name === "string" ? r.name.trim().slice(0, 80) || "\u067E\u06CC\u0631\u0627\u0647\u0646 \u0645\u0631\u062F\u0627\u0646\u0647" : project.name;
  project.id = typeof r.id === "string" && r.id.length <= 80 ? r.id : project.id;
  project.seamEnabled = r.seamEnabled === true;
  project.pocketEnabled = r.pocketEnabled !== false;
  project.updatedAt = typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 40) : "";
  if (r.provenance && typeof r.provenance === "object") {
    for (const key of Object.keys(project.provenance)) {
      const value = r.provenance[key];
      if (value && ["document", "source", "assumption"].includes(value.kind) && typeof value.reason === "string") project.provenance[key] = { kind: value.kind, reason: value.reason.slice(0, 900), ...typeof value.url === "string" && /^https:\/\//.test(value.url) ? { url: value.url.slice(0, 600) } : {} };
    }
  }
  return project;
}
var fa = (n2, digits = 1) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: digits }).format(n2);
var FORMULA_ROWS = [
  { title: "\u0642\u062F \u06A9\u0645\u0631 \u067E\u0634\u062A", formula: "Bwl = Bh / 4", evidence: "document", note: "\u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0648\u0627\u0642\u0639\u06CC \u0628\u062F\u0646 \u0628\u0631 \u0641\u0631\u0645\u0648\u0644 \u0627\u0648\u0644\u0648\u06CC\u062A \u062F\u0627\u0631\u062F." },
  { title: "\u0639\u0645\u0642 \u062D\u0644\u0642\u0647\u0654 \u062E\u0627\u0645", formula: "Sd = Cg / 10 + 12", evidence: "document", note: "\u0633\u062A\u0648\u0646 Sd \u062C\u062F\u0648\u0644 A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F." },
  { title: "\u0639\u0631\u0636 \u067E\u0634\u062A \u062A\u0627 \u06F1\u06F1\u06F2", formula: "Bw = 0.2 \xD7 Cg \u2212 1", evidence: "document", note: "\u0628\u0631 \u0631\u0648\u06CC \u06F1\u06F1\u06F2 \u0645\u0642\u062F\u0627\u0631 \u06F2\u06F1\u066B\u06F4." },
  { title: "\u0639\u0631\u0636 \u067E\u0634\u062A \u0628\u0627\u0644\u0627\u06CC \u06F1\u06F1\u06F2", formula: "Bw = 0.1 \xD7 Cg + 10.5", evidence: "document", note: "\u067E\u0631\u0634 \u06F0\u066B\u06F3 \u062D\u0641\u0638 \u0648 \u062F\u0631 \u0622\u0632\u0645\u0648\u0646 \u06AF\u0632\u0627\u0631\u0634 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0647\u0645\u0648\u0627\u0631\u0633\u0627\u0632\u06CC \u067E\u0646\u0647\u0627\u0646 \u0646\u062F\u0627\u0631\u06CC\u0645." },
  { title: "\u0639\u0631\u0636 \u062D\u0644\u0642\u0647\u0654 \u062E\u0627\u0645", formula: "Sw = 0.1 \xD7 Cg + 2", evidence: "document", note: "\u0628\u062F\u0648\u0646 \u0622\u0632\u0627\u062F\u06CC." },
  { title: "\u0639\u0631\u0636 \u0633\u06CC\u0646\u0647", formula: "Cg \u2264 112: 0.2Cg \u2212 1; otherwise Cg/2 \u2212 Bw \u2212 Sw", evidence: "document", note: "\u062C\u0645\u0639 \u0639\u0631\u0636\u200C\u0647\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B \u0646\u0635\u0641 \u062F\u0648\u0631 \u0628\u062F\u0646 \u0628\u0627\u0642\u06CC \u0645\u06CC\u200C\u0645\u0627\u0646\u062F." },
  { title: "\u067E\u062E\u0634 \u0622\u0632\u0627\u062F\u06CC", formula: "Bw += 0.25e; Sw += 0.60e; Cw = Cg/2 + e \u2212 Bw \u2212 Sw", evidence: "assumption", note: "\u062A\u0648\u0632\u06CC\u0639 \u0645\u0647\u0646\u062F\u0633\u06CC \u0642\u0627\u0628\u0644 \u0628\u0627\u0632\u0646\u06AF\u0631\u06CC\u061B \u0646\u0633\u0628\u062A\u200C\u0647\u0627 \u0645\u062E\u062A\u0635 \u0627\u06CC\u0646 \u067E\u06CC\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC\u200C\u0627\u0646\u062F." },
  { title: "\u0639\u0631\u0636 \u06AF\u0631\u062F\u0646", formula: "Nw = neck_girth / 6", evidence: "document", note: "\u0646\u0647 neckline_girth." },
  { title: "\u062A\u0627\u062C \u062A\u062E\u062A \u062C\u0630\u0628", formula: "Cap height = measured Ac / 3 \u2212 6", evidence: "document", note: "Ac \u0627\u0632 \u0645\u0646\u062D\u0646\u06CC\u200C\u0647\u0627\u06CC \u062F\u0648\u062E\u062A\u0647\u200C\u0634\u0648\u0646\u062F\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { title: "\u062A\u0627\u062C \u0645\u0639\u0645\u0648\u0644\u06CC / \u0622\u0632\u0627\u062F", formula: "measured Ac / 3 \u2212 editable subtraction (5 / 7)", evidence: "assumption", note: "\u0645\u0646\u0628\u0639 \u0631\u0633\u0645\u06CC \u0639\u062F\u062F\u06CC \u06A9\u0627\u0645\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F\u061B \u06A9\u0627\u0631\u0628\u0631\u062F \u0641\u0631\u0645\u0648\u0644 \u062C\u0630\u0628 \u0627\u062F\u0639\u0627 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F." },
  { title: "\u0645\u0686 \u0648 \u067E\u06CC\u0644\u06CC", formula: "Opening \u2212 pleats = cuff attach = wrist + cuff ease", evidence: "source", note: "\u06F6 \u0648 \u062F\u0648 \u067E\u06CC\u0644\u06CC \u06F2\u066B\u06F5 \u0627\u0632 \u0646\u0645\u0648\u0646\u0647\u0654 \u0631\u0633\u0645\u06CC\u061B \u0637\u0648\u0644 \u0645\u0686 \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A.", url: SOURCES.shirts.url },
  { title: "\u0627\u0646\u0637\u0628\u0627\u0642 \u067E\u0627\u06CC\u0647 \u0648 \u06CC\u0642\u0647", formula: "measured stand seam = measured body neckline / 2", evidence: "source", note: "\u062D\u0644 \u0639\u062F\u062F\u06CC \u0628\u0627 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0641\u0642\u0637 CB\u061B \u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u0646\u06CC\u0632 \u0627\u0632 \u0644\u0628\u0647\u0654 \u0628\u0627\u0644\u0627\u06CC \u067E\u0627\u06CC\u0647 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.", url: SOURCES.conductors.url }
];

// olgoo/shirt-mueller/src/core/bezier.ts
var pt = (x, y) => ({ x, y });
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
var lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
var dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var unit = (a) => {
  const l = Math.hypot(a.x, a.y);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};
var line = (a, b) => ({ k: "L", a, b });
var cubic = (a, c1, c2, b) => ({ k: "C", a, c1, c2, b });
var mapSeg = (s, f) => s.k === "L" ? line(f(s.a), f(s.b)) : cubic(f(s.a), f(s.c1), f(s.c2), f(s.b));
var reverse = (s) => s.k === "L" ? line(s.b, s.a) : cubic(s.b, s.c2, s.c1, s.a);
function at(s, t) {
  if (s.k === "L") return lerp(s.a, s.b, t);
  const m = 1 - t;
  const b0 = m * m * m;
  const b1 = 3 * m * m * t;
  const b2 = 3 * m * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * s.a.x + b1 * s.c1.x + b2 * s.c2.x + b3 * s.b.x,
    y: b0 * s.a.y + b1 * s.c1.y + b2 * s.c2.y + b3 * s.b.y
  };
}
function d1(s, t) {
  if (s.k === "L") return sub(s.b, s.a);
  const m = 1 - t;
  const p = 3 * m * m;
  const q = 6 * m * t;
  const r = 3 * t * t;
  return {
    x: p * (s.c1.x - s.a.x) + q * (s.c2.x - s.c1.x) + r * (s.b.x - s.c2.x),
    y: p * (s.c1.y - s.a.y) + q * (s.c2.y - s.c1.y) + r * (s.b.y - s.c2.y)
  };
}
function tangent(s, t) {
  const d = d1(s, t);
  if (Math.hypot(d.x, d.y) > 1e-9) return unit(d);
  const e = 1e-4;
  return unit(sub(at(s, Math.min(1, t + e)), at(s, Math.max(0, t - e))));
}
function split(s, t) {
  if (s.k === "L") {
    const m2 = lerp(s.a, s.b, t);
    return [line(s.a, m2), line(m2, s.b)];
  }
  const p01 = lerp(s.a, s.c1, t);
  const p12 = lerp(s.c1, s.c2, t);
  const p23 = lerp(s.c2, s.b, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const m = lerp(p012, p123, t);
  return [cubic(s.a, p01, p012, m), cubic(m, p123, p23, s.b)];
}
var GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
var GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
function arcLen(s, t0 = 0, t1 = 1) {
  if (s.k === "L") return dist(s.a, s.b) * (t1 - t0);
  const N = 8;
  const h = (t1 - t0) / N;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const mid = t0 + h * (i + 0.5);
    for (let j = 0; j < 5; j++) {
      const v = d1(s, mid + h / 2 * GL_X[j]);
      sum += GL_W[j] * Math.hypot(v.x, v.y);
    }
  }
  return sum * h / 2;
}
var pathLen = (segs) => segs.reduce((n2, s) => n2 + arcLen(s), 0);
function atLength(segs, d) {
  let rest = d;
  for (let i = 0; i < segs.length; i++) {
    const L = arcLen(segs[i]);
    if (rest <= L || i === segs.length - 1) {
      let lo = 0;
      let hi = 1;
      for (let n2 = 0; n2 < 60; n2++) {
        const m = (lo + hi) / 2;
        if (arcLen(segs[i], 0, m) < rest) lo = m;
        else hi = m;
      }
      const t = (lo + hi) / 2;
      return { p: at(segs[i], t), t: tangent(segs[i], t) };
    }
    rest -= L;
  }
  return { p: segs[0].a, t: pt(1, 0) };
}
function tAtY(s, y) {
  const up = s.b.y >= s.a.y;
  const lo0 = Math.min(s.a.y, s.b.y);
  const hi0 = Math.max(s.a.y, s.b.y);
  if (y < lo0 - 1e-9 || y > hi0 + 1e-9) return null;
  if (s.k === "L") return hi0 === lo0 ? 0 : (y - s.a.y) / (s.b.y - s.a.y);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (at(s, m).y < y === up) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
var emptyBox = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
var grow = (b, p) => {
  b.x0 = Math.min(b.x0, p.x);
  b.y0 = Math.min(b.y0, p.y);
  b.x1 = Math.max(b.x1, p.x);
  b.y1 = Math.max(b.y1, p.y);
  return b;
};
function segBox(s, b = emptyBox()) {
  grow(b, s.a);
  grow(b, s.b);
  if (s.k === "C") {
    ["x", "y"].forEach((k) => {
      const a = -s.a[k] + 3 * s.c1[k] - 3 * s.c2[k] + s.b[k];
      const m = 2 * (s.a[k] - 2 * s.c1[k] + s.c2[k]);
      const c = s.c1[k] - s.a[k];
      const roots = [];
      if (Math.abs(a) < 1e-12) {
        if (Math.abs(m) > 1e-12) roots.push(-c / m);
      } else {
        const q = m * m - 4 * a * c;
        if (q >= 0) roots.push((-m + Math.sqrt(q)) / (2 * a), (-m - Math.sqrt(q)) / (2 * a));
      }
      roots.filter((t) => t > 0 && t < 1).forEach((t) => grow(b, at(s, t)));
    });
  }
  return b;
}
var pathBox = (segs, b = emptyBox()) => {
  segs.forEach((s) => segBox(s, b));
  return b;
};
function flattenPath(segs, tolerance = 0.01) {
  const out = [];
  const append = (p) => {
    if (!out.length || dist(out[out.length - 1], p) > 1e-8) out.push(p);
  };
  const visit = (s, depth) => {
    if (s.k === "L") {
      append(s.a);
      append(s.b);
      return;
    }
    const u = sub(s.b, s.a), d = Math.hypot(u.x, u.y);
    const gap = (p) => d > 1e-10 ? Math.abs(u.y * (p.x - s.a.x) - u.x * (p.y - s.a.y)) / d : dist(p, s.a);
    if (depth >= 14 || Math.max(gap(s.c1), gap(s.c2)) <= tolerance) {
      append(s.a);
      append(s.b);
      return;
    }
    const [a, b] = split(s, 0.5);
    visit(a, depth + 1);
    visit(b, depth + 1);
  };
  segs.forEach((s) => visit(s, 0));
  return out;
}
function polygonPath(points) {
  const p = points.length > 1 && dist(points[0], points[points.length - 1]) < 1e-8 ? points.slice(0, -1) : points;
  return p.map((q, i) => line(q, p[(i + 1) % p.length]));
}

// olgoo/shirt-mueller/src/core/draft.ts
var PIECE_DEFINITIONS = [
  { id: "back", name: "\u067E\u0634\u062A", english: "Back", code: "01", cut: 1, fold: true, mirrored: false, interfacing: 0, evidence: "assumption", note: "\u06CC\u06A9\u200C\u0628\u0627\u0631 \u0631\u0648\u06CC \u062F\u0648\u0644\u0627\u06CC \u0628\u0633\u062A\u0647\u061B \u0628\u062F\u0648\u0646 \u067E\u06CC\u0644\u06CC \u06CC\u0627 \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A." },
  { id: "yoke", name: "\u06CC\u0648\u06A9 \u067E\u0634\u062A", english: "Back yoke", code: "02", cut: 2, fold: true, mirrored: false, interfacing: 0, evidence: "document", note: "\u062F\u0648 \u0644\u0627\u06CC\u0647 \u0631\u0648\u06CC \u062F\u0648\u0644\u0627\u06CC \u0628\u0633\u062A\u0647\u061B \u0639\u0645\u0642 \u06CC\u0648\u06A9 \u0642\u0627\u0628\u0644 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u0627\u0633\u062A." },
  { id: "front_left", name: "\u062C\u0644\u0648\u06CC \u0686\u067E", english: "Wearer left \xB7 buttonholes", code: "03", cut: 1, fold: false, mirrored: false, interfacing: 0, evidence: "assumption", note: "\u0686\u067E\u0650 \u067E\u0648\u0634\u0646\u062F\u0647\u061B \u0645\u062D\u0644 \u062C\u0627\u062F\u06A9\u0645\u0647 \u0631\u0648\u06CC CF. \u0631\u0648\u06A9\u0634 \u0633\u062C\u0627\u0641 \u062C\u062F\u0627\u06AF\u0627\u0646\u0647 \u0627\u0633\u062A." },
  { id: "front_right", name: "\u062C\u0644\u0648\u06CC \u0631\u0627\u0633\u062A", english: "Wearer right \xB7 buttons", code: "04", cut: 1, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "\u0631\u0627\u0633\u062A\u0650 \u067E\u0648\u0634\u0646\u062F\u0647\u061B \u0642\u0631\u06CC\u0646\u0647\u0654 \u0648\u0627\u0642\u0639\u06CC \u062C\u0644\u0648\u060C \u062F\u06A9\u0645\u0647 \u0631\u0648\u06CC CF." },
  { id: "placket_left", name: "\u0633\u062C\u0627\u0641 \u062C\u0627\u062F\u06A9\u0645\u0647", english: "Left placket facing", code: "05", cut: 1, fold: false, mirrored: false, interfacing: 1, evidence: "assumption", note: "\u0631\u0648\u06A9\u0634 \u062C\u062F\u0627 \u0628\u0647 \u067E\u0647\u0646\u0627\u06CC \u0633\u0647 \u0628\u0631\u0627\u0628\u0631 \u0633\u062C\u0627\u0641\u061B \u0628\u0647 \u0644\u0628\u0647\u0654 \u0645\u0648\u062C\u0648\u062F \u0648\u0635\u0644 \u0648 \u0628\u0647 \u062F\u0627\u062E\u0644 \u0628\u0631\u0645\u06CC\u200C\u06AF\u0631\u062F\u062F\u060C \u0639\u0631\u0636 \u062A\u0646\u0647 \u0627\u0636\u0627\u0641\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F. \u0628\u0627\u0632\u062A\u0627\u0628 \u06A9\u0627\u0645\u0644 \u0647\u0644\u0627\u0644 \u0645\u0631\u062C\u0639 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." },
  { id: "placket_right", name: "\u0633\u062C\u0627\u0641 \u062F\u06A9\u0645\u0647", english: "Right placket facing", code: "06", cut: 1, fold: false, mirrored: false, interfacing: 1, evidence: "assumption", note: "\u0631\u0648\u06A9\u0634 \u062C\u062F\u0627 \u0628\u0627 \u062F\u0648 \u0639\u0631\u0636 \u0633\u062C\u0627\u0641\u061B \u0637\u0648\u0644 \u0627\u062A\u0635\u0627\u0644 \u0628\u0631\u0627\u0628\u0631 \u0644\u0628\u0647\u0654 \u062C\u0644\u0648\u06CC \u0631\u0627\u0633\u062A." },
  { id: "sleeve", name: "\u0622\u0633\u062A\u06CC\u0646", english: "Asymmetric sleeve", code: "07", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "\u062F\u0648 \u0639\u062F\u062F \u0642\u0631\u06CC\u0646\u0647\u061B \u062C\u0644\u0648 \u062A\u06A9\u200C\u0686\u0631\u062A\u060C \u067E\u0634\u062A \u062F\u0648\u0686\u0631\u062A. \u062A\u0627\u062C \u0648 \u062D\u0644\u0642\u0647 \u062C\u062F\u0627 \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u0634\u0648\u0646\u062F." },
  { id: "tower_placket", name: "\u067E\u0644\u0627\u06A9\u062A \u0628\u0631\u062C\u06CC", english: "Tower placket", code: "08", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "\u0647\u0646\u062F\u0633\u0647\u0654 \u0627\u062C\u0631\u0627\u06CC\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC\u061B \u062E\u0637 \u0627\u062A\u0635\u0627\u0644 \u0628\u0627 \u0637\u0648\u0644 \u0648\u0627\u0642\u0639\u06CC \u0686\u0627\u06A9 \u062A\u0637\u0628\u06CC\u0642 \u062F\u0627\u0631\u062F. \u0627\u0628\u062A\u062F\u0627 \u0646\u0645\u0648\u0646\u0647\u0654 \u062C\u062F\u0627 \u0628\u062F\u0648\u0632\u06CC\u062F." },
  { id: "underplacket", name: "\u0646\u0648\u0627\u0631 \u0632\u06CC\u0631\u0686\u0627\u06A9", english: "Under placket", code: "09", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "\u062F\u0648 \u0646\u0648\u0627\u0631 \u0642\u0631\u06CC\u0646\u0647\u061B \u062E\u0637 \u062A\u0627\u06CC \u0648\u0633\u0637 \u0648 \u062E\u0637 \u0627\u062A\u0635\u0627\u0644 \u0686\u0627\u06A9 \u0645\u0634\u062E\u0635 \u0627\u0633\u062A." },
  { id: "cuff", name: "\u0645\u0686", english: "Folded cuff", code: "10", cut: 2, fold: false, mirrored: true, interfacing: 2, evidence: "source", note: "\u062F\u0648 \u0639\u062F\u062F\u061B \u0647\u0631 \u0642\u0637\u0639\u0647 \u0627\u0632 \u062E\u0637 \u0645\u06CC\u0627\u0646\u06CC \u062A\u0627 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0644\u0627\u06CC\u06CC \u0641\u0642\u0637 \u062F\u0631 \u0646\u06CC\u0645\u0647\u0654 \u0645\u0634\u062E\u0635\u200C\u0634\u062F\u0647. \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0627\u0632 \u0627\u062A\u0635\u0627\u0644 \u0622\u0633\u062A\u06CC\u0646 \u062C\u062F\u0627 \u0627\u0633\u062A." },
  { id: "collar_stand", name: "\u067E\u0627\u06CC\u0647\u0654 \u06CC\u0642\u0647", english: "Collar stand", code: "11", cut: 2, fold: true, mirrored: false, interfacing: 1, evidence: "assumption", note: "\u062F\u0648 \u0639\u062F\u062F \u0631\u0648\u06CC \u062F\u0648\u0644\u0627\u06CC \u0628\u0633\u062A\u0647\u060C \u06CC\u06A9 \u0644\u0627\u06CC\u0647 \u0644\u0627\u06CC\u06CC\u061B \u0637\u0648\u0644 \u0627\u062A\u0635\u0627\u0644 \u0628\u0627 \u062A\u063A\u06CC\u06CC\u0631 CB \u062A\u0646\u0638\u06CC\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0646\u0634\u0627\u0646 CF \u062F\u0631 \u0686\u067E\u0650 \u067E\u0648\u0634\u0646\u062F\u0647 \u062C\u0627\u062F\u06A9\u0645\u0647 \u0648 \u062F\u0631 \u0631\u0627\u0633\u062A \u062F\u06A9\u0645\u0647 \u0627\u0633\u062A.", markNote: "CF: \u0686\u067E \u062C\u0627\u062F\u06A9\u0645\u0647 / \u0631\u0627\u0633\u062A \u062F\u06A9\u0645\u0647" },
  { id: "collar", name: "\u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u06CC\u0642\u0647", english: "Collar fall", code: "12", cut: 2, fold: true, mirrored: false, interfacing: 1, evidence: "assumption", note: "\u062F\u0648 \u0639\u062F\u062F \u0631\u0648\u06CC \u062F\u0648\u0644\u0627\u06CC \u0628\u0633\u062A\u0647 \u0648 \u06CC\u06A9 \u0644\u0627\u06CC\u0647 \u0644\u0627\u06CC\u06CC. \u067E\u0647\u0646\u0627 \u0627\u0632 \u0645\u0646\u0628\u0639 \u0631\u0633\u0645\u06CC\u060C \u0634\u06A9\u0644 \u06A9\u0627\u0645\u0644 \u0646\u0648\u06A9 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A." },
  { id: "pocket", name: "\u062C\u06CC\u0628 \u0633\u06CC\u0646\u0647", english: "Chest pocket", code: "13", cut: 1, fold: false, mirrored: false, interfacing: 0, evidence: "assumption", note: "\u06CC\u06A9 \u0639\u062F\u062F \u0631\u0648\u06CC \u062C\u0644\u0648\u06CC \u0686\u067E\u061B \u0645\u062D\u0644 \u0646\u0635\u0628 \u0648 \u0627\u0628\u0639\u0627\u062F \u0642\u0627\u0628\u0644 \u0628\u0627\u0632\u0628\u06CC\u0646\u06CC \u062F\u0631 \u067E\u0631\u0648." }
];
var rev = (segs) => [...segs].reverse().map(reverse);
var rect = (x, y, w, h) => [line(pt(x, y), pt(x + w, y)), line(pt(x + w, y), pt(x + w, y + h)), line(pt(x + w, y + h), pt(x, y + h)), line(pt(x, y + h), pt(x, y))];
function makePiece(id, outline, extra = {}) {
  const def = PIECE_DEFINITIONS.find((d) => d.id === id);
  if (!def) throw new Error(`Unknown piece ${id}`);
  const b = pathBox(outline);
  return { ...def, outline, edges: {}, guides: [], notches: [], marks: [], grain: { a: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.4), b: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.75) }, labelAt: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.35), ...extra };
}
function splitPathAtY(segs, y) {
  const before = [], after = [];
  let done = false;
  for (const s of segs) {
    if (done) {
      after.push(s);
      continue;
    }
    if (s.b.y < y - 1e-9) {
      before.push(s);
      continue;
    }
    const t = tAtY(s, y);
    if (t !== null) {
      const [a, b] = split(s, t);
      before.push(a);
      after.push(b);
      done = true;
    } else after.push(s);
  }
  return [before, after];
}
function solveWidth(length, build) {
  let lo = 1e-3, hi = Math.max(2, length * 1.5);
  for (let i = 0; i < 65; i++) {
    const mid = (lo + hi) / 2;
    if (pathLen(build(mid)) < length) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
function notch(path, distance, id, count = 1) {
  const q = atLength(path, Math.max(0, Math.min(pathLen(path), distance)));
  return { p: q.p, tangent: q.t, count, id };
}
function mirrorPiece(piece, id) {
  const f = (p) => pt(-p.x, p.y);
  const map = (path) => path.map((s) => mapSeg(s, f));
  return { ...piece, ...PIECE_DEFINITIONS.find((d) => d.id === id), outline: map(piece.outline), edges: Object.fromEntries(Object.entries(piece.edges).map(([k, v]) => [k, map(v)])), guides: piece.guides.map((g) => ({ ...g, segs: map(g.segs) })), marks: piece.marks.filter((m) => m.type !== "placement").map((m) => ({ ...m, segs: map(m.segs) })), notches: piece.notches.map((n2) => ({ ...n2, p: f(n2.p), tangent: f(n2.tangent) })), grain: { a: f(piece.grain.a), b: f(piece.grain.b) }, labelAt: f(piece.labelAt), hem: piece.hem ? { path: map(piece.hem.path), direction: piece.hem.direction } : void 0 };
}
function draftShirt(project) {
  const { m, p } = project;
  const errors = [];
  const raw = rawWidths(m.chest);
  const bwBase = m.measured_back_width > 0 ? m.measured_back_width / 2 : raw.back;
  const bw = bwBase + p.chest_half_ease * p.back_ease_share;
  const sw = raw.scye + p.chest_half_ease * p.scye_ease_share;
  const cw = m.chest / 2 + p.chest_half_ease - bw - sw;
  const sd = (m.measured_scye_depth > 0 ? m.measured_scye_depth : m.chest / 10 + 12) + p.scye_ease - p.scye_raise;
  const wy = m.back_waist_length, hy = wy + m.waist_to_hip, sideBottom = m.shirt_length - p.hem_drop;
  const balance = m.front_waist_length - m.back_waist_length;
  const delta = Math.max(0, m.waist - m.chest) * p.belly_share / 4;
  const qChest = (m.chest + 2 * p.chest_half_ease) / 4;
  const qWaist = (m.waist + p.waist_ease) / 4, qHip = (m.hip + p.hip_ease) / 4;
  const nw = m.neck_girth / 6, dx = Math.sqrt(Math.max(0.01, m.shoulder_length ** 2 - m.shoulder_drop ** 2));
  const bN = pt(nw, -p.shoulder_shift), bS = pt(nw + dx, m.shoulder_drop - p.shoulder_shift);
  const fN = pt(nw, p.shoulder_shift), fS = pt(nw + dx, m.shoulder_drop + p.shoulder_shift);
  const frontBottom = m.shirt_length + balance;
  const bCB = pt(0, m.back_neck_depth), fCF = pt(0, fN.y + m.front_neck_depth);
  const nf = p.neck_curve_factor;
  const bNeck = [cubic(bCB, pt(nw * nf, bCB.y), pt(nw, bN.y + (bCB.y - bN.y) * nf), bN)];
  const fNeck = [cubic(fCF, pt(nw * nf, fCF.y), pt(nw, fN.y + m.front_neck_depth * nf), fN)];
  const backU = pt(qChest - delta, sd), frontU = pt(qChest + delta, sd);
  const bPitch = pt(bw - p.armhole_back_shape, sd * 0.72);
  const fPitch = pt(cw - p.armhole_front_shape, sd - sw / 4);
  const bArm = [
    cubic(bS, pt(bS.x + 0.4, bS.y + (bPitch.y - bS.y) * 0.45), pt(bPitch.x - 0.5, bPitch.y - 3), bPitch),
    cubic(bPitch, pt(bPitch.x + 0.3, sd - 1), pt(backU.x - 2, sd), backU)
  ];
  const fArm = [
    cubic(fS, pt(fS.x - 0.4, fS.y + (fPitch.y - fS.y) * 0.45), pt(fPitch.x - 0.8, fPitch.y - 3), fPitch),
    cubic(fPitch, pt(fPitch.x + 1.5, sd), pt(frontU.x - 3, sd), frontU)
  ];
  const side = (offset) => {
    const u = pt(qChest + offset, sd), w = pt(qWaist + offset, wy), h = pt(qHip + offset, hy), e = pt(qHip + offset, sideBottom);
    return [cubic(u, pt(u.x, sd + (wy - sd) / 3), pt(w.x, wy - (wy - sd) / 3), w), cubic(w, pt(w.x, wy + (hy - wy) / 3), pt(h.x, hy - (hy - wy) / 3), h), line(h, e)];
  };
  const bSide = side(-delta), fSide = side(delta);
  const bE = bSide[bSide.length - 1].b, fE = fSide[fSide.length - 1].b;
  const bHem = [cubic(bE, pt(bE.x * 0.75, sideBottom), pt(bE.x * 0.3, m.shirt_length), pt(0, m.shirt_length))];
  const fHem = [cubic(fE, pt(fE.x * 0.75, sideBottom), pt(fE.x * 0.3, frontBottom), pt(-p.overlap, frontBottom))];
  const [yokeArm, lowerArm] = splitPathAtY(bArm, p.yoke_depth);
  const cut = yokeArm.length ? yokeArm[yokeArm.length - 1].b : pt(bw, p.yoke_depth);
  const yokeSeam = [line(pt(0, p.yoke_depth), cut)];
  const bGuides = [
    { id: "chest", segs: [line(pt(0, sd), backU)], label: "\u062E\u0637 \u0633\u06CC\u0646\u0647" },
    { id: "waist", segs: [line(pt(0, wy), pt(qWaist - delta, wy))], label: "\u062E\u0637 \u06A9\u0645\u0631" },
    { id: "hip", segs: [line(pt(0, hy), pt(qHip - delta, hy))], label: "\u062E\u0637 \u0628\u0627\u0633\u0646" },
    { id: "bw", segs: [line(pt(0, sd), pt(bw, sd))] },
    { id: "scye_back", segs: [line(pt(bw, sd), backU)] },
    { id: "back_pitch", segs: [line(pt(bw, p.yoke_depth), pt(bw, sd))] }
  ];
  const b = makePiece("back", [...yokeSeam, ...lowerArm, ...bSide, ...bHem, line(pt(0, m.shirt_length), pt(0, p.yoke_depth))], {
    edges: { yoke: yokeSeam, armhole: lowerArm, side: bSide, hem: bHem, fold: [line(pt(0, m.shirt_length), pt(0, p.yoke_depth))] },
    guides: bGuides,
    foldX: 0,
    hem: { path: bHem, direction: pt(0, 1) },
    labelAt: pt(qChest * 0.48, sd + 10),
    grain: { a: pt(qChest * 0.46, wy - 4), b: pt(qChest * 0.46, hy + 3) },
    notches: [notch(yokeSeam, pathLen(yokeSeam) * 0.5, "yoke-mid"), notch(bSide, pathLen(bSide.slice(0, 1)), "waist"), notch(bSide, pathLen(bSide.slice(0, 2)), "hip")]
  });
  const y = makePiece("yoke", [...bNeck, line(bN, bS), ...yokeArm, ...rev(yokeSeam), line(pt(0, p.yoke_depth), bCB)], {
    edges: { neckline: bNeck, shoulder: [line(bN, bS)], armhole: yokeArm, yoke: rev(yokeSeam) },
    foldX: 0,
    labelAt: pt(Math.min(cut.x * 0.45, 10), p.yoke_depth - 3.3),
    grain: { a: pt(cut.x * 0.75, p.yoke_depth - 4), b: pt(cut.x * 0.75, p.yoke_depth - 1) },
    notches: [notch(yokeSeam, pathLen(yokeSeam) * 0.5, "yoke-mid")]
  });
  const frontEdge = [line(pt(-p.overlap, frontBottom), pt(-p.overlap, fCF.y))];
  const fGuides = [
    { id: "chest", segs: [line(pt(0, sd), frontU)], label: "\u062E\u0637 \u0633\u06CC\u0646\u0647" },
    { id: "waist", segs: [line(pt(0, wy), pt(qWaist + delta, wy))], label: "\u062E\u0637 \u06A9\u0645\u0631" },
    { id: "hip", segs: [line(pt(0, hy), pt(qHip + delta, hy))], label: "\u062E\u0637 \u0628\u0627\u0633\u0646" },
    { id: "cw", segs: [line(pt(0, sd), pt(cw, sd))] },
    { id: "scye_front", segs: [line(pt(cw, sd), frontU)] },
    { id: "CF", segs: [line(fCF, pt(0, frontBottom))], label: "CF" },
    ...Math.abs(balance) > 1e-3 ? [{ id: "front_balance", segs: [line(pt(0, wy + balance), pt(qWaist + delta, wy))], label: "\u062A\u0639\u0627\u062F\u0644 \u062C\u0644\u0648\u061B \u0641\u0631\u0636" }] : [],
    { id: "front_pitch", segs: [line(pt(cw, fN.y), pt(cw, hy))] }
  ];
  const f = makePiece("front_left", [line(pt(-p.overlap, fCF.y), fCF), ...fNeck, line(fN, fS), ...fArm, ...fSide, ...fHem, ...frontEdge], {
    edges: { neckline: fNeck, shoulder: [line(fN, fS)], armhole: fArm, side: fSide, hem: fHem, placket_attach: frontEdge },
    guides: fGuides,
    labelAt: pt(qChest * 0.48, sd + 10),
    grain: { a: pt(qChest * 0.5, wy - 4), b: pt(qChest * 0.5, hy + 3) },
    hem: { path: fHem, direction: pt(0, 1) },
    notches: [notch(fSide, pathLen(fSide.slice(0, 1)), "waist"), notch(fSide, pathLen(fSide.slice(0, 2)), "hip")]
  });
  for (let by = fCF.y + p.first_button, i = 0; by <= m.shirt_length - 4; by += p.button_spacing, i++) f.marks.push({ id: `buttonhole-${i}`, type: "buttonhole", segs: [line(pt(-p.buttonhole_length / 2, by), pt(p.buttonhole_length / 2, by))] });
  if (project.pocketEnabled) {
    const px = p.pocket_cf_distance, py = sd + p.pocket_top_drop;
    f.marks.push({ id: "pocket-position", type: "placement", segs: [line(pt(px, py + 2), pt(px, py)), line(pt(px, py), pt(px + p.pocket_width, py)), line(pt(px + p.pocket_width, py), pt(px + p.pocket_width, py + 2))], label: "\u0645\u062D\u0644 \u062C\u06CC\u0628 \xB7 \u0641\u0631\u0636" });
  }
  const fr = mirrorPiece(f, "front_right");
  fr.marks = fr.marks.filter((mark) => mark.type !== "buttonhole");
  for (let by = fCF.y + p.first_button, i = 0; by <= m.shirt_length - 4; by += p.button_spacing, i++) fr.marks.push({ id: `button-${i}`, type: "button", segs: [line(pt(-0.22, by), pt(0.22, by)), line(pt(0, by - 0.22), pt(0, by + 0.22))] });
  const frontLen = pathLen(fArm), backLen = pathLen(bArm), ac = frontLen + backLen;
  const capHeight = ac / 3 - p.cap_subtract;
  const frontCap = (width) => [cubic(pt(-width, capHeight), pt(-width, capHeight * p.cap_front_shape), pt(-width * 0.5, 0), pt(0, 0))];
  const backCap = (width) => [cubic(pt(0, 0), pt(width * 0.5, 0), pt(width, capHeight * p.cap_back_shape), pt(width, capHeight))];
  const wf = solveWidth(frontLen + p.cap_ease * p.cap_front_ease_share, frontCap), wb = solveWidth(backLen + p.cap_ease * (1 - p.cap_front_ease_share), backCap);
  const fCap = frontCap(wf), bCap = backCap(wb);
  const opening = m.wrist_girth + p.cuff_ease + p.pleat_count * p.pleat_intake;
  const hemCentre = (wb - wf) / 2, sleeveBottom = m.sleeve_length - p.cuff_height;
  const sL = pt(hemCentre - opening / 2, sleeveBottom), sR = pt(hemCentre + opening / 2, sleeveBottom);
  const sRight = [line(pt(wb, capHeight), sR)], sLeft = [line(sL, pt(-wf, capHeight))];
  const sHem = [line(sR, sL)];
  const slitX = sR.x - p.slit_offset;
  const slit = [line(pt(slitX, sleeveBottom), pt(slitX, sleeveBottom - p.slit_length))];
  const sleeve = makePiece("sleeve", [...fCap, ...bCap, ...sRight, ...sHem, ...sLeft], {
    edges: { cap_front: fCap, cap_back: bCap, underarm_front: sLeft, underarm_back: sRight, opening: sHem, slit },
    labelAt: pt(0, capHeight + 11),
    grain: { a: pt(0, capHeight + 16), b: pt(0, sleeveBottom - 7) },
    guides: [{ id: "bicep", segs: [line(pt(-wf, capHeight), pt(wb, capHeight))], label: "\u062E\u0637 \u0628\u0627\u0632\u0648" }, { id: "elbow", segs: [line(pt(-wf * 0.8, sleeveBottom * 0.58), pt(wb * 0.8, sleeveBottom * 0.58))], label: "\u062E\u0637 \u0622\u0631\u0646\u062C" }],
    marks: [{ id: "slit", type: "slit", segs: slit, label: "\u0686\u0627\u06A9" }],
    notches: [notch(fCap, p.front_notch_distance, "front", 1), notch(rev(bCap), p.back_notch_distance, "back", 2), notch(fCap, pathLen(fCap), "shoulder")]
  });
  for (let i = 0; i < p.pleat_count; i++) {
    const x = sL.x + 3 + i * (p.pleat_intake + 1.5);
    sleeve.marks.push({ id: `pleat-${i}`, type: "pleat", segs: [line(pt(x, sleeveBottom), pt(x, sleeveBottom - 4)), line(pt(x + p.pleat_intake, sleeveBottom), pt(x + p.pleat_intake, sleeveBottom - 4)), line(pt(x, sleeveBottom - 3), pt(x + p.pleat_intake, sleeveBottom - 3))] });
  }
  const fn = notch(fArm, frontLen - p.front_notch_distance, "front");
  f.notches.push(fn);
  fr.notches.push({ ...fn, p: pt(-fn.p.x, fn.p.y), tangent: pt(-fn.tangent.x, fn.tangent.y) });
  const bn = notch(bArm, backLen - p.back_notch_distance, "back", 2);
  (bn.p.y <= p.yoke_depth ? y : b).notches.push(bn);
  const cuffAttach = m.wrist_girth + p.cuff_ease, cuffLength = cuffAttach + p.cuff_overlap;
  const cuff = makePiece("cuff", rect(0, 0, cuffLength, 2 * p.cuff_height), {
    edges: { attach: [line(pt(0, 0), pt(cuffAttach, 0))] },
    labelAt: pt(cuffLength / 2, p.cuff_height - 1.5),
    grain: { a: pt(3, p.cuff_height + 2), b: pt(cuffLength - 3, p.cuff_height + 2) },
    interfaceArea: rect(0, 0, cuffLength, p.cuff_height),
    marks: [{ id: "fold", type: "fold", segs: [line(pt(0, p.cuff_height), pt(cuffLength, p.cuff_height))], label: "\u062E\u0637 \u062A\u0627" }, { id: "overlap", type: "fold", segs: [line(pt(cuffAttach, 0), pt(cuffAttach, p.cuff_height))] }, { id: "button", type: "button", segs: [line(pt(p.cuff_overlap / 2 - 0.2, p.cuff_height / 2), pt(p.cuff_overlap / 2 + 0.2, p.cuff_height / 2))] }, { id: "buttonhole", type: "buttonhole", segs: [line(pt(cuffLength - p.cuff_overlap / 2 - p.buttonhole_length / 2, p.cuff_height / 2), pt(cuffLength - p.cuff_overlap / 2 + p.buttonhole_length / 2, p.cuff_height / 2))] }],
    notches: [notch([line(pt(0, 0), pt(cuffAttach, 0))], cuffAttach / 2, "cuff-mid")]
  });
  const neckline = pathLen(bNeck) + pathLen(fNeck), cfX = neckline;
  const bottom = (cbx2) => {
    const span = cfX - cbx2, a = pt(cbx2, p.collar_roll), q = pt(cbx2 + span / 4, 0), z = pt(cfX, p.stand_front_rise);
    return [cubic(a, pt(cbx2 + span * 0.1, a.y), pt(cbx2 + span * 0.2, 0), q), cubic(q, pt(cbx2 + span * 0.55, 0), pt(cbx2 + span * 0.85, z.y), z)];
  };
  let cbLo = -neckline * 0.3, cbHi = neckline * 0.5;
  for (let i = 0; i < 65; i++) {
    const mid = (cbLo + cbHi) / 2;
    if (pathLen(bottom(mid)) > neckline) cbLo = mid;
    else cbHi = mid;
  }
  const cbx = (cbLo + cbHi) / 2, standBottom = bottom(cbx), standStart = standBottom[0].a, standEnd = standBottom[standBottom.length - 1].b;
  const topMap = (q) => pt(q.x, q.y - (p.stand_height + (p.stand_front_height - p.stand_height) * ((q.x - cbx) / (cfX - cbx))));
  const standTop = standBottom.map((s) => mapSeg(s, topMap)), topStart = standTop[0].a, topEnd = standTop[standTop.length - 1].b;
  const outerBottom = pt(cfX + p.overlap, standEnd.y), outerTop = pt(cfX + p.overlap, topEnd.y);
  const stand = makePiece("collar_stand", [...standBottom, line(standEnd, outerBottom), line(outerBottom, outerTop), line(outerTop, topEnd), ...rev(standTop), line(topStart, standStart)], {
    foldX: cbx,
    edges: { body_attach: standBottom, collar_attach: standTop },
    labelAt: pt((cbx + cfX) / 2, -0.8),
    grain: { a: pt(cbx + 2, -0.3), b: pt(cfX - 3, -0.3) },
    marks: [{ id: "CF", type: "fold", segs: [line(standEnd, topEnd)] }, { id: "stand-hole", type: "buttonhole", segs: [line(pt(cfX - p.buttonhole_length / 2, (outerTop.y + outerBottom.y) / 2), pt(cfX + p.buttonhole_length / 2, (outerTop.y + outerBottom.y) / 2))] }],
    notches: [notch(standBottom, pathLen(bNeck), "shoulder-neck")]
  });
  const collarBase = (width) => [cubic(pt(0, 0), pt(width * 0.4, 0), pt(width * 0.7, -p.collar_fall_roll), pt(width, -p.collar_fall_roll))];
  const collarW = solveWidth(pathLen(standTop), collarBase), collarBottom = collarBase(collarW);
  const collarEnd = collarBottom[collarBottom.length - 1].b, collarTip = pt(collarW + p.collar_tip, -p.collar_width - p.collar_fall_roll);
  const collar = makePiece("collar", [...collarBottom, line(collarEnd, collarTip), line(collarTip, pt(collarW * 0.45, -p.collar_width)), line(pt(collarW * 0.45, -p.collar_width), pt(0, -p.collar_width)), line(pt(0, -p.collar_width), pt(0, 0))], {
    foldX: 0,
    edges: { stand_attach: collarBottom },
    labelAt: pt(collarW / 2, -p.collar_width / 2),
    grain: { a: pt(2, -1), b: pt(collarW - 3, -1) },
    notches: [notch(collarBottom, pathLen(collarBottom) / 2, "collar-mid")]
  });
  const placketLen = pathLen(frontEdge);
  const placket = (id, folds) => {
    const width = p.placket_width * folds, piece = makePiece(id, rect(0, 0, width, placketLen), { rotated: true, edges: { attach: [line(pt(0, 0), pt(0, placketLen))] }, labelAt: pt(width / 2, placketLen / 2), grain: { a: pt(width / 2, 3), b: pt(width / 2, placketLen - 3) }, interfaceArea: rect(0, 0, p.placket_width, placketLen) });
    for (let i = 1; i < folds; i++) piece.marks.push({ id: `fold-${i}`, type: "fold", segs: [line(pt(i * p.placket_width, 0), pt(i * p.placket_width, placketLen))] });
    return piece;
  };
  const tw = p.tower_width * 2 + 2, th = p.slit_length + 4.5;
  const tower = makePiece("tower_placket", [line(pt(0, 2.5), pt(tw - p.tower_width, 2.5)), line(pt(tw - p.tower_width, 2.5), pt(tw - p.tower_width / 2, 0)), line(pt(tw - p.tower_width / 2, 0), pt(tw, 2.5)), line(pt(tw, 2.5), pt(tw, th)), line(pt(tw, th), pt(0, th)), line(pt(0, th), pt(0, 2.5))], {
    edges: { slit_attach: [line(pt(p.tower_width, 2.5), pt(p.tower_width, 2.5 + p.slit_length))] },
    labelAt: pt(tw / 2, th * 0.55),
    marks: [{ id: "tower-fold", type: "fold", segs: [line(pt(p.tower_width, 2.5), pt(p.tower_width, th)), line(pt(tw - 1, 2.5), pt(tw - 1, th))] }]
  });
  const under = makePiece("underplacket", rect(0, 0, p.underplacket_width, p.slit_length + 2), { edges: { slit_attach: [line(pt(0, 1), pt(0, p.slit_length + 1))] }, marks: [{ id: "under-fold", type: "fold", segs: [line(pt(p.underplacket_width / 2, 0), pt(p.underplacket_width / 2, p.slit_length + 2))] }] });
  const pocket = makePiece("pocket", [line(pt(0, 0), pt(p.pocket_width, 0)), line(pt(p.pocket_width, 0), pt(p.pocket_width, p.pocket_height - 2)), line(pt(p.pocket_width, p.pocket_height - 2), pt(p.pocket_width / 2, p.pocket_height)), line(pt(p.pocket_width / 2, p.pocket_height), pt(0, p.pocket_height - 2)), line(pt(0, p.pocket_height - 2), pt(0, 0))], { hem: { path: [line(pt(0, 0), pt(p.pocket_width, 0))], direction: pt(0, -1) }, labelAt: pt(p.pocket_width / 2, 4), grain: { a: pt(p.pocket_width / 2, 6), b: pt(p.pocket_width / 2, p.pocket_height - 3) } });
  const pieces = [b, y, f, fr, placket("placket_left", 3), placket("placket_right", 2), sleeve, tower, under, cuff, stand, collar, ...project.pocketEnabled ? [pocket] : []];
  if (!(sd < wy - 3 && hy < sideBottom - 1)) errors.push("\u062A\u0631\u062A\u06CC\u0628 \u0642\u062F\u06CC \u0633\u06CC\u0646\u0647\u060C \u06A9\u0645\u0631\u060C \u0628\u0627\u0633\u0646 \u0648 \u067E\u0627\u06CC\u06CC\u0646 \u067E\u06CC\u0631\u0627\u0647\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A\u061B \u0642\u062F \u067E\u06CC\u0631\u0627\u0647\u0646 \u06CC\u0627 \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u0631\u0627 \u0627\u0635\u0644\u0627\u062D \u06A9\u0646\u06CC\u062F.");
  if (!(p.yoke_depth > bS.y + 1 && p.yoke_depth < sd - 3)) errors.push("\u0639\u0645\u0642 \u06CC\u0648\u06A9 \u0628\u0627 \u0634\u0627\u0646\u0647 \u06CC\u0627 \u062D\u0644\u0642\u0647 \u062A\u062F\u0627\u062E\u0644 \u062F\u0627\u0631\u062F.");
  if (capHeight < 3 || capHeight >= Math.min(frontLen, backLen) - 0.5 || sleeveBottom <= capHeight + p.slit_length + 4) errors.push("\u0642\u062F \u0622\u0633\u062A\u06CC\u0646\u060C \u0686\u0627\u06A9 \u06CC\u0627 \u0627\u0631\u062A\u0641\u0627\u0639 \u062A\u0627\u062C \u0646\u0627\u0633\u0627\u0632\u06AF\u0627\u0631 \u0627\u0633\u062A.");
  if (bw > backU.x - 0.5 || cw > frontU.x - 0.5 || cw <= 3 || p.back_ease_share + p.scye_ease_share >= 0.99) errors.push("\u062A\u0642\u0633\u06CC\u0645 \u06A9\u0627\u0631\u0648\u0631\u060C \u0639\u0631\u0636 \u062D\u0644\u0642\u0647 \u06CC\u0627 \u0633\u0647\u0645 \u0622\u0632\u0627\u062F\u06CC \u0628\u0627 \u067E\u0647\u0646\u0627\u06CC \u062A\u0646\u0647 \u0633\u0627\u0632\u06AF\u0627\u0631 \u0646\u06CC\u0633\u062A.");
  if (Math.abs(balance) > 6) errors.push("\u0627\u062E\u062A\u0644\u0627\u0641 \u0642\u062F \u062C\u0644\u0648 \u0648 \u067E\u0634\u062A \u062E\u0627\u0631\u062C \u0627\u0632 \u0645\u062D\u062F\u0648\u062F\u0647\u0654 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u0633\u062A (\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631).");
  const abw = Math.max(m.waist / 4 - p.abdomen_deduction, cw);
  f.guides.push({ id: "abdomen", segs: [line(pt(0, wy), pt(abw, wy))] });
  fr.guides.push({ id: "abdomen", segs: [line(pt(0, wy), pt(-abw, wy))] });
  return { project, pieces, refs: { chestY: sd, waistY: wy, hipY: hy, raw, bw, sw, cw, abw, capHeight, cbCorrection: cbx, neckline: 2 * neckline, figure: figureType(m).id }, targets: { chest: m.chest + 2 * p.chest_half_ease, waist: m.waist + p.waist_ease, hip: m.hip + p.hip_ease, capEase: p.cap_ease, cuff: cuffAttach, bicep: m.bicep_girth + p.bicep_ease }, errors };
}

// olgoo/shirt-mueller/src/core/seam.ts
var import_clipper_lib = __toESM(require_clipper());
var SCALE = 1e4;
var ints = (p) => p.map((q) => ({ X: Math.round(q.x * SCALE), Y: Math.round(q.y * SCALE) }));
var ring = (path) => {
  const p = flattenPath(path, 75e-4);
  return p.length > 1 && dist(p[0], p[p.length - 1]) < 1e-8 ? p.slice(0, -1) : p;
};
function booleanPaths(subject, clip, type) {
  const c = new import_clipper_lib.default.Clipper();
  c.AddPaths(subject, import_clipper_lib.default.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip, import_clipper_lib.default.PolyType.ptClip, true);
  const out = [];
  c.Execute(type, out, import_clipper_lib.default.PolyFillType.pftNonZero, import_clipper_lib.default.PolyFillType.pftNonZero);
  return out;
}
function cutLine(piece, project) {
  if (!project.seamEnabled) return { piece: piece.id, paths: [], fragments: 0, errors: [] };
  try {
    const net = ints(ring(piece.outline));
    if (!import_clipper_lib.default.Clipper.Orientation(net)) net.reverse();
    const co = new import_clipper_lib.default.ClipperOffset(2, 75e-4 * SCALE);
    co.AddPath(net, import_clipper_lib.default.JoinType.jtRound, import_clipper_lib.default.EndType.etClosedPolygon);
    let result = [];
    co.Execute(result, project.p.seam_main * SCALE);
    if (piece.hem && project.p.seam_hem > project.p.seam_main) {
      const hem = flattenPath(piece.hem.path, 75e-4);
      const { direction: d } = piece.hem;
      const band = [...hem, ...[...hem].reverse().map((q) => pt(q.x + d.x * project.p.seam_hem, q.y + d.y * project.p.seam_hem))];
      const clip = ints(band);
      if (!import_clipper_lib.default.Clipper.Orientation(clip)) clip.reverse();
      result = booleanPaths([...result, clip], [], import_clipper_lib.default.ClipType.ctUnion);
    }
    if (piece.foldX !== void 0) {
      const b = pathBox(piece.outline), x = piece.foldX;
      result = booleanPaths(result, [ints([pt(x, b.y0 - 20), pt(b.x1 + 20, b.y0 - 20), pt(b.x1 + 20, b.y1 + 20), pt(x, b.y1 + 20)])], import_clipper_lib.default.ClipType.ctIntersection);
    }
    const clean2 = result.map((path) => import_clipper_lib.default.Clipper.CleanPolygon(path, 5e-4 * SCALE)).filter((path) => Math.abs(import_clipper_lib.default.Clipper.Area(path)) > SCALE * SCALE * 0.01);
    return { piece: piece.id, paths: clean2.map((path) => polygonPath(path.map((q) => {
      const x = q.X / SCALE;
      return pt(piece.foldX !== void 0 && Math.abs(x - piece.foldX) <= 2e-4 ? piece.foldX : x, q.Y / SCALE);
    }))), fragments: clean2.length, errors: clean2.length === 1 ? [] : [`\u062E\u0637 \u0628\u0631\u0634 \xAB${piece.name}\xBB \u0628\u0647 ${clean2.length} \u0646\u0627\u062D\u06CC\u0647 \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A.`] };
  } catch {
    return { piece: piece.id, paths: [], fragments: 0, errors: [`\u0627\u0641\u0633\u062A \u062E\u0637 \u0628\u0631\u0634 \xAB${piece.name}\xBB \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.`] };
  }
}
function allCutLines(pieces, project) {
  return Object.fromEntries(pieces.map((piece) => [piece.id, cutLine(piece, project)]));
}

// olgoo/shirt-mueller/src/export/glyphs.ts
var GLYPHS = { "0": [568, "M517 -415L517 -299Q517 -188 488 -120Q459 -52 407 -21Q355 10 285 10Q215 10 162 -21Q109 -52 80 -120Q51 -188 51 -299L51 -415Q51 -526 80 -594Q109 -661 161 -691Q214 -721 284 -721Q354 -721 406 -691Q459 -661 488 -594Q517 -526 517 -415ZM399 -282L399 -433Q399 -540 370 -583Q340 -627 284 -627Q229 -627 199 -583Q169 -540 169 -433L169 -282Q169 -175 199 -129Q229 -84 285 -84Q341 -84 370 -129Q399 -175 399 -282Z"], "1": [568, "M375 -713L375 0L257 0L257 -574L83 -515L83 -612L361 -713Z"], "2": [568, "M530 -94L530 0L54 0L54 -81L285 -333Q342 -397 364 -437Q385 -477 385 -513Q385 -563 357 -595Q330 -627 278 -627Q219 -627 188 -590Q158 -553 158 -495L40 -495Q40 -557 68 -608Q97 -659 150 -690Q204 -721 280 -721Q387 -721 445 -668Q503 -615 503 -525Q503 -458 461 -394Q420 -330 356 -263L202 -94Z"], "3": [568, "M192 -317L192 -409L262 -409Q324 -409 354 -440Q384 -471 384 -519Q384 -569 357 -598Q330 -627 274 -627Q227 -627 195 -600Q164 -573 164 -526L45 -526Q45 -583 75 -626Q105 -670 156 -696Q208 -721 272 -721Q375 -721 438 -669Q502 -618 502 -519Q502 -476 474 -433Q446 -390 391 -365Q455 -343 484 -298Q513 -252 513 -199Q513 -132 481 -86Q450 -39 396 -15Q341 10 273 10Q212 10 159 -13Q105 -35 72 -80Q38 -125 38 -191L156 -191Q156 -144 189 -114Q222 -84 275 -84Q331 -84 363 -114Q395 -144 395 -199Q395 -261 359 -289Q323 -317 262 -317Z"], "4": [568, "M543 -253L543 -160L455 -160L455 0L337 0L337 -160L31 -160L27 -230L333 -711L455 -711L455 -253ZM149 -253L337 -253L337 -555L326 -536Z"], "5": [568, "M177 -331L83 -354L122 -711L505 -711L505 -611L220 -611L200 -437Q217 -447 247 -456Q276 -466 313 -466Q414 -466 471 -402Q528 -338 528 -228Q528 -162 502 -108Q477 -54 425 -22Q374 10 294 10Q235 10 183 -13Q132 -37 99 -82Q66 -126 62 -192L177 -192Q184 -140 214 -112Q245 -84 294 -84Q353 -84 381 -125Q410 -166 410 -231Q410 -292 378 -333Q346 -373 283 -373Q241 -373 218 -361Q196 -348 177 -331Z"], "6": [568, "M409 -715L424 -715L424 -619L416 -619Q340 -619 290 -592Q239 -564 211 -517Q183 -469 176 -410Q232 -471 325 -471Q394 -471 439 -438Q484 -404 506 -350Q528 -295 528 -233Q528 -165 500 -110Q473 -55 421 -22Q369 10 297 10Q221 10 167 -29Q113 -67 84 -130Q56 -193 56 -268L56 -317Q56 -398 77 -470Q97 -542 140 -597Q183 -652 250 -684Q316 -715 409 -715ZM174 -257Q174 -172 209 -128Q245 -84 295 -84Q349 -84 380 -125Q411 -167 411 -230Q411 -291 381 -334Q351 -377 294 -377Q252 -377 219 -354Q187 -330 174 -296Z"], "7": [568, "M526 -711L526 -646L242 0L118 0L401 -617L33 -617L33 -711Z"], "8": [568, "M519 -194Q519 -128 488 -83Q457 -37 404 -14Q351 10 285 10Q218 10 165 -14Q112 -37 81 -83Q50 -128 50 -194Q50 -253 82 -298Q113 -343 167 -367Q120 -390 93 -431Q66 -472 66 -524Q66 -587 94 -631Q123 -675 172 -698Q221 -721 284 -721Q348 -721 397 -698Q446 -675 474 -631Q502 -587 502 -524Q502 -472 475 -431Q448 -390 402 -367Q455 -343 487 -298Q519 -253 519 -194ZM385 -520Q385 -567 358 -597Q331 -627 284 -627Q238 -627 211 -598Q184 -569 184 -520Q184 -471 211 -441Q238 -412 285 -412Q331 -412 358 -441Q385 -471 385 -520ZM400 -200Q400 -253 368 -286Q336 -318 284 -318Q231 -318 199 -286Q168 -253 168 -200Q168 -145 200 -115Q231 -84 285 -84Q338 -84 369 -115Q400 -145 400 -200Z"], "9": [568, "M148 -93L158 -93Q241 -93 291 -120Q341 -146 365 -193Q388 -239 392 -299Q365 -270 329 -252Q292 -234 250 -234Q182 -234 136 -267Q91 -300 68 -355Q45 -409 45 -472Q45 -541 73 -597Q100 -653 152 -687Q204 -721 276 -721Q353 -721 405 -682Q457 -643 483 -578Q510 -512 510 -432L510 -391Q510 -312 492 -241Q474 -170 434 -115Q393 -59 326 -27Q258 4 159 4L148 4ZM162 -475Q162 -436 175 -402Q187 -367 212 -346Q238 -325 276 -325Q317 -325 348 -348Q378 -371 393 -404L393 -451Q393 -538 359 -582Q324 -627 275 -627Q239 -627 214 -606Q188 -585 175 -551Q162 -517 162 -475Z"], "\u0626": [714, "M192 -401Q175 -415 165 -431Q154 -447 154 -475Q154 -517 184 -545Q213 -572 251 -572Q270 -572 284 -568Q298 -564 313 -556L313 -503Q298 -511 284 -514Q271 -516 258 -516Q238 -516 221 -504Q204 -492 204 -468Q204 -454 218 -441Q231 -428 258 -432Q259 -432 260 -432Q261 -433 262 -433L330 -457L337 -405L147 -330L140 -381ZM342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u0626i": [312, "M104 -477Q87 -490 77 -506Q66 -522 66 -550Q66 -593 96 -620Q125 -648 164 -648Q182 -648 196 -644Q210 -640 225 -631L225 -579Q210 -587 197 -589Q183 -592 170 -592Q150 -592 133 -580Q116 -567 116 -544Q116 -530 130 -517Q143 -503 170 -507Q171 -507 172 -508Q173 -508 174 -509L242 -533L249 -481L59 -406L52 -457ZM90 0L-11 0L-11 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u0626m": [358, "M120 -422Q103 -436 93 -452Q82 -468 82 -496Q82 -538 112 -566Q141 -593 179 -593Q198 -593 212 -589Q226 -585 240 -577L241 -524Q226 -532 212 -535Q199 -537 186 -537Q166 -537 149 -525Q131 -513 131 -489Q132 -475 145 -462Q159 -449 186 -453Q187 -453 188 -453Q189 -454 190 -454L257 -478L265 -426L75 -351L67 -402ZM-11 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-11 0Z"], "\u0626f": [654, "M195 -359Q178 -372 168 -388Q157 -404 157 -432Q157 -475 187 -502Q216 -530 254 -530Q273 -530 287 -526Q301 -521 315 -513L316 -461Q301 -469 287 -471Q274 -474 261 -474Q241 -474 224 -461Q207 -449 207 -426Q207 -412 220 -398Q234 -385 261 -389Q262 -389 263 -390Q264 -390 265 -391L333 -415L340 -363L150 -288L143 -338ZM342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u0628": [885, "M457 67L535 146L457 224L379 146ZM536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0Z"], "\u0628i": [300, "M79 0L-10 0L-10 -112L79 -112Q122 -112 138 -138Q154 -164 154 -204Q154 -236 147 -274Q140 -312 133 -349L236 -375Q245 -333 250 -292Q255 -251 255 -214Q255 -152 239 -104Q222 -56 183 -28Q145 0 79 0ZM90 67L168 146L90 224L12 146Z"], "\u0628m": [347, "M-10 -112L47 -112Q105 -112 129 -135Q153 -159 153 -213Q153 -239 152 -262Q150 -286 148 -309L248 -321L256 -196Q261 -112 346 -112L356 -112L356 0L345 0Q293 0 260 -19Q226 -37 205 -70Q177 -35 135 -18Q93 0 47 0L-10 0ZM90 67L168 146L90 224L12 146Z"], "\u0628f": [935, "M458 67L536 146L458 224L380 146ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062A": [885, "M536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0ZM528 -504L603 -429L528 -354L454 -429ZM365 -504L440 -429L365 -354L290 -429Z"], "\u062Ai": [312, "M206 -599L281 -524L206 -449L131 -524ZM42 -599L118 -524L42 -449L-32 -524ZM90 0L-10 0L-10 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u062Am": [358, "M206 -555L281 -480L206 -405L131 -480ZM42 -555L118 -480L42 -405L-32 -480ZM-10 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-10 0Z"], "\u062Af": [935, "M533 -504L608 -429L533 -354L459 -429ZM370 -504L445 -429L370 -354L295 -429ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062B": [885, "M536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0ZM446 -591L518 -520L446 -449L375 -520ZM531 -467L602 -396L531 -325L459 -396ZM362 -467L434 -396L362 -325L291 -396Z"], "\u062Bi": [312, "M124 -708L195 -637L124 -565L53 -637ZM208 -584L280 -513L208 -441L137 -513ZM40 -584L111 -513L40 -441L-32 -513ZM90 0L-10 0L-10 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u062Bm": [358, "M124 -666L195 -595L124 -523L53 -595ZM208 -542L280 -471L208 -399L137 -471ZM40 -542L111 -471L40 -399L-32 -471ZM-10 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-10 0Z"], "\u062Bf": [935, "M450 -592L521 -521L450 -449L378 -521ZM534 -468L605 -396L534 -325L463 -396ZM366 -468L437 -396L366 -325L294 -396ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062C": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319ZM406 -52L484 26L406 104L328 26Z"], "\u062Ci": [675, "M325 67L403 146L325 224L247 146ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Cm": [682, "M325 67L403 146L325 224L247 146ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Cf": [693, "M346 -31L424 47L346 125L268 47ZM45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u062D": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319Z"], "\u062Di": [675, "M-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Dm": [682, "M636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Df": [693, "M45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u062E": [680, "M288 -668L366 -590L288 -512L209 -590ZM625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319Z"], "\u062Ei": [675, "M294 -647L373 -569L294 -491L216 -569ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Em": [682, "M294 -647L373 -569L294 -491L216 -569ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Ef": [693, "M288 -668L366 -590L288 -512L209 -590ZM45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u0633": [1192, "M729 0Q701 0 680 -8Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 730 -112Q777 -112 793 -136Q810 -160 810 -208Q810 -219 808 -243Q807 -267 804 -296L904 -309L913 -193Q915 -158 931 -135Q947 -112 984 -112Q1020 -112 1033 -139Q1046 -166 1046 -203Q1046 -242 1038 -282Q1029 -322 1024 -342L1126 -370Q1136 -334 1142 -295Q1147 -255 1147 -216Q1147 -160 1132 -110Q1117 -61 1082 -31Q1046 0 985 0Q939 0 910 -19Q880 -38 861 -69Q835 -36 802 -18Q770 0 729 0Z"], "\u0633i": [794, "M331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q621 -112 635 -139Q648 -166 648 -203Q648 -242 639 -282Q631 -322 625 -342L728 -370Q737 -334 743 -295Q749 -255 749 -216Q749 -160 734 -110Q719 -61 683 -31Q647 0 586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Z"], "\u0633m": [844, "M586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q619 -112 634 -136Q649 -160 649 -206Q649 -224 647 -249Q646 -274 644 -305L743 -317L752 -193Q757 -112 839 -112L854 -112L854 0L840 0Q740 0 708 -68Q687 -37 659 -18Q631 0 586 0Z"], "\u0633f": [1242, "M342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 729 -112Q776 -112 793 -135Q810 -158 810 -206Q810 -218 808 -242Q806 -267 804 -296L903 -309L912 -193Q915 -158 931 -135Q947 -112 984 -112Q1047 -112 1047 -206Q1047 -224 1046 -249Q1044 -274 1042 -305L1141 -317L1150 -193Q1155 -112 1237 -112L1252 -112L1252 0L1238 0Q1138 0 1105 -68Q1085 -37 1057 -18Q1029 0 984 0Q938 0 909 -19Q880 -38 861 -69Q834 -36 802 -18Q770 0 729 0Q701 0 680 -7Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0634": [1192, "M833 -666L905 -595L833 -523L762 -595ZM918 -542L989 -471L918 -399L847 -471ZM750 -542L821 -471L750 -399L678 -471ZM729 0Q701 0 680 -8Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 730 -112Q777 -112 793 -136Q810 -160 810 -208Q810 -219 808 -243Q807 -267 804 -296L904 -309L913 -193Q915 -158 931 -135Q947 -112 984 -112Q1020 -112 1033 -139Q1046 -166 1046 -203Q1046 -242 1038 -282Q1029 -322 1024 -342L1126 -370Q1136 -334 1142 -295Q1147 -255 1147 -216Q1147 -160 1132 -110Q1117 -61 1082 -31Q1046 0 985 0Q939 0 910 -19Q880 -38 861 -69Q835 -36 802 -18Q770 0 729 0Z"], "\u0634i": [794, "M435 -666L506 -595L435 -523L364 -595ZM520 -542L591 -471L520 -399L448 -471ZM351 -542L422 -471L351 -399L279 -471ZM331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q621 -112 635 -139Q648 -166 648 -203Q648 -242 639 -282Q631 -322 625 -342L728 -370Q737 -334 743 -295Q749 -255 749 -216Q749 -160 734 -110Q719 -61 683 -31Q647 0 586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Z"], "\u0634m": [844, "M435 -666L506 -595L435 -523L364 -595ZM520 -542L591 -471L520 -399L448 -471ZM351 -542L422 -471L351 -399L279 -471ZM586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q619 -112 634 -136Q649 -160 649 -206Q649 -224 647 -249Q646 -274 644 -305L743 -317L752 -193Q757 -112 839 -112L854 -112L854 0L840 0Q740 0 708 -68Q687 -37 659 -18Q631 0 586 0Z"], "\u0634f": [1242, "M833 -666L905 -595L833 -523L762 -595ZM918 -542L989 -471L918 -399L847 -471ZM750 -542L821 -471L750 -399L678 -471ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 729 -112Q776 -112 793 -135Q810 -158 810 -206Q810 -218 808 -242Q806 -267 804 -296L903 -309L912 -193Q915 -158 931 -135Q947 -112 984 -112Q1047 -112 1047 -206Q1047 -224 1046 -249Q1044 -274 1042 -305L1141 -317L1150 -193Q1155 -112 1237 -112L1252 -112L1252 0L1238 0Q1138 0 1105 -68Q1085 -37 1057 -18Q1029 0 984 0Q938 0 909 -19Q880 -38 861 -69Q834 -36 802 -18Q770 0 729 0Q701 0 680 -7Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0635": [1258, "M342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q634 -167 647 -148Q660 -128 675 -128Q753 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1214 -143 1169 -94Q1124 -44 1041 -22Q958 0 844 0L818 0Q759 0 717 -8Q675 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0635i": [842, "M258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -143 753 -94Q708 -44 625 -22Q542 0 428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0635m": [860, "M428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -196 790 -168Q783 -140 768 -119Q780 -116 800 -114Q820 -112 855 -112L870 -112L870 0L855 0Q795 0 755 -14Q715 -28 686 -50Q642 -27 575 -14Q509 0 428 0ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0635f": [1276, "M342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q635 -167 647 -148Q660 -129 675 -128Q752 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1213 -196 1206 -168Q1199 -140 1184 -119Q1197 -116 1217 -114Q1236 -112 1271 -112L1286 -112L1286 0L1272 0Q1211 0 1171 -14Q1131 -28 1102 -50Q1058 -27 991 -14Q925 0 844 0L818 0Q759 0 717 -8Q674 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0636": [1258, "M997 -655L1075 -577L997 -499L918 -577ZM342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q634 -167 647 -148Q660 -128 675 -128Q753 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1214 -143 1169 -94Q1124 -44 1041 -22Q958 0 844 0L818 0Q759 0 717 -8Q675 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0636i": [842, "M578 -655L656 -577L578 -499L500 -577ZM258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -143 753 -94Q708 -44 625 -22Q542 0 428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0636m": [860, "M578 -655L656 -577L578 -499L500 -577ZM428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -196 790 -168Q783 -140 768 -119Q780 -116 800 -114Q820 -112 855 -112L870 -112L870 0L855 0Q795 0 755 -14Q715 -28 686 -50Q642 -27 575 -14Q509 0 428 0ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0636f": [1276, "M997 -655L1075 -577L997 -499L918 -577ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q635 -167 647 -148Q660 -129 675 -128Q752 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1213 -196 1206 -168Q1199 -140 1184 -119Q1197 -116 1217 -114Q1236 -112 1271 -112L1286 -112L1286 0L1272 0Q1211 0 1171 -14Q1131 -28 1102 -50Q1058 -27 991 -14Q925 0 844 0L818 0Q759 0 717 -8Q674 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0637": [751, "M161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 506 -415Q565 -415 611 -390Q656 -365 681 -322Q707 -279 707 -223Q706 -143 661 -94Q617 -44 534 -22Q451 0 337 0L43 0L43 -112ZM510 -305Q453 -305 392 -252Q332 -200 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0637i": [657, "M67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 412 -415Q471 -415 516 -390Q562 -365 587 -322Q612 -279 612 -223Q612 -143 568 -94Q523 -44 440 -22Q357 0 243 0L-10 0L-10 -112ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0637m": [675, "M414 -415Q472 -415 517 -390Q562 -365 587 -321Q612 -278 612 -223Q612 -196 605 -168Q597 -140 583 -119Q595 -116 615 -114Q635 -112 670 -112L685 -112L685 0L670 0Q610 0 569 -14Q528 -28 500 -50Q455 -27 389 -14Q324 0 243 0L-10 0L-10 -112L67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 414 -415ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0637f": [769, "M508 -415Q566 -415 611 -390Q656 -365 681 -321Q707 -278 707 -223Q706 -196 699 -168Q691 -140 677 -119Q689 -116 709 -114Q729 -112 764 -112L779 -112L779 0L765 0Q704 0 663 -14Q622 -28 593 -50Q548 -27 483 -14Q418 0 337 0L43 0L43 -112L161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 508 -415ZM510 -305Q453 -305 392 -252Q332 -199 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0638": [751, "M500 -655L578 -577L500 -499L421 -577ZM161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 506 -415Q565 -415 611 -390Q656 -365 681 -322Q707 -279 707 -223Q706 -143 661 -94Q617 -44 534 -22Q451 0 337 0L43 0L43 -112ZM510 -305Q453 -305 392 -252Q332 -200 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0638i": [657, "M407 -655L485 -577L407 -499L329 -577ZM67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 412 -415Q471 -415 516 -390Q562 -365 587 -322Q612 -279 612 -223Q612 -143 568 -94Q523 -44 440 -22Q357 0 243 0L-10 0L-10 -112ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0638m": [675, "M407 -655L485 -577L407 -499L329 -577ZM414 -415Q472 -415 517 -390Q562 -365 587 -321Q612 -278 612 -223Q612 -196 605 -168Q597 -140 583 -119Q595 -116 615 -114Q635 -112 670 -112L685 -112L685 0L670 0Q610 0 569 -14Q528 -28 500 -50Q455 -27 389 -14Q324 0 243 0L-10 0L-10 -112L67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 414 -415ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0638f": [769, "M499 -655L577 -577L499 -499L421 -577ZM508 -415Q566 -415 611 -390Q656 -365 681 -321Q707 -278 707 -223Q706 -196 699 -168Q691 -140 677 -119Q689 -116 709 -114Q729 -112 764 -112L779 -112L779 0L765 0Q704 0 663 -14Q622 -28 593 -50Q548 -27 483 -14Q418 0 337 0L43 0L43 -112L161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 508 -415ZM510 -305Q453 -305 392 -252Q332 -199 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0639": [629, "M536 -226L529 -120Q511 -121 499 -121Q488 -121 477 -121Q315 -121 230 -72Q146 -24 146 71Q146 127 174 162Q203 196 250 212Q296 228 350 228Q406 228 459 216Q512 205 557 187L586 290Q534 312 474 325Q415 337 356 337Q295 337 239 323Q183 308 139 276Q96 245 70 195Q45 145 45 75Q45 -4 82 -69Q119 -134 202 -180Q150 -240 150 -316Q150 -370 178 -415Q207 -459 254 -487Q300 -515 354 -515Q397 -515 442 -498Q486 -480 532 -449L492 -358Q457 -378 425 -391Q393 -403 361 -403Q319 -403 287 -378Q254 -353 254 -310Q254 -276 272 -254Q290 -231 307 -216Q354 -222 391 -225Q428 -229 465 -229Q484 -229 499 -228Q513 -227 536 -226Z"], "\u0639i": [527, "M121 -112Q103 -138 91 -175Q79 -212 79 -247Q79 -302 106 -347Q134 -392 181 -419Q227 -446 282 -446Q328 -446 371 -429Q415 -412 460 -380L420 -289Q385 -310 353 -322Q321 -334 290 -334Q263 -334 238 -323Q213 -312 198 -292Q182 -271 182 -243Q182 -214 196 -190Q209 -166 225 -151Q241 -136 249 -133Q255 -133 262 -135L482 -188L482 -76Q360 -39 253 -19Q146 0 42 0L-10 0L-10 -112Z"], "\u0639m": [572, "M304 -403Q342 -403 383 -397Q425 -391 461 -379Q497 -368 520 -350Q542 -332 542 -309Q542 -293 528 -269Q514 -245 493 -218Q472 -190 448 -165Q425 -140 406 -123Q434 -115 459 -114Q485 -112 506 -112L582 -112L582 0L506 0Q453 0 402 -13Q351 -25 304 -51Q272 -34 230 -23Q189 -11 146 -6Q104 0 67 0L-10 0L-10 -112L68 -112Q82 -112 106 -112Q130 -113 156 -115Q183 -118 202 -123Q183 -140 160 -166Q137 -191 115 -218Q94 -246 80 -270Q66 -294 66 -309Q66 -332 88 -350Q111 -368 147 -379Q183 -391 224 -397Q266 -403 304 -403ZM304 -300Q281 -300 247 -297Q212 -294 179 -284Q206 -252 235 -224Q264 -195 284 -178Q304 -160 304 -160Q304 -160 324 -178Q344 -195 374 -224Q403 -252 429 -284Q396 -294 362 -297Q327 -300 304 -300Z"], "\u0639f": [606, "M223 -145Q203 -164 178 -192Q152 -219 129 -249Q106 -278 91 -304Q76 -329 76 -344Q76 -368 98 -385Q121 -403 156 -415Q192 -427 234 -433Q275 -438 314 -438Q352 -438 394 -433Q435 -427 471 -415Q507 -403 530 -385Q552 -368 552 -344Q552 -329 537 -303Q522 -278 499 -248Q475 -219 449 -191Q423 -163 400 -142Q439 -123 485 -117Q530 -112 585 -112L616 -112L616 0L586 0Q538 0 494 -6Q450 -11 406 -28Q361 -45 309 -80Q239 -40 192 3Q146 45 146 92Q146 156 198 192Q249 228 341 228Q387 228 435 220Q483 212 524 199L549 305Q501 320 449 329Q396 337 342 337Q256 337 189 312Q122 286 83 231Q45 177 45 92Q45 46 62 11Q79 -25 106 -53Q134 -81 165 -103Q196 -125 223 -145ZM314 -335Q291 -335 257 -332Q222 -329 189 -319Q216 -288 245 -259Q273 -230 294 -213Q314 -195 314 -195Q314 -195 334 -213Q354 -230 384 -259Q413 -288 439 -319Q407 -329 372 -332Q337 -335 314 -335Z"], "\u063A": [629, "M340 -741L418 -663L340 -584L262 -663ZM536 -226L529 -120Q511 -121 499 -121Q488 -121 477 -121Q315 -121 230 -72Q146 -24 146 71Q146 127 174 162Q203 196 250 212Q296 228 350 228Q406 228 459 216Q512 205 557 187L586 290Q534 312 474 325Q415 337 356 337Q295 337 239 323Q183 308 139 276Q96 245 70 195Q45 145 45 75Q45 -4 82 -69Q119 -134 202 -180Q150 -240 150 -316Q150 -370 178 -415Q207 -459 254 -487Q300 -515 354 -515Q397 -515 442 -498Q486 -480 532 -449L492 -358Q457 -378 425 -391Q393 -403 361 -403Q319 -403 287 -378Q254 -353 254 -310Q254 -276 272 -254Q290 -231 307 -216Q354 -222 391 -225Q428 -229 465 -229Q484 -229 499 -228Q513 -227 536 -226Z"], "\u063Ai": [527, "M273 -677L352 -599L273 -521L195 -599ZM121 -112Q103 -138 91 -175Q79 -212 79 -247Q79 -302 106 -347Q134 -392 181 -419Q227 -446 282 -446Q328 -446 371 -429Q415 -412 460 -380L420 -289Q385 -310 353 -322Q321 -334 290 -334Q263 -334 238 -323Q213 -312 198 -292Q182 -271 182 -243Q182 -214 196 -190Q209 -166 225 -151Q241 -136 249 -133Q255 -133 262 -135L482 -188L482 -76Q360 -39 253 -19Q146 0 42 0L-10 0L-10 -112Z"], "\u063Am": [572, "M302 -639L380 -561L302 -483L224 -561ZM304 -403Q342 -403 383 -397Q425 -391 461 -379Q497 -368 520 -350Q542 -332 542 -309Q542 -293 528 -269Q514 -245 493 -218Q472 -190 448 -165Q425 -140 406 -123Q434 -115 459 -114Q485 -112 506 -112L582 -112L582 0L506 0Q453 0 402 -13Q351 -25 304 -51Q272 -34 230 -23Q189 -11 146 -6Q104 0 67 0L-10 0L-10 -112L68 -112Q82 -112 106 -112Q130 -113 156 -115Q183 -118 202 -123Q183 -140 160 -166Q137 -191 115 -218Q94 -246 80 -270Q66 -294 66 -309Q66 -332 88 -350Q111 -368 147 -379Q183 -391 224 -397Q266 -403 304 -403ZM304 -300Q281 -300 247 -297Q212 -294 179 -284Q206 -252 235 -224Q264 -195 284 -178Q304 -160 304 -160Q304 -160 324 -178Q344 -195 374 -224Q403 -252 429 -284Q396 -294 362 -297Q327 -300 304 -300Z"], "\u063Af": [606, "M312 -669L390 -591L312 -513L233 -591ZM223 -145Q203 -164 178 -192Q152 -219 129 -249Q106 -278 91 -304Q76 -329 76 -344Q76 -368 98 -385Q121 -403 156 -415Q192 -427 234 -433Q275 -438 314 -438Q352 -438 394 -433Q435 -427 471 -415Q507 -403 530 -385Q552 -368 552 -344Q552 -329 537 -303Q522 -278 499 -248Q475 -219 449 -191Q423 -163 400 -142Q439 -123 485 -117Q530 -112 585 -112L616 -112L616 0L586 0Q538 0 494 -6Q450 -11 406 -28Q361 -45 309 -80Q239 -40 192 3Q146 45 146 92Q146 156 198 192Q249 228 341 228Q387 228 435 220Q483 212 524 199L549 305Q501 320 449 329Q396 337 342 337Q256 337 189 312Q122 286 83 231Q45 177 45 92Q45 46 62 11Q79 -25 106 -53Q134 -81 165 -103Q196 -125 223 -145ZM314 -335Q291 -335 257 -332Q222 -329 189 -319Q216 -288 245 -259Q273 -230 294 -213Q314 -195 314 -195Q314 -195 334 -213Q354 -230 384 -259Q413 -288 439 -319Q407 -329 372 -332Q337 -335 314 -335Z"], "\u0641": [877, "M630 -764L708 -686L630 -608L552 -686ZM734 -192Q713 -187 691 -184Q668 -181 644 -181Q560 -181 514 -217Q469 -253 469 -327Q469 -376 490 -424Q510 -473 549 -505Q587 -537 641 -537Q692 -537 728 -511Q765 -486 788 -443Q811 -399 822 -346Q833 -292 833 -236Q833 -162 819 -115Q806 -68 776 -43Q747 -19 699 -9Q652 0 585 0L423 0Q303 0 219 -21Q134 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q216 -131 278 -121Q340 -112 423 -112L592 -112Q643 -112 674 -117Q706 -122 720 -139Q734 -156 734 -192ZM647 -282Q668 -282 688 -285Q709 -289 730 -294Q726 -324 716 -355Q706 -386 688 -407Q669 -428 640 -428Q614 -428 598 -413Q582 -397 574 -374Q566 -352 566 -331Q566 -301 588 -292Q610 -282 647 -282Z"], "\u0641i": [462, "M213 -761L291 -683L213 -605L135 -683ZM176 -112Q225 -112 257 -117Q288 -122 304 -140Q319 -157 319 -194Q276 -183 229 -183Q145 -183 99 -218Q54 -253 54 -327Q54 -376 74 -424Q95 -473 133 -505Q172 -537 226 -537Q277 -537 313 -511Q349 -486 373 -443Q396 -400 407 -346Q418 -292 418 -236Q418 -137 393 -86Q367 -35 313 -18Q258 0 170 0L-10 0L-10 -112ZM232 -283Q253 -283 274 -286Q294 -289 315 -294Q311 -324 301 -355Q291 -386 272 -407Q254 -429 225 -429Q199 -429 183 -413Q167 -397 159 -375Q151 -352 151 -331Q151 -301 173 -292Q195 -283 232 -283Z"], "\u0641m": [498, "M260 -652L338 -574L260 -496L182 -574ZM446 -241Q446 -205 433 -175Q419 -144 395 -113Q415 -112 431 -112Q447 -112 460 -112L507 -112L507 0L453 0Q419 0 366 -10Q313 -19 263 -37Q212 -19 158 -9Q104 0 67 0L-10 0L-10 -112L61 -112Q77 -112 94 -112Q110 -112 134 -114Q110 -145 97 -176Q84 -207 84 -242Q84 -275 99 -309Q114 -342 139 -369Q165 -396 197 -412Q229 -429 263 -429Q299 -429 332 -413Q364 -396 390 -369Q416 -342 431 -309Q446 -275 446 -241ZM264 -321Q247 -321 229 -308Q211 -296 198 -277Q186 -259 186 -240Q186 -219 198 -198Q210 -177 229 -160Q247 -143 265 -134Q295 -148 320 -178Q345 -209 345 -241Q345 -259 332 -277Q318 -296 300 -308Q281 -321 264 -321Z"], "\u0641f": [935, "M700 -652L778 -574L700 -496L622 -574ZM423 -112L464 -112Q472 -112 491 -112Q510 -112 532 -112Q554 -113 571 -114Q547 -145 534 -176Q521 -207 521 -242Q521 -275 536 -309Q551 -342 577 -369Q602 -396 634 -412Q667 -429 701 -429Q736 -429 769 -413Q802 -396 828 -369Q854 -342 868 -309Q883 -275 883 -241Q883 -205 870 -175Q857 -144 832 -113Q852 -112 868 -112Q884 -112 897 -112L944 -112L944 0L889 0Q856 0 803 -10Q750 -19 700 -37Q666 -24 621 -16Q577 -8 535 -4Q494 0 470 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112ZM701 -321Q684 -321 666 -308Q648 -296 635 -277Q623 -259 623 -240Q623 -219 635 -198Q647 -177 666 -160Q684 -143 702 -134Q732 -148 757 -178Q782 -209 782 -241Q782 -259 769 -277Q755 -296 737 -308Q718 -321 701 -321Z"], "\u0642": [703, "M536 -615L611 -541L536 -465L462 -541ZM373 -615L448 -541L373 -465L298 -541ZM343 216Q238 216 172 177Q106 137 76 71Q45 4 45 -77Q45 -131 57 -189Q68 -247 89 -303L185 -266Q169 -218 158 -170Q147 -122 147 -78Q147 -28 166 14Q184 55 227 80Q270 105 343 105Q456 105 506 64Q556 23 559 -53Q538 -47 515 -44Q493 -41 467 -41Q381 -41 336 -78Q291 -115 291 -192Q291 -228 302 -265Q313 -302 335 -333Q356 -364 389 -383Q421 -402 463 -402Q516 -402 553 -376Q590 -349 614 -304Q637 -259 647 -203Q658 -147 658 -89Q658 216 343 216ZM467 -147Q489 -147 510 -151Q531 -154 552 -159Q548 -189 538 -220Q528 -251 510 -273Q491 -294 462 -294Q437 -294 420 -278Q403 -262 395 -240Q387 -217 387 -196Q387 -167 409 -157Q431 -147 467 -147Z"], "\u0642i": [462, "M295 -750L370 -675L295 -599L221 -675ZM132 -750L207 -675L132 -599L57 -675ZM176 -112Q225 -112 257 -117Q288 -122 304 -140Q319 -157 319 -194Q276 -183 229 -183Q145 -183 99 -218Q54 -253 54 -327Q54 -376 74 -424Q95 -473 133 -505Q172 -537 226 -537Q277 -537 313 -511Q349 -486 373 -443Q396 -400 407 -346Q418 -292 418 -236Q418 -137 393 -86Q367 -35 313 -18Q258 0 170 0L-10 0L-10 -112ZM232 -283Q253 -283 274 -286Q294 -289 315 -294Q311 -324 301 -355Q291 -386 272 -407Q254 -429 225 -429Q199 -429 183 -413Q167 -397 159 -375Q151 -352 151 -331Q151 -301 173 -292Q195 -283 232 -283Z"], "\u0642m": [498, "M343 -643L418 -568L343 -493L269 -568ZM180 -643L255 -568L180 -493L105 -568ZM446 -241Q446 -205 433 -175Q419 -144 395 -113Q415 -112 431 -112Q447 -112 460 -112L507 -112L507 0L453 0Q419 0 366 -10Q313 -19 263 -37Q212 -19 158 -9Q104 0 67 0L-10 0L-10 -112L61 -112Q77 -112 94 -112Q110 -112 134 -114Q110 -145 97 -176Q84 -207 84 -242Q84 -275 99 -309Q114 -342 139 -369Q165 -396 197 -412Q229 -429 263 -429Q299 -429 332 -413Q364 -396 390 -369Q416 -342 431 -309Q446 -275 446 -241ZM264 -321Q247 -321 229 -308Q211 -296 198 -277Q186 -259 186 -240Q186 -219 198 -198Q210 -177 229 -160Q247 -143 265 -134Q295 -148 320 -178Q345 -209 345 -241Q345 -259 332 -277Q318 -296 300 -308Q281 -321 264 -321Z"], "\u0642f": [693, "M343 251Q238 251 172 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 166 49Q184 91 227 116Q270 141 343 141Q551 141 558 0L485 0Q390 0 340 -39Q291 -78 291 -161Q291 -197 302 -235Q313 -273 335 -306Q357 -339 389 -359Q422 -379 464 -379Q520 -379 562 -346Q604 -312 628 -252Q652 -192 655 -112L703 -112L703 0L655 0Q651 125 569 188Q486 251 343 251ZM480 -112L557 -112Q551 -183 530 -226Q508 -269 463 -269Q436 -269 420 -251Q404 -233 397 -209Q391 -185 391 -165Q391 -134 414 -123Q436 -112 480 -112ZM537 -591L612 -516L537 -440L463 -516ZM374 -591L449 -516L374 -440L299 -516Z"], "\u06A9": [886, "M546 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L546 -112Q633 -112 674 -126Q714 -141 714 -184Q714 -208 691 -235Q667 -262 631 -289Q595 -316 556 -343Q517 -369 484 -394Q466 -408 457 -428Q448 -448 448 -469Q448 -492 460 -512Q472 -533 497 -543L859 -690L859 -581L571 -464Q616 -435 659 -404Q703 -373 739 -338Q774 -304 795 -266Q816 -227 816 -182Q816 -80 748 -40Q679 0 546 0Z"], "\u06A9i": [449, "M134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u06A9m": [511, "M134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u06A9f": [947, "M546 0L422 0Q304 0 219 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -291Q148 -264 148 -239Q148 -186 181 -158Q215 -131 276 -121Q338 -112 422 -112L545 -112Q633 -112 673 -126Q713 -141 713 -184Q713 -208 690 -235Q667 -262 631 -289Q595 -316 555 -343Q516 -369 484 -394Q466 -408 457 -428Q447 -448 447 -469Q447 -493 459 -513Q471 -533 497 -543L859 -690L859 -581L571 -464Q630 -425 677 -390Q725 -354 759 -315Q794 -275 816 -222Q840 -164 866 -138Q891 -112 944 -112L957 -112L957 0L943 0Q887 0 848 -20Q810 -39 781 -83Q759 -54 730 -35Q701 -17 657 -9Q613 0 546 0Z"], "\u0643": [894, "M423 -112L498 -112Q576 -112 621 -119Q666 -127 686 -143Q707 -159 713 -185Q718 -210 718 -246L718 -678L822 -678L822 -248Q822 -178 808 -130Q793 -83 758 -54Q723 -25 661 -13Q599 0 503 0L423 0Q305 0 220 -21Q136 -41 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 181 -158Q215 -131 277 -121Q338 -112 423 -112ZM347 -318Q380 -311 425 -311Q454 -311 476 -316Q499 -321 499 -333Q499 -341 485 -345Q471 -349 451 -354Q431 -358 411 -366Q391 -374 377 -388Q364 -403 364 -427Q364 -458 381 -480Q399 -503 426 -517Q454 -532 483 -539Q513 -545 538 -546L542 -481Q523 -481 495 -474Q467 -467 445 -456Q423 -445 423 -431Q423 -424 435 -420Q448 -417 466 -412Q485 -408 504 -401Q523 -394 537 -380Q556 -363 556 -335Q556 -302 537 -284Q518 -265 488 -258Q458 -250 423 -250Q404 -250 385 -252Q365 -253 347 -256Z"], "\u0643i": [449, "M134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u0643m": [511, "M134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u0643f": [915, "M423 -112L498 -112Q576 -112 621 -119Q666 -127 686 -143Q707 -159 713 -185Q718 -210 718 -246L718 -678L822 -678L822 -248Q822 -203 827 -173Q832 -143 849 -127Q867 -112 906 -112L925 -112L925 0L907 0Q847 0 814 -18Q781 -36 764 -74Q717 -28 655 -14Q592 0 501 0L423 0Q305 0 220 -21Q136 -41 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 181 -158Q215 -131 277 -121Q338 -112 423 -112ZM347 -318Q380 -311 425 -311Q454 -311 476 -316Q499 -321 499 -333Q499 -341 485 -345Q471 -349 451 -354Q431 -358 411 -366Q391 -374 377 -388Q364 -403 364 -427Q364 -458 381 -480Q399 -503 426 -517Q454 -532 483 -539Q513 -545 538 -546L542 -481Q523 -481 495 -474Q467 -467 445 -456Q423 -445 423 -431Q423 -424 435 -420Q448 -417 466 -412Q485 -408 504 -401Q523 -394 537 -380Q556 -363 556 -335Q556 -302 537 -284Q518 -265 488 -258Q458 -250 423 -250Q404 -250 385 -252Q365 -253 347 -256Z"], "\u06AF": [886, "M472 -588L472 -651L854 -806L854 -744ZM546 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L546 -112Q633 -112 674 -126Q714 -141 714 -184Q714 -208 691 -235Q667 -262 631 -289Q595 -316 556 -343Q517 -369 484 -394Q466 -408 457 -428Q448 -448 448 -469Q448 -492 460 -512Q472 -533 497 -543L859 -690L859 -581L571 -464Q616 -435 659 -404Q703 -373 739 -338Q774 -304 795 -266Q816 -227 816 -182Q816 -80 748 -40Q679 0 546 0Z"], "\u06AFi": [449, "M35 -588L35 -651L417 -806L417 -744ZM134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u06AFm": [511, "M35 -588L35 -651L417 -806L417 -744ZM134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u06AFf": [947, "M472 -588L472 -651L854 -806L854 -744ZM546 0L422 0Q304 0 219 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -291Q148 -264 148 -239Q148 -186 181 -158Q215 -131 276 -121Q338 -112 422 -112L545 -112Q633 -112 673 -126Q713 -141 713 -184Q713 -208 690 -235Q667 -262 631 -289Q595 -316 555 -343Q516 -369 484 -394Q466 -408 457 -428Q447 -448 447 -469Q447 -493 459 -513Q471 -533 497 -543L859 -690L859 -581L571 -464Q630 -425 677 -390Q725 -354 759 -315Q794 -275 816 -222Q840 -164 866 -138Q891 -112 944 -112L957 -112L957 0L943 0Q887 0 848 -20Q810 -39 781 -83Q759 -54 730 -35Q701 -17 657 -9Q613 0 546 0Z"], "\u0644": [652, "M582 -67Q582 87 516 165Q451 242 316 242Q177 242 111 168Q45 95 45 -30Q45 -84 57 -141Q68 -199 89 -252L184 -215Q169 -170 158 -121Q146 -72 146 -28Q146 48 187 90Q227 132 316 132Q402 132 440 84Q478 37 478 -59L478 -678L582 -678Z"], "\u0644i": [295, "M-10 -112L29 -112Q85 -112 103 -141Q120 -170 120 -219L120 -678L224 -678L224 -214Q224 -108 177 -54Q131 0 29 0L-10 0Z"], "\u0644m": [318, "M120 -223L120 -678L224 -678L224 -222Q224 -171 242 -142Q261 -112 312 -112L328 -112L328 0L313 0Q260 0 227 -18Q195 -35 173 -69Q148 -36 118 -18Q88 0 27 0L-10 0L-10 -112L25 -112Q81 -112 100 -142Q120 -171 120 -223Z"], "\u0644f": [675, "M316 242Q177 242 111 168Q45 95 45 -30Q45 -84 57 -141Q68 -199 89 -252L184 -215Q169 -170 158 -121Q146 -72 146 -28Q146 48 187 90Q227 132 316 132Q402 132 440 84Q478 37 478 -59L478 -678L582 -678L582 -221Q582 -169 599 -141Q617 -112 670 -112L685 -112L685 0L671 0Q636 0 617 -7Q599 -15 580 -31Q576 102 511 172Q446 242 316 242Z"], "\u0645": [605, "M173 -166Q191 -226 218 -272Q245 -318 282 -345Q320 -372 372 -372Q427 -372 469 -345Q512 -319 536 -272Q561 -225 561 -163Q561 -115 543 -76Q526 -38 491 -15Q456 8 403 8Q375 8 345 -1Q316 -11 288 -23Q260 -35 237 -44Q214 -53 199 -53Q167 -53 157 -9Q147 36 147 130Q147 186 149 230Q152 274 155 311L49 311Q46 263 45 219Q43 175 43 132Q43 54 51 -10Q58 -73 86 -114Q113 -155 173 -166ZM460 -164Q460 -205 436 -234Q412 -264 374 -264Q347 -264 328 -247Q309 -229 296 -203Q283 -177 274 -148Q318 -128 352 -115Q385 -103 404 -103Q433 -103 447 -120Q460 -137 460 -164Z"], "\u0645i": [539, "M332 11Q282 11 240 -10Q197 -32 154 -70Q124 -38 95 -19Q66 0 12 0L-10 0L-10 -112L9 -112Q38 -112 59 -131Q81 -149 98 -179Q116 -208 134 -242Q152 -275 175 -304Q198 -334 230 -353Q261 -372 306 -372Q363 -372 406 -344Q448 -317 471 -271Q494 -226 494 -171Q494 -88 453 -39Q411 11 332 11ZM309 -264Q286 -264 268 -249Q250 -234 235 -211Q221 -188 210 -166Q225 -150 239 -139Q253 -128 267 -120Q303 -98 332 -98Q364 -98 379 -117Q394 -135 394 -166Q394 -208 371 -236Q349 -264 309 -264Z"], "\u0645m": [573, "M12 0L-10 0L-10 -112L9 -112Q38 -112 59 -131Q80 -149 98 -179Q116 -208 134 -242Q152 -275 175 -304Q198 -334 230 -353Q261 -372 306 -372Q385 -372 431 -323Q477 -275 491 -205Q500 -156 522 -134Q543 -112 570 -112L583 -112L583 0L570 0Q539 0 509 -13Q479 -27 460 -52Q438 -21 407 -5Q377 11 332 11Q282 11 240 -10Q197 -32 154 -70Q124 -38 95 -19Q66 0 12 0ZM309 -264Q286 -264 268 -249Q250 -234 235 -211Q221 -188 210 -166Q226 -150 241 -138Q256 -127 270 -119Q305 -98 332 -98Q364 -98 379 -117Q394 -135 394 -166Q394 -208 371 -236Q349 -264 309 -264Z"], "\u0645f": [639, "M557 -208Q563 -170 584 -141Q605 -112 636 -112L649 -112L649 0L636 0Q605 0 576 -14Q546 -27 527 -53Q509 -23 479 -8Q449 8 403 8Q375 8 345 -1Q315 -11 288 -23Q260 -35 237 -44Q214 -53 199 -53Q167 -53 157 -9Q147 36 147 130Q147 186 149 230Q152 274 155 311L49 311Q46 263 45 219Q43 175 43 132Q43 54 51 -10Q58 -73 86 -114Q113 -155 173 -166Q191 -226 218 -272Q245 -318 282 -345Q320 -372 372 -372Q444 -372 495 -326Q546 -281 557 -208ZM460 -164Q460 -205 436 -234Q412 -264 374 -264Q347 -264 328 -247Q309 -229 296 -203Q283 -177 274 -148Q318 -128 352 -115Q385 -103 404 -103Q433 -103 447 -120Q460 -137 460 -164Z"], "\u0646": [688, "M335 -435L414 -356L335 -278L257 -356ZM342 105Q418 105 461 81Q504 56 522 14Q540 -27 540 -76Q540 -131 523 -188Q507 -244 490 -287L594 -327Q619 -260 631 -199Q643 -139 643 -81Q643 8 610 75Q577 142 510 179Q444 216 342 216Q236 216 171 177Q106 137 76 71Q45 4 45 -77Q45 -131 57 -189Q68 -247 89 -303L185 -266Q169 -218 158 -169Q147 -121 147 -78Q147 -27 165 14Q183 56 226 81Q268 105 342 105Z"], "\u0646i": [291, "M69 0L-10 0L-10 -112L69 -112Q112 -112 128 -138Q144 -164 144 -204Q144 -236 137 -274Q130 -312 123 -349L227 -375Q235 -333 240 -292Q246 -251 246 -214Q246 -152 229 -104Q212 -56 174 -28Q135 0 69 0ZM127 -603L206 -524L127 -446L49 -524Z"], "\u0646m": [337, "M139 -309L238 -321L247 -196Q251 -112 336 -112L347 -112L347 0L335 0Q284 0 250 -19Q216 -37 195 -70Q167 -35 125 -18Q83 0 37 0L-10 0L-10 -112L37 -112Q95 -112 119 -135Q143 -159 143 -213Q143 -239 142 -262Q141 -286 139 -309ZM155 -559L233 -481L155 -403L77 -481Z"], "\u0646f": [727, "M336 -397L414 -319L336 -241L258 -319ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L632 -175Q641 -146 661 -129Q681 -112 717 -112L736 -112L736 0L719 0Q691 0 674 -5Q657 -10 642 -23Q637 59 603 121Q569 183 504 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0647": [477, "M156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179Z"], "\u0647i": [700, "M249 -41Q206 -25 149 -13Q92 0 39 0L-10 0L-10 -112L32 -112Q57 -112 77 -113Q98 -114 121 -116Q95 -140 83 -173Q70 -205 70 -237Q70 -284 93 -322Q116 -360 156 -383Q196 -406 250 -406L295 -494Q415 -437 495 -389Q575 -342 615 -296Q656 -249 656 -192Q656 -100 600 -52Q543 -5 450 -5Q417 -5 379 -10Q341 -16 307 -25Q273 -33 249 -41ZM369 -114Q418 -107 454 -107Q500 -107 527 -126Q555 -145 555 -189Q555 -240 405 -323Q428 -287 428 -247Q428 -204 413 -172Q397 -140 369 -114ZM171 -238Q171 -209 195 -184Q219 -158 258 -144Q291 -156 315 -179Q339 -203 339 -233Q339 -270 315 -292Q292 -315 258 -315Q221 -315 196 -293Q171 -271 171 -238Z"], "\u0647m": [498, "M-10 0L-10 -112L83 -112L83 -122Q83 -171 92 -225Q102 -278 124 -324Q145 -370 180 -398Q215 -426 266 -426Q332 -426 369 -380Q406 -334 406 -263Q406 -218 389 -174Q371 -129 341 -93Q310 -56 271 -31Q232 -7 189 -1Q198 32 222 66Q245 101 278 124Q284 54 312 1Q340 -52 386 -82Q432 -112 492 -112L508 -112L508 0L491 0Q426 0 397 34Q369 68 369 145Q369 156 369 169Q370 181 371 194L299 262Q248 236 204 196Q161 155 132 104Q103 54 91 0ZM263 -318Q236 -318 218 -290Q200 -261 190 -216Q181 -170 181 -122L181 -111Q217 -113 247 -133Q277 -154 295 -187Q313 -220 313 -258Q313 -287 299 -303Q285 -318 263 -318Z"], "\u0647f": [526, "M519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u06CC": [714, "M342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u06CCi": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u06CCm": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u06CCf": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u064A": [714, "M436 307L511 382L436 458L361 382ZM272 307L348 382L272 458L198 382ZM342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u064Ai": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u064Am": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u064Af": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251ZM437 313L512 388L437 463L362 388ZM273 313L349 388L273 463L199 388Z"], "\u067E": [885, "M542 56L613 127L542 199L470 127ZM373 56L444 127L373 199L301 127ZM457 180L528 251L457 323L386 251ZM536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0Z"], "\u067Ei": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM167 56L238 127L167 199L96 127ZM-1 56L70 127L-1 199L-73 127ZM83 180L154 251L83 323L11 251Z"], "\u067Em": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM167 56L238 127L167 199L96 127ZM-1 56L70 127L-1 199L-73 127ZM83 180L154 251L83 323L11 251Z"], "\u067Ef": [935, "M542 56L613 127L542 199L470 127ZM373 56L444 127L373 199L301 127ZM457 180L528 251L457 323L386 251ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u0686": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319ZM493 -87L563 -18L493 52L423 -18ZM328 -87L398 -18L328 52L258 -18ZM411 34L480 104L411 174L340 104Z"], "\u0686i": [675, "M410 56L481 127L410 199L338 127ZM241 56L313 127L241 199L169 127ZM325 180L396 251L325 323L254 251ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u0686m": [682, "M410 56L481 127L410 199L338 127ZM241 56L313 127L241 199L169 127ZM325 180L396 251L325 323L254 251ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u0686f": [693, "M45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74ZM410 -45L471 17L410 78L349 17ZM264 -45L326 17L264 78L203 17ZM337 62L398 124L337 185L276 124Z"], "\u0622": [247, "M171 -745Q177 -742 184 -742Q194 -742 204 -749Q214 -756 229 -771L256 -795L306 -750L277 -722Q251 -698 232 -686Q212 -673 191 -673Q172 -673 146 -685L83 -714Q69 -720 60 -720Q40 -720 1 -681L-29 -651L-79 -696L-49 -728Q11 -790 51 -790Q64 -790 78 -785Q92 -781 108 -773ZM175 -614L175 0L71 0L71 -614Z"], "\u0622f": [269, "M103 -711Q94 -711 77 -699Q61 -688 45 -673Q30 -658 22 -650L-18 -687Q-5 -701 16 -720Q38 -740 61 -755Q83 -770 101 -770Q114 -770 133 -759Q153 -749 173 -738Q193 -727 208 -727Q217 -727 230 -736Q244 -745 257 -757Q271 -769 278 -776L318 -740Q306 -728 286 -710Q267 -693 247 -681Q227 -668 210 -668Q198 -668 177 -679Q156 -690 136 -701Q115 -711 103 -711ZM71 -614L175 -614L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -52Q71 -105 71 -214Z"], "\u0623": [247, "M73 -712Q57 -726 46 -742Q36 -758 36 -786Q36 -828 65 -856Q95 -883 133 -883Q151 -883 166 -879Q180 -875 194 -867L194 -814Q179 -822 166 -825Q152 -827 140 -827Q120 -827 102 -815Q85 -803 85 -779Q85 -765 99 -752Q112 -739 139 -743Q140 -743 141 -743Q143 -744 144 -744L211 -768L218 -716L28 -641L21 -692ZM175 -614L175 0L71 0L71 -614Z"], "\u0623f": [269, "M73 -712Q57 -726 46 -742Q36 -758 36 -786Q36 -828 65 -856Q95 -883 133 -883Q151 -883 166 -879Q180 -875 194 -867L194 -814Q179 -822 166 -825Q152 -827 140 -827Q120 -827 102 -815Q85 -803 85 -779Q85 -765 99 -752Q112 -739 139 -743Q140 -743 141 -743Q143 -744 144 -744L211 -768L218 -716L28 -641L21 -692ZM71 -614L175 -614L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -52Q71 -105 71 -214Z"], "\u0624": [455, "M172 -494Q155 -507 145 -523Q134 -540 134 -567Q134 -610 164 -637Q193 -665 231 -665Q250 -665 264 -661Q278 -657 292 -648L293 -596Q278 -604 264 -606Q251 -609 238 -609Q218 -609 201 -597Q184 -584 184 -561Q184 -547 198 -534Q211 -521 238 -524Q239 -524 240 -525Q241 -525 242 -526L310 -550L317 -498L127 -423L120 -474ZM411 -94Q411 60 326 147Q241 233 84 264L46 163Q153 143 220 99Q288 55 302 -10Q286 -5 267 -2Q248 1 232 1Q142 1 94 -38Q45 -77 45 -161Q45 -198 56 -237Q67 -275 90 -307Q112 -339 144 -359Q177 -378 219 -378Q268 -378 304 -354Q340 -331 364 -290Q387 -249 399 -198Q411 -148 411 -94ZM232 -110Q253 -110 273 -113Q293 -116 310 -121Q305 -183 283 -226Q262 -269 218 -269Q189 -269 174 -251Q158 -233 151 -208Q145 -184 145 -165Q145 -133 168 -122Q191 -110 232 -110Z"], "\u0624f": [449, "M172 -494Q155 -507 145 -523Q134 -540 134 -567Q134 -610 164 -637Q193 -665 231 -665Q250 -665 264 -661Q278 -657 292 -648L293 -596Q278 -604 264 -606Q251 -609 238 -609Q218 -609 201 -597Q184 -584 184 -561Q184 -547 198 -534Q211 -521 238 -524Q239 -524 240 -525Q241 -525 242 -526L310 -550L317 -498L127 -423L120 -474ZM218 -377Q274 -377 316 -344Q358 -311 382 -251Q406 -192 409 -112L458 -112L458 0L400 0Q386 64 350 117Q313 169 249 207Q184 245 84 264L46 163Q149 143 216 102Q283 62 301 0L237 0Q142 0 93 -39Q45 -78 45 -161Q45 -197 56 -235Q67 -273 89 -305Q111 -337 143 -357Q176 -377 218 -377ZM234 -112L310 -112Q305 -183 283 -225Q262 -267 217 -267Q189 -267 174 -250Q158 -232 151 -208Q145 -185 145 -165Q145 -134 167 -123Q190 -112 234 -112Z"], "\u0625": [247, "M70 222Q54 209 43 193Q33 177 33 149Q33 106 62 79Q92 51 130 51Q148 51 163 55Q177 60 191 68L191 120Q176 112 163 110Q149 107 137 107Q117 107 99 120Q82 132 82 155Q83 169 96 183Q109 196 136 192Q137 192 138 191Q140 191 141 190L208 167L215 218L25 293L18 243ZM176 -678L176 0L72 0L72 -678Z"], "\u0625f": [269, "M99 222Q83 209 72 193Q62 177 62 149Q62 106 91 79Q121 51 159 51Q177 51 191 55Q206 60 220 68L220 120Q205 112 192 110Q178 107 166 107Q146 107 128 120Q111 132 111 155Q111 169 125 183Q138 196 165 192Q166 192 167 191Q168 191 169 190L237 167L244 218L54 293L47 243ZM71 -678L175 -678L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -53Q71 -105 71 -215Z"], "\u0627": [247, "M175 -678L175 0L71 0L71 -678Z"], "\u0627f": [269, "M71 -678L175 -678L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -53Q71 -105 71 -215Z"], "\u0629": [477, "M156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179ZM307 -670L382 -596L307 -520L232 -596ZM144 -670L219 -596L144 -520L69 -596Z"], "\u0629f": [526, "M371 -707L446 -632L371 -556L297 -632ZM208 -707L283 -632L208 -556L133 -632ZM519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u062F": [489, "M165 -110Q245 -110 294 -130Q343 -150 343 -197Q343 -243 289 -295Q234 -348 136 -399L184 -498Q261 -459 320 -414Q378 -368 411 -315Q444 -262 444 -200Q444 -97 375 -49Q305 -1 172 -1Q137 -1 105 -4Q74 -7 45 -13L45 -125Q77 -118 108 -114Q139 -110 165 -110Z"], "\u062Ff": [537, "M325 -192Q325 -205 319 -225Q313 -245 307 -261L216 -464L310 -509L425 -240Q454 -173 473 -142Q493 -112 526 -112L547 -112L547 0L526 0Q470 0 440 -21Q410 -42 383 -80Q348 -40 296 -20Q244 0 167 0Q129 0 101 -4Q72 -7 45 -13L45 -125Q75 -118 104 -114Q133 -111 160 -111Q233 -111 279 -130Q325 -149 325 -192Z"], "\u0630": [489, "M182 -718L260 -640L182 -562L104 -640ZM165 -110Q245 -110 294 -130Q343 -150 343 -197Q343 -243 289 -295Q234 -348 136 -399L184 -498Q261 -459 320 -414Q378 -368 411 -315Q444 -262 444 -200Q444 -97 375 -49Q305 -1 172 -1Q137 -1 105 -4Q74 -7 45 -13L45 -125Q77 -118 108 -114Q139 -110 165 -110Z"], "\u0630f": [537, "M252 -724L330 -646L252 -568L174 -646ZM325 -192Q325 -205 319 -225Q313 -245 307 -261L216 -464L310 -509L425 -240Q454 -173 473 -142Q493 -112 526 -112L547 -112L547 0L526 0Q470 0 440 -21Q410 -42 383 -80Q348 -40 296 -20Q244 0 167 0Q129 0 101 -4Q72 -7 45 -13L45 -125Q75 -118 104 -114Q133 -111 160 -111Q233 -111 279 -130Q325 -149 325 -192Z"], "\u0631": [353, "M23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0631f": [392, "M388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u0632": [353, "M207 -531L285 -453L207 -375L129 -453ZM23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0632f": [392, "M207 -531L285 -453L207 -375L129 -453ZM388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u0648": [455, "M411 -94Q411 60 326 147Q241 233 84 264L46 163Q153 143 220 99Q288 55 302 -10Q286 -5 267 -2Q248 1 232 1Q142 1 94 -38Q45 -77 45 -161Q45 -198 56 -237Q67 -275 90 -307Q112 -339 144 -359Q177 -378 219 -378Q268 -378 304 -354Q340 -331 364 -290Q387 -249 399 -198Q411 -148 411 -94ZM232 -110Q253 -110 273 -113Q293 -116 310 -121Q305 -183 283 -226Q262 -269 218 -269Q189 -269 174 -251Q158 -233 151 -208Q145 -184 145 -165Q145 -133 168 -122Q191 -110 232 -110Z"], "\u0648f": [449, "M218 -377Q274 -377 316 -344Q358 -311 382 -251Q406 -192 409 -112L458 -112L458 0L400 0Q386 64 350 117Q313 169 249 207Q184 245 84 264L46 163Q149 143 216 102Q283 62 301 0L237 0Q142 0 93 -39Q45 -78 45 -161Q45 -197 56 -235Q67 -273 89 -305Q111 -337 143 -357Q176 -377 218 -377ZM234 -112L310 -112Q305 -183 283 -225Q262 -267 217 -267Q189 -267 174 -250Q158 -232 151 -208Q145 -185 145 -165Q145 -134 167 -123Q190 -112 234 -112Z"], "\u0698": [353, "M195 -622L267 -551L195 -479L124 -551ZM280 -498L351 -427L280 -355L208 -427ZM111 -498L183 -427L111 -355L40 -427ZM23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0698f": [392, "M195 -622L267 -551L195 -479L124 -551ZM280 -498L351 -427L280 -355L208 -427ZM111 -498L183 -427L111 -355L40 -427ZM388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u06C0": [477, "M283 -843Q291 -843 306 -841Q321 -839 334 -833L324 -784Q301 -791 283 -791Q251 -791 232 -771Q213 -751 213 -730Q213 -720 217 -716Q220 -713 230 -713L276 -713Q305 -713 320 -698Q335 -683 335 -660Q335 -595 286 -562Q237 -529 164 -529Q136 -529 113 -534Q90 -539 71 -548L95 -597Q109 -590 125 -586Q142 -582 165 -582Q192 -582 220 -589Q248 -597 267 -612Q286 -627 286 -649Q286 -655 279 -657Q273 -660 264 -660L228 -660Q162 -660 162 -726Q162 -762 179 -788Q196 -814 224 -828Q252 -843 283 -843ZM156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179Z"], "\u06C0f": [526, "M359 -854Q367 -854 382 -852Q396 -850 410 -845L399 -795Q376 -802 359 -802Q327 -802 308 -782Q289 -763 289 -741Q289 -731 292 -728Q295 -724 306 -724L352 -724Q381 -724 396 -709Q411 -694 411 -671Q411 -606 362 -573Q313 -541 240 -541Q212 -541 189 -545Q166 -550 147 -559L170 -608Q185 -601 201 -597Q218 -593 241 -593Q268 -593 296 -601Q324 -608 343 -624Q361 -639 361 -661Q361 -667 355 -669Q349 -671 340 -671L304 -671Q237 -671 237 -737Q237 -773 255 -799Q272 -825 300 -840Q328 -854 359 -854ZM519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u0649": [714, "M342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u0649f": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u0621": [419, "M164 -222Q164 -203 180 -181Q196 -158 225 -142Q258 -153 282 -159Q306 -166 327 -171Q349 -176 375 -180L375 -78Q309 -64 229 -35Q150 -6 57 43L41 -58Q63 -69 82 -78Q100 -87 127 -99Q98 -127 85 -157Q72 -187 72 -219Q72 -264 94 -301Q115 -338 151 -360Q187 -382 232 -382Q273 -382 303 -372Q333 -361 363 -338L331 -257Q306 -270 284 -276Q262 -283 239 -283Q209 -283 187 -265Q164 -246 164 -222Z"], "\u0640": [276, "M-10 -112L286 -112L286 0L-10 0Z"], "\u0644\u0627": [581, "M142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0627f": [608, "M298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0622": [581, "M103 -740Q94 -740 77 -728Q61 -716 45 -702Q30 -687 22 -679L-18 -715Q-5 -729 16 -749Q38 -769 61 -784Q83 -799 101 -799Q114 -799 133 -788Q153 -777 173 -766Q193 -755 208 -755Q217 -755 230 -765Q244 -774 257 -786Q271 -797 278 -805L318 -769Q306 -756 286 -739Q267 -722 247 -709Q227 -697 210 -697Q198 -697 177 -708Q156 -719 136 -729Q115 -740 103 -740ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0622f": [608, "M103 -740Q94 -740 77 -728Q61 -716 45 -702Q30 -687 22 -679L-18 -715Q-5 -729 16 -749Q38 -769 61 -784Q83 -799 101 -799Q114 -799 133 -788Q153 -777 173 -766Q193 -755 208 -755Q217 -755 230 -765Q244 -774 257 -786Q271 -797 278 -805L318 -769Q306 -756 286 -739Q267 -722 247 -709Q227 -697 210 -697Q198 -697 177 -708Q156 -719 136 -729Q115 -740 103 -740ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0623": [581, "M41 -731Q24 -745 14 -761Q3 -777 3 -805Q3 -847 33 -875Q63 -902 101 -902Q119 -902 133 -898Q147 -894 162 -886L162 -833Q147 -841 134 -844Q120 -846 107 -846Q87 -846 70 -834Q53 -822 53 -798Q53 -784 67 -771Q80 -758 107 -762Q108 -762 109 -762Q110 -763 111 -763L179 -787L186 -735L-4 -660L-11 -711ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0623f": [608, "M41 -731Q24 -745 14 -761Q3 -777 3 -805Q3 -847 33 -875Q63 -902 101 -902Q119 -902 133 -898Q147 -894 162 -886L162 -833Q147 -841 134 -844Q120 -846 107 -846Q87 -846 70 -834Q53 -822 53 -798Q53 -784 67 -771Q80 -758 107 -762Q108 -762 109 -762Q110 -763 111 -763L179 -787L186 -735L-4 -660L-11 -711ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0625": [581, "M131 223Q114 209 104 193Q93 177 93 149Q93 107 123 79Q152 52 190 52Q209 52 223 56Q237 60 251 68L252 121Q237 113 223 110Q210 108 197 108Q177 108 160 120Q143 132 143 156Q143 170 156 183Q170 196 197 192Q198 192 199 192Q200 191 201 191L269 167L276 219L86 294L79 243ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0625f": [608, "M131 223Q114 209 104 193Q93 177 93 149Q93 107 123 79Q152 52 190 52Q209 52 223 56Q237 60 251 68L252 121Q237 113 223 110Q210 108 197 108Q177 108 160 120Q143 132 143 156Q143 170 156 183Q170 196 197 192Q198 192 199 192Q200 191 201 191L269 167L276 219L86 294L79 243ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u06F0": [433, "M62 -233Q62 -276 82 -312Q103 -347 138 -367Q173 -388 216 -388Q259 -388 294 -367Q330 -347 350 -312Q371 -276 371 -233Q371 -190 350 -155Q330 -120 294 -99Q259 -79 216 -79Q173 -79 138 -99Q103 -120 82 -155Q62 -190 62 -233ZM150 -233Q150 -206 169 -187Q188 -169 216 -169Q244 -169 263 -187Q282 -206 282 -233Q282 -261 263 -280Q244 -298 216 -298Q188 -298 169 -280Q150 -261 150 -233Z"], "\u06F1": [299, "M230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L137 -661Q190 -543 210 -407Q230 -271 230 -104Z"], "\u06F2": [534, "M485 -652Q487 -633 488 -612Q489 -592 489 -572Q489 -506 472 -455Q456 -404 416 -375Q376 -346 307 -346Q290 -346 266 -348Q242 -350 217 -356Q226 -288 228 -225Q230 -163 230 -104L230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L136 -661Q149 -628 159 -603Q169 -579 181 -546Q201 -495 226 -475Q251 -456 304 -456Q354 -456 372 -486Q391 -516 391 -556Q391 -580 388 -601Q386 -623 382 -643Z"], "\u06F3": [669, "M477 -346Q444 -346 413 -358Q383 -371 366 -397Q349 -372 320 -359Q291 -346 267 -346Q255 -346 243 -346Q231 -347 218 -351Q223 -301 226 -261Q228 -220 229 -183Q230 -146 230 -104L230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L136 -661Q152 -621 163 -591Q174 -561 190 -522Q201 -496 216 -476Q230 -457 262 -456Q294 -456 307 -478Q320 -500 320 -556L321 -623L412 -627L415 -565Q417 -500 431 -478Q444 -456 474 -456Q495 -456 507 -471Q518 -486 522 -509Q527 -533 527 -558Q527 -581 524 -603Q521 -626 518 -643L621 -652Q625 -613 625 -572Q625 -513 612 -461Q598 -409 566 -377Q533 -346 477 -346Z"], "\u06F4": [582, "M406 -551Q359 -551 333 -516Q307 -481 307 -438Q307 -417 340 -406Q373 -395 417 -395Q449 -395 481 -401Q514 -408 539 -420L553 -315Q516 -300 480 -294Q444 -289 414 -289Q359 -289 305 -305Q252 -321 217 -351Q226 -280 228 -216Q230 -152 230 -102L230 0L124 0L124 -104Q124 -271 106 -398Q87 -525 38 -625L137 -661L179 -545Q196 -499 204 -484Q211 -469 221 -461Q222 -512 244 -556Q266 -601 306 -628Q346 -656 401 -656Q450 -656 480 -641Q510 -627 532 -610L498 -520Q477 -533 456 -542Q435 -551 406 -551Z"], "\u06F5": [601, "M301 -67Q287 -33 258 -17Q230 0 194 0Q122 0 84 -46Q46 -91 46 -175Q46 -234 70 -297Q94 -359 134 -423Q173 -487 220 -550L191 -579L255 -665Q366 -566 431 -479Q497 -392 526 -316Q555 -240 555 -175Q555 -92 518 -46Q481 0 409 0Q376 0 345 -17Q315 -33 301 -67ZM148 -175Q148 -145 162 -127Q176 -109 197 -109Q224 -109 239 -134Q253 -159 264 -216L335 -216Q345 -158 361 -134Q377 -109 405 -109Q428 -109 440 -126Q452 -144 452 -175Q452 -248 409 -325Q366 -402 298 -475Q227 -383 188 -308Q148 -234 148 -175Z"], "\u06F6": [498, "M216 -277Q138 -293 94 -333Q50 -374 50 -438Q50 -495 75 -545Q101 -594 147 -625Q194 -655 258 -655Q298 -655 330 -643Q361 -630 389 -609L355 -516Q335 -527 313 -538Q291 -548 263 -548Q235 -548 210 -533Q185 -519 169 -496Q153 -473 153 -446Q153 -417 195 -396Q237 -375 302 -369Q303 -369 305 -370Q308 -371 309 -372Q344 -394 371 -411Q398 -429 436 -448L464 -346Q365 -290 288 -200Q211 -111 144 17L49 -22Q85 -99 129 -162Q173 -225 216 -277Z"], "\u06F7": [600, "M249 0Q229 -129 191 -245Q154 -362 111 -455Q67 -549 30 -609L126 -662Q154 -610 188 -538Q221 -465 251 -381Q281 -297 300 -211Q317 -293 348 -377Q378 -462 412 -536Q445 -610 474 -662L570 -609Q533 -549 489 -455Q446 -362 408 -245Q371 -129 351 0Z"], "\u06F8": [600, "M249 -638L351 -638Q371 -509 408 -393Q446 -276 489 -183Q533 -89 570 -29L474 23Q445 -28 412 -103Q378 -177 348 -261Q317 -346 300 -427Q281 -342 251 -258Q221 -173 188 -101Q154 -28 126 23L30 -29Q67 -89 111 -183Q154 -277 191 -393Q229 -510 249 -638Z"], "\u06F9": [491, "M233 -286Q175 -286 132 -299Q89 -313 66 -348Q42 -383 42 -446Q42 -481 53 -518Q65 -555 87 -587Q109 -619 142 -638Q174 -658 217 -658Q290 -658 331 -618Q372 -579 390 -508Q408 -437 410 -342Q411 -313 412 -270Q413 -227 414 -179Q415 -131 416 -84Q417 -38 419 0L313 0Q313 -49 311 -105Q310 -161 309 -211Q309 -262 308 -294Q291 -291 271 -288Q250 -286 233 -286ZM229 -393Q248 -393 270 -395Q292 -398 305 -402Q303 -441 294 -475Q285 -509 267 -530Q248 -551 216 -551Q188 -551 171 -533Q155 -514 148 -490Q141 -465 141 -446Q141 -417 160 -405Q179 -393 229 -393Z"], "A": [663, "M527 0L469 -167L194 -167L137 0L8 0L276 -711L387 -711L656 0ZM228 -264L436 -264L332 -565Z"], "B": [631, "M333 0L72 0L72 -711L313 -711Q431 -711 497 -665Q563 -618 563 -519Q563 -470 537 -430Q511 -391 459 -370Q521 -354 551 -308Q581 -263 581 -207Q581 -105 515 -53Q450 0 333 0ZM313 -613L195 -613L195 -411L315 -411Q375 -411 408 -437Q440 -463 440 -512Q440 -566 410 -590Q379 -613 313 -613ZM458 -208Q458 -260 430 -291Q402 -321 339 -321L195 -321L195 -97L333 -97Q396 -97 427 -128Q458 -158 458 -208Z"], "C": [653, "M492 -231L614 -231Q608 -162 575 -107Q542 -52 482 -21Q422 10 336 10Q248 10 184 -31Q120 -73 85 -148Q50 -224 50 -326L50 -385Q50 -487 85 -563Q121 -638 186 -679Q251 -721 340 -721Q425 -721 484 -689Q542 -658 575 -603Q608 -548 615 -477L493 -477Q485 -545 451 -584Q417 -623 340 -623Q257 -623 215 -561Q173 -499 173 -386L173 -326Q173 -218 212 -153Q250 -88 336 -88Q415 -88 449 -125Q484 -162 492 -231Z"], "D": [653, "M279 0L72 0L72 -711L283 -711Q378 -711 450 -669Q521 -627 562 -552Q603 -476 603 -374L603 -336Q603 -234 562 -159Q522 -83 449 -42Q376 0 279 0ZM283 -613L195 -613L195 -97L279 -97Q378 -97 429 -161Q479 -225 479 -336L479 -375Q479 -490 429 -552Q378 -613 283 -613Z"], "E": [565, "M538 -97L538 0L72 0L72 -711L535 -711L535 -613L195 -613L195 -414L488 -414L488 -318L195 -318L195 -97Z"], "F": [551, "M485 -400L485 -303L195 -303L195 0L72 0L72 -711L525 -711L525 -613L195 -613L195 -400Z"], "G": [681, "M618 -363L618 -92Q603 -72 571 -48Q540 -24 487 -7Q434 10 355 10Q266 10 198 -30Q129 -70 91 -147Q52 -223 52 -331L52 -380Q52 -488 88 -564Q123 -640 189 -680Q255 -721 345 -721Q433 -721 490 -692Q548 -663 579 -611Q610 -560 618 -494L498 -494Q489 -550 455 -587Q421 -624 347 -624Q262 -624 219 -560Q176 -497 176 -381L176 -331Q176 -214 225 -151Q273 -87 360 -87Q423 -87 453 -102Q483 -117 496 -131L496 -272L348 -272L348 -363Z"], "H": [709, "M195 -711L195 -414L514 -414L514 -711L636 -711L636 0L514 0L514 -317L195 -317L195 0L72 0L72 -711Z"], "I": [283, "M203 -711L203 0L81 0L81 -711Z"], "J": [556, "M365 -213L365 -711L487 -711L487 -213Q487 -143 457 -93Q426 -43 374 -17Q322 10 255 10Q188 10 135 -13Q83 -36 53 -83Q23 -131 23 -204L146 -204Q146 -141 176 -114Q206 -87 255 -87Q303 -87 334 -120Q365 -152 365 -213Z"], "K": [632, "M490 0L276 -308L195 -221L195 0L72 0L72 -711L195 -711L195 -374L266 -461L473 -711L622 -711L357 -396L636 0Z"], "L": [540, "M518 -97L518 0L72 0L72 -711L195 -711L195 -97Z"], "M": [875, "M72 -711L231 -711L437 -163L642 -711L802 -711L802 0L679 0L679 -236L691 -553L480 0L393 0L182 -553L194 -236L194 0L72 0Z"], "N": [709, "M636 -711L636 0L514 0L195 -509L195 0L72 0L72 -711L195 -711L515 -201L515 -711Z"], "O": [689, "M639 -375L639 -336Q639 -229 602 -151Q565 -74 499 -32Q433 10 345 10Q258 10 192 -32Q125 -74 87 -151Q49 -229 49 -336L49 -375Q49 -482 87 -560Q125 -637 191 -679Q257 -721 344 -721Q432 -721 499 -679Q565 -637 602 -560Q639 -482 639 -375ZM517 -336L517 -376Q517 -495 471 -558Q426 -621 344 -621Q264 -621 218 -558Q172 -495 172 -376L172 -336Q172 -217 219 -153Q265 -90 345 -90Q427 -90 472 -153Q517 -217 517 -336Z"], "P": [638, "M342 -265L195 -265L195 0L72 0L72 -711L342 -711Q425 -711 482 -682Q540 -653 571 -602Q601 -551 601 -485Q601 -382 533 -324Q466 -265 342 -265ZM342 -613L195 -613L195 -362L342 -362Q415 -362 446 -397Q478 -431 478 -484Q478 -518 464 -548Q450 -577 420 -595Q391 -613 342 -613Z"], "Q": [689, "M637 -375L637 -336Q637 -235 604 -161Q572 -86 514 -43L636 54L556 124L406 3Q376 10 343 10Q256 10 189 -32Q123 -74 85 -151Q47 -229 47 -336L47 -375Q47 -482 84 -560Q122 -637 188 -679Q255 -721 342 -721Q430 -721 497 -679Q563 -637 600 -560Q637 -482 637 -375ZM514 -336L514 -376Q514 -495 469 -558Q424 -621 342 -621Q262 -621 216 -558Q170 -495 170 -376L170 -336Q170 -217 216 -153Q263 -90 343 -90Q425 -90 469 -153Q514 -217 514 -336Z"], "R": [629, "M478 0L334 -274L195 -274L195 0L72 0L72 -711L324 -711Q445 -711 512 -656Q580 -602 580 -497Q580 -425 545 -376Q510 -328 449 -303L609 -6L609 0ZM324 -613L195 -613L195 -372L326 -372Q392 -372 425 -406Q458 -439 458 -491Q458 -547 425 -580Q393 -613 324 -613Z"], "S": [605, "M446 -183Q446 -212 434 -233Q421 -254 388 -272Q355 -290 293 -309Q226 -329 173 -357Q120 -385 89 -426Q59 -467 59 -525Q59 -583 91 -626Q123 -670 180 -696Q237 -721 312 -721Q392 -721 449 -691Q506 -662 537 -613Q568 -563 568 -504L446 -504Q446 -556 413 -590Q379 -625 311 -625Q245 -625 213 -596Q181 -567 181 -525Q181 -485 219 -458Q256 -432 334 -409Q453 -374 511 -322Q569 -270 569 -184Q569 -124 538 -81Q506 -37 449 -14Q393 10 316 10Q265 10 215 -4Q166 -18 125 -46Q84 -74 61 -116Q37 -158 37 -215L159 -215Q159 -169 180 -141Q201 -112 237 -99Q272 -86 316 -86Q380 -86 413 -113Q446 -140 446 -183Z"], "T": [609, "M588 -711L588 -613L365 -613L365 0L243 0L243 -613L22 -613L22 -711Z"], "U": [654, "M471 -711L593 -711L593 -236Q593 -155 558 -100Q523 -45 463 -18Q403 10 328 10Q251 10 191 -18Q131 -45 97 -100Q63 -155 63 -236L63 -711L185 -711L185 -236Q185 -159 223 -123Q262 -87 328 -87Q394 -87 433 -123Q471 -159 471 -236Z"], "V": [646, "M143 -711L322 -150L503 -711L638 -711L383 0L262 0L8 -711Z"], "W": [880, "M145 -711L256 -181L392 -711L495 -711L630 -180L740 -711L862 -711L698 0L579 0L444 -515L307 0L188 0L23 -711Z"], "X": [631, "M166 -711L316 -452L467 -711L608 -711L394 -359L614 0L471 0L316 -264L162 0L19 0L239 -359L24 -711Z"], "Y": [611, "M140 -711L305 -372L470 -711L606 -711L367 -262L367 0L243 0L243 -262L4 -711Z"], "Z": [603, "M569 -97L569 0L39 0L39 -78L410 -613L42 -613L42 -711L558 -711L558 -635L188 -97Z"], "a": [539, "M376 0Q367 -20 362 -52Q339 -27 304 -9Q269 10 221 10Q169 10 128 -11Q88 -31 65 -67Q42 -103 42 -147Q42 -231 105 -276Q167 -321 283 -321L358 -321L358 -358Q358 -400 335 -425Q313 -450 265 -450Q222 -450 197 -429Q171 -408 171 -376L54 -376Q54 -418 81 -455Q107 -492 156 -515Q205 -538 271 -538Q331 -538 377 -518Q423 -498 450 -458Q477 -417 477 -357L477 -122Q477 -50 497 -8L497 0ZM244 -83Q286 -83 316 -104Q346 -124 358 -148L358 -249L292 -249Q226 -249 193 -225Q160 -201 160 -159Q160 -126 182 -105Q204 -83 244 -83Z"], "b": [562, "M523 -269L523 -259Q523 -181 500 -120Q477 -60 431 -25Q386 10 318 10Q270 10 234 -8Q198 -26 173 -59L167 0L61 0L61 -750L179 -750L179 -476Q203 -506 238 -522Q272 -538 317 -538Q385 -538 431 -504Q477 -470 500 -409Q523 -349 523 -269ZM406 -259L406 -269Q406 -316 395 -356Q384 -396 359 -419Q333 -443 288 -443Q246 -443 219 -424Q193 -405 179 -374L179 -155Q193 -124 220 -104Q247 -85 289 -85Q333 -85 359 -108Q384 -131 395 -171Q406 -210 406 -259Z"], "c": [522, "M276 -84Q320 -84 350 -109Q380 -134 382 -175L493 -175Q491 -123 462 -81Q433 -40 385 -15Q336 10 278 10Q197 10 144 -26Q91 -62 64 -122Q38 -183 38 -255L38 -272Q38 -346 64 -406Q91 -466 144 -502Q197 -538 277 -538Q341 -538 389 -513Q437 -488 464 -443Q491 -398 493 -339L382 -339Q380 -383 352 -414Q324 -444 276 -444Q229 -444 202 -419Q176 -395 166 -355Q156 -316 156 -272L156 -255Q156 -212 166 -173Q176 -133 202 -109Q229 -84 276 -84Z"], "d": [563, "M39 -258L39 -269Q39 -349 64 -410Q89 -470 135 -504Q182 -538 247 -538Q291 -538 324 -522Q358 -507 383 -478L383 -750L501 -750L501 0L394 0L388 -57Q363 -25 327 -8Q292 10 246 10Q182 10 135 -25Q89 -60 64 -121Q39 -181 39 -258ZM157 -269L157 -258Q157 -210 169 -171Q181 -132 207 -109Q233 -85 275 -85Q315 -85 342 -104Q368 -122 383 -152L383 -377Q368 -407 342 -425Q316 -443 276 -443Q234 -443 208 -420Q181 -396 169 -356Q157 -317 157 -269Z"], "e": [536, "M293 10Q215 10 158 -24Q101 -58 70 -115Q40 -173 40 -246L40 -266Q40 -349 71 -410Q102 -471 156 -505Q211 -538 279 -538Q355 -538 405 -505Q455 -472 480 -414Q505 -355 505 -279L505 -229L158 -229Q163 -166 200 -125Q237 -83 300 -83Q343 -83 376 -101Q409 -118 434 -149L496 -89Q470 -51 420 -21Q371 10 293 10ZM279 -444Q229 -444 199 -409Q169 -375 161 -313L389 -313L389 -323Q388 -354 376 -382Q365 -410 342 -427Q318 -444 279 -444Z"], "f": [353, "M220 0L102 0L102 -442L21 -442L21 -528L102 -528L102 -579Q102 -667 151 -714Q201 -760 286 -760Q304 -760 321 -758Q338 -755 354 -751L351 -661Q332 -665 305 -665Q265 -665 242 -643Q220 -621 220 -579L220 -528L329 -528L329 -442L220 -442Z"], "g": [567, "M40 -258L40 -269Q40 -349 66 -410Q91 -470 139 -504Q186 -538 251 -538Q300 -538 335 -521Q370 -505 394 -475L399 -528L506 -528L506 -15Q506 57 476 106Q445 156 391 182Q337 208 266 208Q235 208 198 200Q162 191 127 172Q93 152 70 121L125 52Q153 85 188 101Q222 117 259 117Q319 117 354 83Q388 50 388 -12L388 -50Q363 -21 329 -6Q295 10 250 10Q186 10 139 -25Q91 -60 66 -121Q40 -181 40 -258ZM158 -269L158 -258Q158 -210 171 -171Q184 -132 210 -109Q237 -85 280 -85Q321 -85 347 -103Q373 -120 388 -149L388 -381Q373 -410 347 -427Q321 -443 281 -443Q238 -443 211 -420Q184 -396 171 -356Q158 -317 158 -269Z"], "h": [556, "M177 -750L177 -467Q204 -500 241 -519Q279 -538 325 -538Q403 -538 450 -493Q497 -447 497 -339L497 0L379 0L379 -340Q379 -397 354 -420Q330 -443 285 -443Q246 -443 219 -425Q192 -407 177 -377L177 0L60 0L60 -750Z"], "i": [255, "M61 -667Q61 -694 78 -712Q96 -729 128 -729Q159 -729 177 -712Q195 -694 195 -667Q195 -641 177 -623Q159 -605 128 -605Q96 -605 78 -623Q61 -641 61 -667ZM187 -528L187 0L68 0L68 -528Z"], "j": [251, "M56 -667Q56 -694 74 -712Q92 -729 124 -729Q155 -729 173 -712Q191 -694 191 -667Q191 -641 173 -623Q155 -605 124 -605Q92 -605 74 -623Q56 -641 56 -667ZM66 -528L185 -528L185 46Q185 127 143 170Q102 213 23 213Q-11 213 -42 205L-41 113Q-21 118 2 118Q34 118 50 101Q66 84 66 46Z"], "k": [521, "M391 0L233 -228L179 -173L179 0L61 0L61 -750L179 -750L179 -316L216 -362L365 -528L507 -528L309 -309L527 0Z"], "l": [255, "M187 -750L187 0L68 0L68 -750Z"], "m": [871, "M282 -443Q243 -443 217 -426Q192 -409 178 -380L178 0L61 0L61 -528L171 -528L175 -469Q202 -501 240 -520Q279 -538 330 -538Q379 -538 417 -518Q455 -499 475 -455Q500 -493 542 -515Q583 -538 638 -538Q718 -538 764 -493Q811 -447 811 -342L811 0L692 0L692 -342Q692 -402 667 -423Q642 -443 598 -443Q557 -443 531 -421Q504 -399 494 -365Q494 -359 494 -352L494 0L376 0L376 -342Q376 -399 351 -421Q325 -443 282 -443Z"], "n": [557, "M285 -443Q248 -443 220 -425Q193 -406 177 -375L177 0L60 0L60 -528L170 -528L174 -465Q202 -500 241 -519Q281 -538 329 -538Q406 -538 451 -494Q497 -449 497 -341L497 0L379 0L379 -342Q379 -398 355 -421Q331 -443 285 -443Z"], "o": [567, "M38 -258L38 -270Q38 -346 67 -407Q96 -468 151 -503Q206 -538 283 -538Q361 -538 416 -503Q471 -468 500 -407Q529 -346 529 -270L529 -258Q529 -182 500 -121Q471 -61 416 -25Q361 10 284 10Q207 10 152 -25Q97 -61 67 -121Q38 -182 38 -258ZM156 -270L156 -258Q156 -210 169 -171Q183 -131 211 -108Q239 -84 284 -84Q328 -84 356 -108Q384 -131 398 -171Q412 -210 412 -258L412 -270Q412 -316 398 -356Q385 -396 356 -420Q328 -444 283 -444Q239 -444 211 -420Q183 -396 169 -356Q156 -316 156 -270Z"], "p": [562, "M523 -269L523 -259Q523 -182 499 -121Q476 -61 430 -25Q384 10 318 10Q273 10 238 -6Q204 -21 179 -49L179 203L61 203L61 -528L169 -528L174 -473Q200 -504 235 -521Q271 -538 317 -538Q384 -538 430 -504Q476 -471 499 -410Q523 -350 523 -269ZM405 -259L405 -269Q405 -317 393 -357Q381 -396 354 -420Q328 -443 285 -443Q245 -443 219 -426Q193 -409 179 -380L179 -147Q193 -119 219 -102Q245 -84 286 -84Q329 -84 355 -108Q381 -132 393 -172Q405 -211 405 -259Z"], "q": [566, "M39 -259L39 -269Q39 -350 63 -410Q88 -471 135 -504Q181 -538 248 -538Q294 -538 329 -521Q364 -504 389 -474L396 -528L501 -528L501 203L382 203L382 -47Q357 -20 324 -5Q290 10 247 10Q181 10 135 -25Q88 -60 63 -121Q39 -182 39 -259ZM157 -269L157 -259Q157 -211 169 -171Q181 -131 208 -108Q234 -84 276 -84Q315 -84 341 -101Q367 -118 382 -146L382 -384Q367 -412 341 -428Q315 -444 277 -444Q234 -444 208 -421Q181 -397 169 -357Q157 -317 157 -269Z"], "r": [354, "M340 -532L339 -422Q316 -426 292 -426Q248 -426 220 -409Q192 -391 179 -360L179 0L61 0L61 -528L173 -528L177 -466Q196 -500 227 -519Q257 -538 298 -538Q309 -538 322 -536Q334 -534 340 -532Z"], "s": [515, "M357 -143Q357 -161 348 -175Q339 -189 315 -201Q290 -213 242 -223Q158 -241 105 -277Q53 -313 53 -379Q53 -422 78 -458Q103 -494 148 -516Q194 -538 257 -538Q323 -538 371 -516Q418 -494 444 -456Q469 -418 469 -371L352 -371Q352 -402 328 -427Q304 -451 257 -451Q212 -451 190 -431Q168 -411 168 -384Q168 -357 190 -341Q213 -325 277 -311Q368 -292 420 -256Q472 -221 472 -149Q472 -103 446 -67Q419 -31 371 -10Q323 10 258 10Q186 10 136 -16Q87 -42 61 -82Q36 -123 36 -166L149 -166Q151 -133 168 -114Q184 -94 209 -86Q233 -77 260 -77Q307 -77 332 -96Q357 -115 357 -143Z"], "t": [333, "M303 -528L303 -442L208 -442L208 -146Q208 -109 224 -98Q240 -87 265 -87Q277 -87 289 -88Q300 -90 307 -91L307 -1Q292 3 273 6Q254 10 229 10Q168 10 129 -24Q91 -57 91 -139L91 -442L5 -442L5 -528L91 -528L91 -658L208 -658L208 -528Z"], "u": [556, "M385 0L382 -54Q358 -24 321 -7Q284 10 233 10Q155 10 106 -36Q58 -82 58 -187L58 -528L176 -528L176 -186Q176 -128 201 -107Q227 -85 262 -85Q308 -85 336 -103Q364 -120 378 -149L378 -528L497 -528L497 0Z"], "v": [496, "M133 -528L249 -147L362 -528L484 -528L300 0L195 0L11 -528Z"], "w": [742, "M132 -528L217 -161L326 -528L414 -528L524 -158L608 -528L723 -528L580 0L482 0L370 -368L258 0L160 0L17 -528Z"], "x": [503, "M150 -528L251 -353L354 -528L483 -528L323 -269L489 0L360 0L252 -183L145 0L15 0L181 -269L21 -528Z"], "y": [490, "M133 -528L248 -167L357 -528L483 -528L271 81Q262 107 244 138Q226 169 193 191Q161 213 108 213Q92 213 78 211Q63 208 51 205L50 115Q56 116 63 116Q70 117 74 117Q118 117 140 100Q163 84 176 45L193 -1L6 -528Z"], "z": [503, "M469 -94L469 0L40 0L40 -76L310 -435L45 -435L45 -528L458 -528L458 -455L187 -94Z"], " ": [260, ""], ".": [286, "M67 -74Q67 -105 90 -127Q112 -148 143 -148Q175 -148 197 -127Q219 -105 219 -74Q219 -43 197 -21Q174 0 143 0Q111 0 89 -21Q67 -42 67 -74Z"], ",": [224, "M171 -113L170 -29Q170 21 146 73Q121 125 80 160L17 124Q37 90 52 56Q66 21 66 -25L66 -113Z"], ":": [286, "M67 -362Q67 -394 90 -415Q112 -437 143 -437Q175 -437 197 -415Q219 -394 219 -362Q219 -331 197 -309Q174 -288 143 -288Q111 -288 89 -309Q67 -330 67 -362ZM67 -75Q67 -106 90 -127Q112 -149 143 -149Q175 -149 197 -127Q219 -106 219 -75Q219 -43 197 -22Q174 0 143 0Q111 0 89 -22Q67 -43 67 -75Z"], ";": [240, "M55 -490Q55 -521 77 -543Q100 -564 131 -564Q163 -564 185 -543Q207 -521 207 -490Q207 -459 184 -438Q162 -416 131 -416Q99 -416 77 -437Q55 -458 55 -490ZM179 -113L179 -29Q179 21 154 73Q129 125 88 160L25 124Q45 90 60 56Q75 21 75 -25L75 -113Z"], "\u061B": [286, "M229 -499Q197 -470 178 -440Q158 -410 156 -369Q188 -366 203 -348Q217 -331 217 -299Q217 -265 198 -246Q180 -226 146 -226Q103 -226 83 -250Q63 -273 63 -313Q63 -385 96 -440Q128 -496 181 -537ZM67 -74Q67 -105 90 -127Q112 -148 143 -148Q175 -148 197 -127Q219 -105 219 -74Q219 -43 197 -21Q174 0 143 0Q111 0 89 -21Q67 -42 67 -74Z"], "\u060C": [286, "M229 -272Q197 -244 178 -214Q158 -184 156 -143Q188 -140 203 -122Q217 -104 217 -73Q217 -39 198 -20Q180 0 146 0Q103 0 83 -24Q63 -47 63 -87Q63 -159 96 -214Q128 -270 181 -311Z"], "\u061F": [431, "M42 -498Q42 -551 69 -591Q96 -631 140 -654Q185 -676 236 -676Q275 -676 316 -661Q357 -646 393 -613L345 -524Q320 -546 292 -556Q265 -565 240 -565Q202 -565 174 -546Q147 -527 147 -496Q147 -474 161 -457Q176 -439 197 -421Q218 -403 239 -379Q260 -355 275 -322Q289 -289 289 -240L289 -225L186 -225L186 -240Q186 -283 171 -309Q156 -335 135 -353Q114 -370 92 -388Q71 -405 56 -431Q42 -456 42 -498ZM161 -75Q161 -106 183 -127Q206 -149 237 -149Q269 -149 291 -127Q313 -106 313 -75Q313 -43 291 -22Q269 0 237 0Q205 0 183 -22Q161 -43 161 -75Z"], "?": [486, "M281 -209L172 -209Q172 -255 180 -286Q187 -317 204 -342Q221 -368 250 -396Q284 -428 307 -457Q331 -485 331 -528Q331 -574 308 -599Q285 -624 241 -624Q205 -624 176 -603Q147 -581 146 -533L29 -533Q30 -595 58 -637Q86 -678 134 -699Q182 -721 241 -721Q339 -721 394 -671Q449 -621 449 -532Q449 -489 432 -454Q415 -419 387 -389Q360 -359 328 -330Q301 -305 291 -276Q281 -247 281 -209ZM162 -57Q162 -84 180 -102Q198 -120 229 -120Q261 -120 279 -102Q297 -84 297 -57Q297 -31 279 -12Q261 6 229 6Q198 6 180 -12Q162 -31 162 -57Z"], "!": [282, "M83 -680L201 -680L190 -225L95 -225ZM65 -75Q65 -106 88 -127Q110 -149 141 -149Q173 -149 195 -127Q217 -106 217 -75Q217 -43 195 -22Q173 0 141 0Q109 0 87 -22Q65 -43 65 -75Z"], "(": [347, "M168 -289Q168 -200 186 -114Q204 -28 240 41Q275 110 329 151L305 218Q250 191 206 140Q162 89 130 22Q98 -46 81 -125Q64 -204 64 -288Q64 -372 81 -451Q98 -530 130 -598Q162 -666 206 -717Q250 -768 305 -795L329 -728Q275 -688 240 -619Q204 -549 186 -464Q168 -378 168 -289Z"], ")": [347, "M179 -289Q179 -378 161 -464Q143 -549 107 -619Q72 -688 19 -728L42 -795Q97 -768 141 -717Q186 -666 217 -598Q249 -531 266 -452Q283 -373 283 -289Q283 -205 266 -125Q249 -46 217 21Q186 89 141 140Q97 191 42 218L19 151Q72 110 107 41Q143 -28 161 -114Q179 -200 179 -289Z"], "[": [271, "M263 -729L183 -729L183 68L263 68L263 159L73 159L73 -820L263 -820Z"], "]": [271, "M5 -820L195 -820L195 159L5 159L5 68L86 68L86 -729L5 -729Z"], "\xAB": [461, "M229 -40L172 14Q108 -60 77 -118Q45 -177 45 -231Q45 -287 77 -345Q108 -403 172 -477L229 -422Q186 -360 164 -316Q142 -272 142 -231Q142 -191 164 -147Q186 -103 229 -40ZM411 -40L354 14Q290 -60 258 -118Q226 -176 226 -231Q226 -287 258 -345Q290 -403 354 -477L411 -422Q367 -360 345 -316Q323 -272 323 -231Q323 -191 345 -147Q367 -103 411 -40Z"], "\xBB": [461, "M231 -40Q275 -103 297 -147Q319 -191 319 -231Q319 -272 297 -316Q275 -360 231 -422L289 -477Q353 -403 384 -345Q415 -287 415 -231Q415 -177 384 -118Q353 -60 289 14ZM50 -40Q94 -103 115 -147Q137 -191 137 -231Q137 -272 115 -316Q94 -360 50 -422L107 -477Q171 -403 203 -345Q235 -287 235 -231Q235 -176 203 -118Q171 -60 107 14Z"], "-": [474, "M411 -208L63 -208L63 -299L411 -299Z"], "\u2013": [657, "M593 -208L64 -208L64 -298L593 -298Z"], "\u2014": [781, "M717 -208L64 -208L64 -298L717 -298Z"], "_": [448, "M446 0L446 92L1 92L1 0Z"], "/": [390, "M92 61L0 61L277 -711L369 -711Z"], "\\": [417, "M306 61L9 -711L126 -711L423 61Z"], "+": [543, "M318 -208L318 -26L226 -26L226 -208L63 -208L63 -300L226 -300L226 -468L318 -468L318 -300L480 -300L480 -208Z"], "\u2212": [474, "M411 -208L63 -208L63 -299L411 -299Z"], "\xD7": [513, "M191 -251L62 -384L126 -450L256 -317L387 -450L451 -384L321 -251L452 -119L387 -52L256 -186L125 -52L61 -119Z"], "\xF7": [576, "M224 -424Q224 -452 243 -471Q263 -491 290 -491Q317 -491 336 -471Q355 -452 355 -424Q355 -397 336 -378Q317 -359 290 -359Q263 -359 243 -378Q224 -397 224 -424ZM63 -209L63 -301L513 -301L513 -209ZM224 -83Q224 -110 243 -130Q263 -149 290 -149Q317 -149 336 -130Q355 -110 355 -83Q355 -57 336 -37Q317 -18 290 -18Q263 -18 243 -37Q224 -56 224 -83Z"], "=": [556, "M492 -303L70 -303L70 -393L492 -393ZM492 -111L70 -111L70 -200L492 -200Z"], "\xB1": [536, "M492 -439L492 -343L324 -343L324 -153L220 -153L220 -343L45 -343L45 -439L220 -439L220 -624L324 -624L324 -439ZM476 -95L476 0L60 0L60 -95Z"], "\xB0": [382, "M63 -590Q63 -626 81 -656Q98 -686 127 -703Q157 -721 192 -721Q227 -721 256 -703Q285 -686 302 -656Q319 -626 319 -590Q319 -555 302 -525Q285 -496 256 -479Q227 -461 192 -461Q157 -461 127 -479Q98 -496 81 -525Q63 -555 63 -590ZM129 -590Q129 -563 148 -546Q167 -528 192 -528Q218 -528 235 -546Q253 -563 253 -590Q253 -618 235 -636Q218 -654 192 -654Q167 -654 148 -636Q129 -618 129 -590Z"], "%": [736, "M49 -537L49 -574Q49 -615 66 -648Q84 -681 118 -701Q151 -721 199 -721Q271 -721 311 -678Q350 -635 350 -574L350 -537Q350 -497 332 -464Q315 -431 281 -411Q248 -391 200 -391Q152 -391 118 -411Q84 -431 66 -464Q49 -497 49 -537ZM130 -574L130 -537Q130 -507 147 -484Q165 -460 200 -460Q234 -460 251 -484Q268 -507 268 -537L268 -574Q268 -604 251 -628Q234 -651 199 -651Q165 -651 147 -628Q130 -604 130 -574ZM571 -609L224 -54L164 -88L511 -644ZM392 -136L392 -174Q392 -214 409 -248Q427 -281 461 -301Q495 -321 542 -321Q615 -321 654 -278Q692 -234 692 -174L692 -136Q692 -76 654 -33Q615 10 543 10Q495 10 461 -10Q427 -30 409 -63Q392 -96 392 -136ZM474 -174L474 -136Q474 -106 492 -83Q510 -60 543 -60Q581 -60 596 -83Q611 -106 611 -136L611 -174Q611 -205 594 -228Q577 -251 542 -251Q508 -251 491 -228Q474 -205 474 -174Z"], "\u066A": [509, "M361 -657L446 -618L149 9L64 -30ZM67 -555Q67 -586 90 -609Q112 -632 144 -632Q175 -632 198 -609Q220 -586 220 -555Q220 -523 198 -501Q175 -478 144 -478Q112 -478 90 -500Q67 -522 67 -555ZM293 -98Q293 -130 315 -152Q338 -175 369 -175Q401 -175 423 -152Q446 -130 446 -98Q446 -67 423 -44Q401 -21 369 -21Q338 -21 315 -43Q293 -65 293 -98Z"], "\u066B": [433, "M303 -360L381 -322L107 231L27 192Z"], "\u066C": [268, "M86 -12L86 -104L183 -104L183 -23Q183 20 167 58Q151 96 128 126Q104 156 80 176L30 136Q53 104 70 68Q86 32 86 -12Z"], "*": [443, "M63 -341L165 -476L14 -520L40 -600L190 -542L183 -711L268 -711L260 -539L408 -596L434 -515L280 -470L380 -339L311 -289L221 -431L132 -293Z"], "#": [603, "M119 0L156 -200L42 -200L42 -276L170 -276L199 -432L79 -432L79 -508L212 -508L250 -711L330 -711L292 -508L403 -508L440 -711L521 -711L483 -508L587 -508L587 -432L469 -432L440 -276L550 -276L550 -200L426 -200L390 0L310 0L346 -200L236 -200L199 0ZM250 -276L360 -276L389 -432L279 -432Z"], "&": [641, "M497 0L455 -49Q416 -19 370 -5Q323 10 272 10Q201 10 149 -16Q98 -42 70 -87Q42 -133 42 -191Q42 -254 79 -297Q116 -339 174 -381Q141 -424 121 -462Q102 -500 102 -542Q102 -625 152 -673Q203 -721 288 -721Q342 -721 381 -699Q420 -677 442 -642Q463 -606 463 -563Q463 -513 436 -476Q409 -438 367 -408L318 -372L458 -206Q473 -234 481 -267Q489 -301 489 -338L591 -338Q591 -276 576 -221Q561 -167 528 -123L633 0ZM211 -544Q211 -520 225 -494Q238 -468 261 -440L305 -469Q335 -490 349 -510Q362 -529 362 -559Q362 -585 342 -606Q323 -627 287 -627Q250 -627 230 -603Q211 -578 211 -544ZM160 -195Q160 -148 190 -116Q220 -83 276 -83Q338 -83 391 -124L233 -310L218 -299Q179 -268 169 -241Q160 -213 160 -195Z"], "@": [897, "M851 -254Q849 -207 837 -160Q825 -113 800 -74Q775 -36 737 -13Q698 10 644 10Q601 10 570 -10Q540 -30 526 -66Q501 -29 467 -10Q434 10 396 10Q325 10 288 -50Q251 -110 260 -208Q269 -292 300 -354Q332 -416 379 -449Q426 -483 480 -483Q536 -483 567 -468Q598 -452 626 -431L602 -154Q598 -114 606 -94Q614 -73 629 -65Q644 -58 658 -58Q693 -58 719 -84Q744 -110 759 -154Q773 -198 775 -252Q780 -367 750 -450Q719 -533 649 -578Q580 -624 470 -624Q369 -624 295 -573Q221 -522 179 -434Q137 -345 132 -230Q124 -50 204 49Q285 148 438 148Q480 148 525 138Q569 128 599 113L618 178Q583 200 532 210Q481 221 436 221Q309 221 220 168Q131 114 87 13Q42 -87 48 -230Q52 -330 84 -415Q115 -500 170 -563Q226 -625 302 -660Q378 -695 472 -695Q599 -695 685 -640Q771 -585 814 -487Q856 -388 851 -254ZM354 -208Q348 -141 366 -105Q385 -69 424 -69Q446 -69 472 -89Q498 -109 516 -160L538 -400Q527 -404 515 -406Q503 -409 489 -409Q434 -409 399 -358Q364 -307 354 -208Z"], '"': [319, "M132 -750L132 -683L115 -496L47 -496L47 -750ZM278 -750L278 -683L261 -496L193 -496L193 -750Z"], "'": [167, "M129 -750L129 -687L117 -499L40 -499L41 -679L41 -750Z"], "<": [509, "M442 -422L151 -309L442 -197L442 -82L30 -263L30 -356L442 -537Z"], ">": [520, "M62 -196L365 -311L62 -424L62 -538L483 -356L483 -264L62 -82Z"], "|": [249, "M164 -711L164 132L85 132L85 -711Z"], "\xB7": [283, "M70 -348Q70 -375 89 -394Q107 -413 139 -413Q171 -413 190 -394Q208 -375 208 -348Q208 -321 190 -303Q171 -284 139 -284Q107 -284 89 -303Q70 -321 70 -348Z"], "\u2022": [350, "M67 -356L67 -375Q67 -421 96 -451Q125 -480 175 -480Q226 -480 255 -450Q284 -421 284 -375L284 -356Q284 -311 255 -282Q226 -253 176 -253Q125 -253 96 -282Q67 -311 67 -356Z"], "\u2264": [509, "M442 -437L151 -338L442 -240L442 -141L30 -299L30 -378L442 -537ZM445 -90L445 0L30 0L30 -90Z"], "\u2265": [520, "M62 -245L365 -346L62 -445L62 -543L483 -385L483 -305L62 -146ZM477 -90L477 0L61 0L61 -90Z"], "\u2248": [571, "M50 -339L50 -443Q73 -467 105 -481Q138 -496 169 -496Q208 -497 233 -486Q257 -476 288 -460Q316 -445 339 -436Q362 -426 398 -426Q430 -426 459 -443Q488 -459 511 -488L512 -385Q489 -360 460 -346Q432 -333 400 -333Q364 -333 342 -342Q319 -352 290 -366Q259 -382 235 -392Q210 -403 171 -402Q140 -402 106 -385Q73 -369 50 -339ZM50 -135L49 -239Q72 -263 104 -277Q135 -292 167 -292Q206 -292 230 -282Q254 -271 285 -256Q314 -241 337 -232Q360 -222 396 -222Q428 -222 458 -239Q488 -255 511 -284L511 -181Q488 -156 459 -142Q430 -128 398 -128Q362 -128 339 -137Q316 -147 288 -162Q257 -177 232 -188Q208 -199 169 -198Q137 -198 105 -181Q73 -165 50 -135Z"], "\u2026": [708, "M71 -74Q71 -105 93 -127Q115 -148 146 -148Q178 -148 200 -127Q222 -105 222 -74Q222 -43 200 -21Q178 0 146 0Q115 0 93 -21Q71 -42 71 -74ZM293 -74Q293 -105 316 -127Q338 -148 369 -148Q401 -148 423 -127Q445 -105 445 -74Q445 -43 423 -21Q400 0 369 0Q337 0 315 -21Q293 -42 293 -74ZM509 -74Q509 -105 531 -127Q553 -148 584 -148Q616 -148 638 -127Q660 -105 660 -74Q660 -43 638 -21Q616 0 584 0Q553 0 531 -21Q509 -42 509 -74Z"] };

// olgoo/shirt-mueller/src/export/outline.ts
var DUAL = new Set("\u0626\u0628\u062A\u062B\u062C\u062D\u062E\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063A\u0641\u0642\u06A9\u0643\u06AF\u0644\u0645\u0646\u0647\u06CC\u064A\u067E\u0686");
var RIGHT = new Set("\u0622\u0623\u0624\u0625\u0627\u0629\u062F\u0630\u0631\u0632\u0648\u0698\u06C0\u0649");
var MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "\xAB": "\xBB", "\xBB": "\xAB", "<": ">", ">": "<" };
var ZWNJ = "\u200C";
var TOKEN = /\u200E?[−+-]?[0-9۰-۹٠-٩]+(?:[.,٫٬:/][0-9۰-۹٠-٩]+)*[°%٪]?|[A-Za-z][A-Za-z0-9 .\-:/_&@+]*[A-Za-z0-9]|[A-Za-z]|\u200E|[^A-Za-z0-9۰-۹٠-٩\u200E]+/g;
var clean = (s) => s.replace(/ه\u0654/g, "\u06C0").replace(/[\u064B-\u065F\u0670\u200F\u2066-\u2069]/g, "").replace(/\s/g, " ").replace(/[٠-٩]/g, (d) => "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"[d.charCodeAt(0) - 1632]);
var put = (key) => GLYPHS[key] ?? GLYPHS["\xB7"];
function shapeRtl(run) {
  const out = [];
  const c = [...run];
  const joinsNext = (i) => {
    const a = c[i];
    const b = c[i + 1];
    return a !== void 0 && b !== void 0 && (DUAL.has(a) || a === "\u0640") && (DUAL.has(b) || RIGHT.has(b) || b === "\u0640");
  };
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === ZWNJ || ch === "\u200D") continue;
    const prev = i > 0 && joinsNext(i - 1);
    if (ch === "\u0644" && "\u0627\u0622\u0623\u0625".includes(c[i + 1] ?? "\u061F")) {
      out.push(put(ch + c[i + 1] + (prev ? "f" : "")));
      i++;
      continue;
    }
    if (DUAL.has(ch)) {
      const next = joinsNext(i);
      out.push(put(ch + (prev && next ? "m" : next ? "i" : prev ? "f" : "")));
    } else if (RIGHT.has(ch)) out.push(put(ch + (prev ? "f" : "")));
    else out.push(put(MIRROR[ch] ?? ch));
  }
  return out;
}
var cache = /* @__PURE__ */ new Map();
function shape(text) {
  const hit = cache.get(text);
  if (hit) return hit;
  const tokens = clean(text).match(TOKEN) ?? [];
  const placed = [];
  let right = 0;
  for (const t of tokens) {
    if (/^[\u200E−+-]*[A-Za-z0-9۰-۹]/.test(t)) {
      const gs = [...t].filter((q) => q !== "\u200E").map(put);
      const w2 = gs.reduce((n2, g) => n2 + g[0], 0);
      let x = right + w2;
      for (const g of gs) {
        placed.push({ g, right: x - g[0] });
        x -= g[0];
      }
      right += w2;
    } else {
      for (const g of shapeRtl(t.replace(/\u200E/g, ""))) {
        placed.push({ g, right });
        right += g[0];
      }
    }
  }
  const w = right;
  const res = { w, glyphs: placed.filter((p) => p.g[1]).map((p) => ({ d: p.g[1], x: w - p.right - p.g[0] })) };
  if (cache.size > 4e3) cache.clear();
  cache.set(text, res);
  return res;
}
var parsed = /* @__PURE__ */ new Map();
function parseD(d) {
  const hit = parsed.get(d);
  if (hit) return hit;
  const out = [];
  for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) out.push({ c: m[1], a: m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [] });
  parsed.set(d, out);
  return out;
}

// olgoo/shirt-mueller/src/core/scene.ts
var LAYERS = [
  { id: "net", label: "\u062E\u0637 \u062F\u0648\u062E\u062A" },
  { id: "seam", label: "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A" },
  { id: "guides", label: "\u062E\u0637\u0648\u0637 \u0631\u0627\u0647\u0646\u0645\u0627" },
  { id: "grain", label: "\u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647" },
  { id: "notches", label: "\u0686\u0631\u062A\u200C\u0647\u0627" },
  { id: "labels", label: "\u0646\u0627\u0645 \u0648 \u0645\u0634\u062E\u0635\u0627\u062A" },
  { id: "marks", label: "\u062A\u0627\u060C \u067E\u06CC\u0644\u06CC \u0648 \u062F\u06A9\u0645\u0647" },
  { id: "interfacing", label: "\u0644\u0627\u06CC\u06CC" }
];
var ALL_LAYERS = LAYERS.map((l) => l.id);
var PRINT_LAYERS = ["net", "seam", "grain", "notches", "labels", "marks", "interfacing"];
var STYLES = {
  net: { color: "#294c4d", width: 0.045 },
  seam: { color: "#d98b64", width: 0.035, dash: "0.5 0.35" },
  guides: { color: "#b49a7e", width: 0.025, dash: "0.6 0.4" },
  grain: { color: "#617e79", width: 0.035 },
  notches: { color: "#294c4d", width: 0.05 },
  labels: { color: "#294c4d", width: 0.03 },
  marks: { color: "#b97954", width: 0.035, dash: "0.35 0.2" },
  interfacing: { color: "#a7b7ad", width: 0.025, dash: "0.25 0.3" }
};
function textBox(it) {
  const w = shape(it.text).w * it.size / 1e3;
  const x = it.p.x - (it.align === "l" ? 0 : it.align === "r" ? w : w / 2);
  return { x0: x, y0: it.p.y - it.size * 1.1, x1: x + w, y1: it.p.y + it.size * 0.4 };
}
function itemsBox(items, layers) {
  const box = emptyBox();
  for (const item of items) {
    if (layers && !layers.has(item.layer)) continue;
    const b = item.kind === "path" ? pathBox(item.segs) : textBox(item);
    grow(box, pt(b.x0, b.y0));
    grow(box, pt(b.x1, b.y1));
  }
  if (!Number.isFinite(box.x0)) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  return box;
}
function itemsFor(piece, cut) {
  const out = [];
  const path = (id, layer, segs, closed = false) => out.push({ kind: "path", id: `${piece.id}-${id}`, piece: piece.id, layer, segs, closed });
  const text = (id, p, value, size = 0.38, layer = "labels") => out.push({ kind: "text", id: `${piece.id}-${id}`, piece: piece.id, layer, p, text: value, size, align: "c" });
  path("net", "net", piece.outline, true);
  cut?.paths.forEach((p, i) => path(`cut-${i}`, "seam", p, true));
  for (const g of piece.guides) path(`guide-${g.id}`, "guides", g.segs);
  for (const m of piece.marks) path(`mark-${m.id}`, "marks", m.segs);
  for (const n2 of piece.notches) {
    const u = n2.tangent, normal = pt(-u.y, u.x);
    for (let i = 0; i < n2.count; i++) {
      const shift = (i - (n2.count - 1) / 2) * 0.35;
      const c = pt(n2.p.x + u.x * shift, n2.p.y + u.y * shift);
      path(`notch-${n2.id}-${i}`, "notches", [line(pt(c.x - normal.x * 0.3, c.y - normal.y * 0.3), pt(c.x + normal.x * 0.3, c.y + normal.y * 0.3))]);
    }
  }
  const { a, b } = piece.grain, len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len > 0.1) {
    const u = pt((b.x - a.x) / len, (b.y - a.y) / len), v = pt(-u.y, u.x);
    path("grain", "grain", [line(a, b), line(a, pt(a.x + u.x * 0.8 + v.x * 0.35, a.y + u.y * 0.8 + v.y * 0.35)), line(a, pt(a.x + u.x * 0.8 - v.x * 0.35, a.y + u.y * 0.8 - v.y * 0.35)), line(b, pt(b.x - u.x * 0.8 + v.x * 0.35, b.y - u.y * 0.8 + v.y * 0.35)), line(b, pt(b.x - u.x * 0.8 - v.x * 0.35, b.y - u.y * 0.8 - v.y * 0.35))]);
  }
  const bbox = pathBox(piece.outline), width = bbox.x1 - bbox.x0;
  const nameSize = Math.max(0.22, Math.min(0.54, width / Math.max(1, shape(piece.name).w / 1e3) * 0.8));
  text("name", piece.labelAt, piece.name, nameSize);
  text("code", pt(piece.labelAt.x, piece.labelAt.y + 1.35), `${piece.code}  \xB7  \u0628\u0631\u0634 ${fa(piece.cut, 0)}${piece.fold ? " \u0631\u0648\u06CC \u062F\u0648\u0644\u0627" : piece.mirrored ? " \u0642\u0631\u06CC\u0646\u0647" : ""}`, Math.min(0.34, nameSize * 0.7));
  if (piece.markNote) text("mark-note", pt(piece.labelAt.x, piece.labelAt.y + 3.5), piece.markNote, 0.27);
  if (piece.foldX !== void 0) {
    path("fold", "marks", [line(pt(piece.foldX, bbox.y0 + 0.4), pt(piece.foldX, bbox.y1 - 0.4))]);
    text("fold-label", pt(piece.foldX + 1.7, bbox.y1 - 1), "\u062F\u0648\u0644\u0627\u06CC \u0628\u0633\u062A\u0647", 0.26);
  }
  if (piece.interfacing > 0) {
    path("interfacing", "interfacing", piece.interfaceArea ?? piece.outline, true);
    text("interfacing-label", pt(piece.labelAt.x, piece.labelAt.y + 2.35), `\u0644\u0627\u06CC\u06CC ${fa(piece.interfacing, 0)} \u0639\u062F\u062F`, Math.min(0.27, nameSize * 0.65));
  }
  return out;
}
function buildScene(draft, cuts = {}) {
  const local = Object.fromEntries(draft.pieces.map((p) => [p.id, itemsFor(p, cuts[p.id])]));
  const placed = [];
  let x = 4, y = 4, rowH = 0;
  const place = (piece, rotate = false) => {
    const source = local[piece.id], b = itemsBox(source);
    const w = rotate ? b.y1 - b.y0 : b.x1 - b.x0, h = rotate ? b.x1 - b.x0 : b.y1 - b.y0;
    const origin = pt(x, y);
    const transform = (p) => rotate ? pt(origin.x + (p.y - b.y0), origin.y + (b.x1 - p.x)) : pt(origin.x + p.x - b.x0, origin.y + p.y - b.y0);
    const items = source.map((it) => it.kind === "path" ? { ...it, segs: it.segs.map((s) => mapSeg(s, transform)) } : { ...it, p: transform(it.p) });
    placed.push({ piece, items, box: { x0: x, y0: y, x1: x + w, y1: y + h }, origin, rotate });
    x += w + 7;
    rowH = Math.max(rowH, h);
  };
  for (const id of ["front_left", "back", "front_right", "sleeve"]) {
    const p = draft.pieces.find((p2) => p2.id === id);
    if (p) place(p);
  }
  const maxWidth = x;
  x = 4;
  y += rowH + 8;
  rowH = 0;
  for (const p of draft.pieces.filter((p2) => p2.id.startsWith("placket_"))) place(p, true);
  x = 4;
  y += rowH + 8;
  rowH = 0;
  for (const id of ["yoke", "cuff", "collar", "collar_stand", "tower_placket", "underplacket", "pocket"]) {
    const p = draft.pieces.find((p2) => p2.id === id);
    if (!p) continue;
    const b = itemsBox(local[id]);
    if (x + b.x1 - b.x0 > maxWidth && x > 4) {
      x = 4;
      y += rowH + 7;
      rowH = 0;
    }
    place(p);
  }
  const box = emptyBox();
  placed.forEach((p) => {
    grow(box, pt(p.box.x0, p.box.y0));
    grow(box, pt(p.box.x1, p.box.y1));
  });
  return { local, placed, box };
}
function svgPath(segs, closed = false) {
  let d = "", previous;
  const n2 = (n3) => Number(n3.toFixed(5));
  for (const s of segs) {
    if (!previous || Math.hypot(s.a.x - previous.x, s.a.y - previous.y) > 1e-7) d += `M${n2(s.a.x)} ${n2(s.a.y)} `;
    d += s.k === "L" ? `L${n2(s.b.x)} ${n2(s.b.y)} ` : `C${n2(s.c1.x)} ${n2(s.c1.y)} ${n2(s.c2.x)} ${n2(s.c2.y)} ${n2(s.b.x)} ${n2(s.b.y)} `;
    previous = s.b;
  }
  return d + (closed ? "Z" : "");
}

// olgoo/shirt-mueller/src/core/audit.ts
var cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function onSegment(a, b, p) {
  return Math.abs(cross(a, b, p)) < 1e-8 && p.x >= Math.min(a.x, b.x) - 1e-8 && p.x <= Math.max(a.x, b.x) + 1e-8 && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8;
}
function selfCrosses(segs) {
  const raw = flattenPath(segs, 0.02), points = raw.length > 1 && dist(raw[0], raw[raw.length - 1]) < 1e-7 ? raw.slice(0, -1) : raw;
  const n2 = points.length;
  for (let i = 0; i < n2; i++) {
    const a = points[i], b = points[(i + 1) % n2];
    for (let j = i + 2; j < n2; j++) {
      if ((j + 1) % n2 === i) continue;
      const c = points[j], d = points[(j + 1) % n2];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) - 1e-8 || Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1e-8 || Math.max(a.y, b.y) < Math.min(c.y, d.y) - 1e-8 || Math.max(c.y, d.y) < Math.min(a.y, b.y) - 1e-8) continue;
      const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
      if (abC * abD < -1e-12 && cdA * cdB < -1e-12 || onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b)) return true;
    }
  }
  return false;
}
function pointInside(path, point) {
  const ring2 = flattenPath(path, 0.01);
  let inside = false;
  for (let i = 0, j = ring2.length - 1; i < ring2.length; j = i++) {
    const a = ring2[j], b = ring2[i];
    if (onSegment(a, b, point)) return true;
    if (a.y > point.y !== b.y > point.y && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function sectionWidth(piece, y) {
  const values = [];
  for (const s of piece.outline) {
    if (s.k === "L") {
      if (Math.abs(s.b.y - s.a.y) < 1e-9) {
        if (Math.abs(y - s.a.y) < 1e-7) values.push(s.a.x, s.b.x);
        continue;
      }
      const t = (y - s.a.y) / (s.b.y - s.a.y);
      if (t >= -1e-9 && t <= 1 + 1e-9) values.push(at(s, Math.max(0, Math.min(1, t))).x);
    } else {
      let old = at(s, 0);
      for (let i = 1; i <= 100; i++) {
        const q = at(s, i / 100);
        if (old.y <= y && q.y >= y || old.y >= y && q.y <= y) {
          let lo = (i - 1) / 100, hi = i / 100;
          const increasing = q.y >= old.y;
          for (let k = 0; k < 35; k++) {
            const mid = (lo + hi) / 2;
            if (at(s, mid).y < y === increasing) lo = mid;
            else hi = mid;
          }
          values.push(at(s, (lo + hi) / 2).x);
        }
        old = q;
      }
    }
  }
  return Math.max(0, ...values.map(Math.abs));
}
function distanceAlong(path, point) {
  let best = Infinity, bestD = 0, prefix = 0;
  for (const s of path) {
    let atT = 0;
    for (let i = 0; i <= 80; i++) {
      const d = dist(at(s, i / 80), point);
      if (d < best) {
        best = d;
        atT = i / 80;
        bestD = prefix;
      }
    }
    if (bestD === prefix) {
      let lo = Math.max(0, atT - 1 / 80), hi = Math.min(1, atT + 1 / 80);
      for (let k = 0; k < 35; k++) {
        const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3;
        if (dist(at(s, x), point) < dist(at(s, y), point)) hi = y;
        else lo = x;
      }
      const t = (lo + hi) / 2, d = dist(at(s, t), point);
      if (d <= best + 1e-7) {
        best = d;
        bestD = prefix + pathLen([s.k === "L" ? { ...s, b: at(s, t) } : subCurve(s, t)]);
      }
    }
    prefix += pathLen([s]);
  }
  return bestD;
}
function subCurve(s, t) {
  const a = { x: s.a.x + (s.c1.x - s.a.x) * t, y: s.a.y + (s.c1.y - s.a.y) * t };
  const b = { x: s.c1.x + (s.c2.x - s.c1.x) * t, y: s.c1.y + (s.c2.y - s.c1.y) * t };
  const c = { x: s.c2.x + (s.b.x - s.c2.x) * t, y: s.c2.y + (s.b.y - s.c2.y) * t };
  const d = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  const e = { x: b.x + (c.x - b.x) * t, y: b.y + (c.y - b.y) * t };
  return { k: "C", a: s.a, c1: a, c2: d, b: { x: d.x + (e.x - d.x) * t, y: d.y + (e.y - d.y) * t } };
}
function auditDraft(draft, cuts = {}) {
  const rows = [], measurements = {};
  const pieces = Object.fromEntries(draft.pieces.map((p2) => [p2.id, p2]));
  const { m, p, fit } = draft.project;
  const check = (id, label, group, measured, target, tolerance = 0.1, note = "\u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0631\u0648\u06CC \u062E\u0637 \u062E\u0627\u0644\u0635 \u062F\u0648\u062E\u062A.") => {
    const delta = measured - target, pass = Number.isFinite(delta) && Math.abs(delta) <= tolerance;
    rows.push({ id, label, group, measured, target, delta, tolerance, level: pass ? "ok" : "bad", unit: "cm", note });
    measurements[id] = measured;
  };
  const boolean = (id, label, group, pass, note) => rows.push({ id, label, group, level: pass ? "ok" : "bad", note });
  const warn = (id, label, note) => rows.push({ id, label, group: "\u0627\u0639\u062A\u0628\u0627\u0631 \u0631\u0648\u0634", level: "warn", note });
  const back = pieces.back, front = pieces.front_left, right = pieces.front_right, sleeve = pieces.sleeve, yoke = pieces.yoke;
  if (!back || !front || !right || !sleeve || !yoke) return { rows: [{ id: "missing", label: "\u0642\u0637\u0639\u0627\u062A \u0627\u0635\u0644\u06CC \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u0646\u062F", group: "\u0633\u0627\u062E\u062A\u0627\u0631", level: "bad", note: "\u067E\u0634\u062A\u060C \u06CC\u0648\u06A9\u060C \u062F\u0648 \u062C\u0644\u0648 \u0648 \u0622\u0633\u062A\u06CC\u0646 \u0627\u0644\u0632\u0627\u0645\u06CC\u200C\u0627\u0646\u062F." }], passed: 0, warnings: 0, failed: 1, canExport: false, measurements };
  for (const error of draft.errors) boolean(`input-${rows.length}`, "\u0646\u0627\u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u0648\u0631\u0648\u062F\u06CC", "\u0648\u0631\u0648\u062F\u06CC\u200C\u0647\u0627", false, error);
  for (const [level, target] of [["chest", m.chest + 2 * p.chest_half_ease], ["waist", m.waist + p.waist_ease], ["hip", m.hip + p.hip_ease]]) {
    const y = back.guides.find((g) => g.id === level).segs[0].a.y;
    const actual = 2 * sectionWidth(back, y) + sectionWidth(front, y) + sectionWidth(right, y);
    check(level, { chest: "\u062F\u0648\u0631 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647\u0654 \u0633\u06CC\u0646\u0647", waist: "\u062F\u0648\u0631 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647\u0654 \u06A9\u0645\u0631", hip: "\u062F\u0648\u0631 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647\u0654 \u0628\u0627\u0633\u0646" }[level], "\u062F\u0648\u0631\u0647\u0627", actual, target, 0.1, "\u062A\u0642\u0627\u0637\u0639 \u0627\u0641\u0642\u06CC \u0628\u0627 \u0645\u0631\u0632 \u0648\u0627\u0642\u0639\u06CC \u0642\u0637\u0639\u0627\u062A\u061B \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC CF \u0634\u0645\u0631\u062F\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.");
  }
  const guideLen = (piece, id) => pathLen(piece.guides.find((g) => g.id === id).segs);
  const widths = guideLen(back, "bw") + guideLen(back, "scye_back") + guideLen(front, "scye_front") + guideLen(front, "cw");
  check("half-ease", "\u062A\u0631\u0627\u0632 \u0622\u0632\u0627\u062F\u06CC \u0646\u0635\u0641 \u0633\u06CC\u0646\u0647", "\u062F\u0648\u0631\u0647\u0627", widths - m.chest / 2, p.chest_half_ease, 0.1, "\u062C\u0645\u0639 \u0637\u0648\u0644 \u062E\u0637\u0648\u0637 \u0647\u0646\u062F\u0633\u06CC Bw\u060C \u062F\u0648 \u0628\u062E\u0634 Sw \u0648 Cw \u0645\u0646\u0647\u0627\u06CC \u0646\u0635\u0641 \u062F\u0648\u0631 \u0628\u062F\u0646.");
  const profile = FITS.find((f) => f.id === fit);
  boolean("ease-range", "\u0622\u0632\u0627\u062F\u06CC \u062F\u0631 \u0628\u0627\u0632\u0647\u0654 \u0641\u0631\u0645 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC", "\u062F\u0648\u0631\u0647\u0627", p.chest_half_ease >= profile.range[0] - 1e-7 && p.chest_half_ease <= profile.range[1] + 1e-7, `\u0628\u0627\u0632\u0647\u0654 \u0646\u0635\u0641 \u0633\u06CC\u0646\u0647: ${profile.range[0]} \u062A\u0627 ${profile.range[1]} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.`);
  const edge = (id, key) => pieces[id]?.edges[key] ?? [];
  check("front-balance", "\u0627\u0641\u0632\u0648\u0646\u0647\u0654 \u0642\u062F CF \u0646\u0633\u0628\u062A \u0628\u0647 \u067E\u0634\u062A", "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", pathLen(edge("front_left", "placket_attach")) + edge("front_left", "neckline")[0].a.y - m.shirt_length, m.front_waist_length - m.back_waist_length, 0.05, "\u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC: \u0627\u062E\u062A\u0644\u0627\u0641 \u0642\u062F \u062C\u0644\u0648 \u0628\u0647 CF \u0632\u06CC\u0631 \u062D\u0644\u0642\u0647 \u0645\u0646\u062A\u0642\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0627\u06CC\u0646 \u06A9\u0646\u062A\u0631\u0644 \u062C\u0627\u06CC \u067E\u0631\u0648 \u062A\u0639\u0627\u062F\u0644 \u062C\u0644\u0648 \u0631\u0627 \u0646\u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F.");
  const armFront = pathLen(edge("front_left", "armhole")), armBack = pathLen([...edge("yoke", "armhole"), ...edge("back", "armhole")]);
  const bodyNeckHalf = pathLen(edge("yoke", "neckline")) + pathLen(edge("front_left", "neckline"));
  measurements["body-neckline"] = bodyNeckHalf * 2;
  boolean("neck-clearance", "\u062D\u062F\u0627\u0642\u0644 \u0622\u0632\u0627\u062F\u06CC \u06AF\u0631\u062F\u0646 \u0631\u0648\u06CC \u0647\u0644\u0627\u0644 \u0648\u0627\u0642\u0639\u06CC", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", bodyNeckHalf * 2 >= m.neck_girth + p.neck_min_ease - 0.1, `\u062F\u0648\u0631 \u0648\u0627\u0642\u0639\u06CC ${(bodyNeckHalf * 2).toFixed(2)}\u061B \u062D\u062F\u0627\u0642\u0644 \u0647\u062F\u0641 ${(m.neck_girth + p.neck_min_ease).toFixed(2)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631. \u0627\u06CC\u0646 \u062D\u062F\u0627\u0642\u0644 \u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A.`);
  check("abdomen", "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0634\u06A9\u0645 \u0628\u062F\u0648\u0646 \u0641\u0631\u0648\u0631\u0641\u062A\u06AF\u06CC", "\u062F\u0648\u0631\u0647\u0627", guideLen(front, "abdomen"), Math.max(m.waist / 4 - p.abdomen_deduction, guideLen(front, "cw")), 0.05);
  if (pieces.pocket) {
    const place = front.marks.find((mark) => mark.id === "pocket-position");
    const anchor = place?.segs[1]?.a;
    boolean("pocket-placement", "\u062C\u06CC\u0628 \u062F\u0631 \u0645\u062D\u062F\u0648\u062F\u0647\u0654 \u062C\u0644\u0648\u06CC \u0686\u067E", "\u0633\u0627\u062E\u062A\u0627\u0631", !!anchor && flattenPath(pieces.pocket.outline, 0.05).every((q) => pointInside(front.outline, { x: q.x + anchor.x, y: q.y + anchor.y })), "\u0645\u062D\u0644 \u0646\u0635\u0628 \u0627\u0632 \u0646\u0634\u0627\u0646\u0647\u200C\u0647\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC \u062C\u0644\u0648 \u062E\u0648\u0627\u0646\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u06A9\u0644 \u0645\u062D\u06CC\u0637 \u062C\u06CC\u0628 \u0628\u0627\u06CC\u062F \u062F\u0627\u062E\u0644 \u0642\u0637\u0639\u0647 \u0628\u0627\u0634\u062F.");
  }
  check("neckline", "\u067E\u0627\u06CC\u0647\u0654 \u06CC\u0642\u0647 \u2194 \u062E\u0637 \u06CC\u0642\u0647\u0654 \u062A\u0646\u0647", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen(edge("collar_stand", "body_attach")), bodyNeckHalf, 0.2);
  check("collar-fall", "\u0628\u0631\u06AF\u0631\u062F\u0627\u0646 \u2194 \u0644\u0628\u0647\u0654 \u0628\u0627\u0644\u0627\u06CC \u067E\u0627\u06CC\u0647", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen(edge("collar", "stand_attach")), pathLen(edge("collar_stand", "collar_attach")), 0.1);
  check("cap", "\u062A\u0627\u062C \u0622\u0633\u062A\u06CC\u0646 \u2194 \u062D\u0644\u0642\u0647 + \u062E\u0648\u0631\u062F", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen([...edge("sleeve", "cap_front"), ...edge("sleeve", "cap_back")]), armFront + armBack + p.cap_ease, 0.1);
  check("cap-front", "\u062A\u0627\u062C \u062C\u0644\u0648 \u0648 \u0633\u0647\u0645 \u062E\u0648\u0631\u062F", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen(edge("sleeve", "cap_front")), armFront + p.cap_ease * p.cap_front_ease_share, 0.1);
  check("cap-back", "\u062A\u0627\u062C \u067E\u0634\u062A \u0648 \u0633\u0647\u0645 \u062E\u0648\u0631\u062F", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen(edge("sleeve", "cap_back")), armBack + p.cap_ease * (1 - p.cap_front_ease_share), 0.1);
  const actualIntake = sleeve.marks.filter((m2) => m2.type === "pleat").reduce((total, mark) => total + Math.abs(mark.segs[0].a.x - mark.segs[1].a.x), 0);
  check("cuff", "\u062F\u0647\u0627\u0646\u0647 \u067E\u0633 \u0627\u0632 \u067E\u06CC\u0644\u06CC \u2194 \u0645\u0686", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", pathLen(edge("sleeve", "opening")) - actualIntake, pathLen(edge("cuff", "attach")), 0.1);
  const cuffButton = pieces.cuff.marks.find((mark) => mark.type === "button").segs[0], cuffHole = pieces.cuff.marks.find((mark) => mark.type === "buttonhole").segs[0];
  check("cuff-closed", "\u0641\u0627\u0635\u0644\u0647\u0654 \u062F\u06A9\u0645\u0647\u200C\u0647\u0627 \u062F\u0631 \u0645\u0686 \u0628\u0633\u062A\u0647", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", Math.abs((cuffHole.a.x + cuffHole.b.x - cuffButton.a.x - cuffButton.b.x) / 2), m.wrist_girth + p.cuff_ease, 0.05, "\u0641\u0627\u0635\u0644\u0647\u0654 \u0645\u0631\u06A9\u0632 \u0648\u0627\u0642\u0639\u06CC \u062F\u06A9\u0645\u0647 \u0648 \u062C\u0627\u062F\u06A9\u0645\u0647\u060C \u0628\u062F\u0648\u0646 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u062A\u06A9\u0631\u0627\u0631\u06CC.");
  const standHole = pieces.collar_stand.marks.find((mark) => mark.type === "buttonhole").segs[0], standCF = edge("collar_stand", "body_attach").slice(-1)[0].b;
  check("stand-closure", "\u0646\u0634\u0627\u0646 \u0628\u0633\u062A \u067E\u0627\u06CC\u0647\u0654 \u06CC\u0642\u0647 \u0631\u0648\u06CC CF", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", (standHole.a.x + standHole.b.x) / 2, standCF.x, 0.05, "\u0631\u0648\u06CC \u0642\u0637\u0639\u0647\u0654 \u06A9\u0627\u0645\u0644: \u0686\u067E\u0650 \u067E\u0648\u0634\u0646\u062F\u0647 \u062C\u0627\u062F\u06A9\u0645\u0647 \u0648 \u0631\u0627\u0633\u062A \u062F\u06A9\u0645\u0647\u061B \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0637\u0648\u0644 \u0628\u0633\u062A\u0647\u0654 \u06AF\u0631\u062F\u0646 \u0631\u0627 \u0632\u06CC\u0627\u062F \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F.");
  const bicep = guideLen(sleeve, "bicep");
  boolean("bicep", "\u062D\u062F\u0627\u0642\u0644 \u0622\u0632\u0627\u062F\u06CC \u0648\u0627\u0642\u0639\u06CC \u0628\u0627\u0632\u0648", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", bicep >= m.bicep_girth + p.bicep_ease - 0.1, `\u067E\u0647\u0646\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC ${bicep.toFixed(2)}\u061B \u062D\u062F\u0627\u0642\u0644 \u0647\u062F\u0641 ${(m.bicep_girth + p.bicep_ease).toFixed(2)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631. \u0627\u06AF\u0631 \u06A9\u0645 \u0627\u0633\u062A \u062A\u0627\u062C \u0631\u0627 \u06A9\u0648\u062A\u0627\u0647 \u06CC\u0627 \u062D\u0644\u0642\u0647 \u0631\u0627 \u0627\u0635\u0644\u0627\u062D \u06A9\u0646\u06CC\u062F.`);
  const wf = Math.abs(edge("sleeve", "cap_front")[0].a.x), wb = Math.abs(edge("sleeve", "cap_back").slice(-1)[0].b.x);
  boolean("asymmetry", "\u062C\u0644\u0648\u06CC \u0622\u0633\u062A\u06CC\u0646 \u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0632 \u067E\u0634\u062A", "\u06CC\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", wf < wb - 0.02, `\u067E\u0647\u0646\u0627\u06CC \u062C\u0644\u0648 ${wf.toFixed(2)}\u060C \u067E\u0634\u062A ${wb.toFixed(2)}\u061B \u0645\u062D\u0648\u0631 \u062A\u0627\u062C \u0645\u0631\u06A9\u0632 \u0647\u0646\u062F\u0633\u06CC \u0646\u06CC\u0633\u062A.`);
  check("slit-tower", "\u067E\u0644\u0627\u06A9\u062A \u0628\u0631\u062C\u06CC \u2194 \u0637\u0648\u0644 \u0686\u0627\u06A9", "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", pathLen(edge("tower_placket", "slit_attach")), pathLen(edge("sleeve", "slit")), 0.05);
  check("slit-under", "\u0646\u0648\u0627\u0631 \u0632\u06CC\u0631\u0686\u0627\u06A9 \u2194 \u0637\u0648\u0644 \u0686\u0627\u06A9", "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", pathLen(edge("underplacket", "slit_attach")), pathLen(edge("sleeve", "slit")), 0.05);
  const pairs = [
    ["side-left", "\u067E\u0647\u0644\u0648\u06CC \u067E\u0634\u062A \u0648 \u062C\u0644\u0648\u06CC \u0686\u067E", "back", "side", "front_left", "side"],
    ["side-right", "\u067E\u0647\u0644\u0648\u06CC \u067E\u0634\u062A \u0648 \u062C\u0644\u0648\u06CC \u0631\u0627\u0633\u062A", "back", "side", "front_right", "side"],
    ["shoulder-left", "\u0634\u0627\u0646\u0647\u0654 \u06CC\u0648\u06A9 \u0648 \u062C\u0644\u0648\u06CC \u0686\u067E", "yoke", "shoulder", "front_left", "shoulder"],
    ["shoulder-right", "\u0634\u0627\u0646\u0647\u0654 \u06CC\u0648\u06A9 \u0648 \u062C\u0644\u0648\u06CC \u0631\u0627\u0633\u062A", "yoke", "shoulder", "front_right", "shoulder"],
    ["yoke", "\u0644\u0628\u0647\u0654 \u06CC\u0648\u06A9 \u0648 \u067E\u0634\u062A", "yoke", "yoke", "back", "yoke"],
    ["underarm", "\u062F\u0648 \u062F\u0631\u0632 \u0632\u06CC\u0631 \u0622\u0633\u062A\u06CC\u0646", "sleeve", "underarm_front", "sleeve", "underarm_back"],
    ["left-placket", "\u0631\u0648\u06A9\u0634 \u0633\u062C\u0627\u0641 \u0686\u067E \u0648 \u062A\u0646\u0647", "placket_left", "attach", "front_left", "placket_attach"],
    ["right-placket", "\u0631\u0648\u06A9\u0634 \u0633\u062C\u0627\u0641 \u0631\u0627\u0633\u062A \u0648 \u062A\u0646\u0647", "placket_right", "attach", "front_right", "placket_attach"]
  ];
  for (const [id, label, a, ae, b, be] of pairs) check(`pair-${id}`, label, "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", pathLen(edge(a, ae)), pathLen(edge(b, be)), 0.1);
  const fn = front.notches.find((n2) => n2.id === "front"), sn = sleeve.notches.find((n2) => n2.id === "front");
  if (fn && sn) check("notch-front", "\u062A\u0637\u0627\u0628\u0642 \u062A\u06A9\u200C\u0686\u0631\u062A \u062C\u0644\u0648", "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", armFront - distanceAlong(edge("front_left", "armhole"), fn.p), distanceAlong(edge("sleeve", "cap_front"), sn.p), 0.05);
  const bn = [...back.notches, ...yoke.notches].find((n2) => n2.id === "back"), sb = sleeve.notches.find((n2) => n2.id === "back");
  if (bn && sb) check("notch-back", "\u062A\u0637\u0627\u0628\u0642 \u062F\u0648\u0686\u0631\u062A \u067E\u0634\u062A", "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", armBack - distanceAlong([...edge("yoke", "armhole"), ...edge("back", "armhole")], bn.p), pathLen(edge("sleeve", "cap_back")) - distanceAlong(edge("sleeve", "cap_back"), sb.p), 0.05);
  for (const piece of draft.pieces) {
    const connected = piece.outline.every((seg, i) => dist(seg.b, piece.outline[(i + 1) % piece.outline.length].a) < 1e-5);
    const finite = piece.outline.every((seg) => [seg.a, seg.b, ...seg.k === "C" ? [seg.c1, seg.c2] : []].every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)));
    boolean(`net-${piece.id}`, `\u0645\u0631\u0632 \u062E\u0627\u0644\u0635 ${piece.name}`, "\u0633\u0644\u0627\u0645\u062A \u0647\u0646\u062F\u0633\u06CC", connected && finite && !selfCrosses(piece.outline), "\u0645\u0633\u06CC\u0631 \u0628\u0633\u062A\u0647\u060C \u067E\u06CC\u0648\u0633\u062A\u0647\u060C \u0645\u062A\u0646\u0627\u0647\u06CC \u0648 \u0628\u062F\u0648\u0646 \u062A\u0642\u0627\u0637\u0639\u061B \u0646\u0645\u0648\u0646\u0647\u200C\u0628\u0631\u062F\u0627\u0631\u06CC \u062A\u0637\u0628\u06CC\u0642\u06CC \u0628\u0627 \u062E\u0637\u0627\u06CC \u062A\u062E\u062A\u200C\u0633\u0627\u0632\u06CC \u062D\u062F\u0627\u06A9\u062B\u0631 \u06F0\u066B\u06F0\u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.");
    const internalMarks = piece.marks.filter((mark) => mark.type === "button" || mark.type === "buttonhole" || mark.type === "slit");
    if (internalMarks.length) boolean(`marks-${piece.id}`, `\u0645\u062D\u0644 \u062F\u06A9\u0645\u0647 \u0648 \u0686\u0627\u06A9 ${piece.name}`, "\u0633\u0627\u062E\u062A\u0627\u0631", internalMarks.every((mark) => flattenPath(mark.segs, 0.02).every((q) => pointInside(piece.outline, q))), "\u062F\u06A9\u0645\u0647\u060C \u062C\u0627\u062F\u06A9\u0645\u0647 \u0648 \u0686\u0627\u06A9 \u0646\u0628\u0627\u06CC\u062F \u0627\u0632 \u0645\u0631\u0632 \u062E\u0627\u0644\u0635 \u0642\u0637\u0639\u0647 \u062E\u0627\u0631\u062C \u0628\u0627\u0634\u0646\u062F.");
    if (draft.project.seamEnabled) {
      const cut = cuts[piece.id];
      boolean(`cut-${piece.id}`, `\u062E\u0637 \u0628\u0631\u0634 ${piece.name}`, "\u0633\u0644\u0627\u0645\u062A \u0647\u0646\u062F\u0633\u06CC", !!cut && cut.fragments === 1 && !cut.errors.length && cut.paths.length === 1 && !selfCrosses(cut.paths[0]), cut?.errors.join(" ") || "\u0627\u0641\u0633\u062A \u0645\u0633\u062A\u0642\u0644\u061B \u0628\u062F\u0648\u0646 \u0686\u0646\u062F\u062A\u06A9\u0647\u200C\u0634\u062F\u0646 \u0648 \u062A\u0642\u0627\u0637\u0639 \u0631\u0648\u06CC \u062E\u0637 \u0628\u0631\u0634.");
    }
  }
  boolean("button-sides", "\u062C\u0627\u062F\u06A9\u0645\u0647 \u0686\u067E / \u062F\u06A9\u0645\u0647 \u0631\u0627\u0633\u062A\u0650 \u067E\u0648\u0634\u0646\u062F\u0647", "\u0633\u0627\u062E\u062A\u0627\u0631", front.marks.some((m2) => m2.type === "buttonhole") && !front.marks.some((m2) => m2.type === "button") && right.marks.some((m2) => m2.type === "button") && !right.marks.some((m2) => m2.type === "buttonhole"), "\u0646\u0627\u0645\u200C\u06AF\u0630\u0627\u0631\u06CC \u0628\u0631 \u0645\u0628\u0646\u0627\u06CC \u0628\u062F\u0646 \u067E\u0648\u0634\u0646\u062F\u0647\u060C \u0646\u0647 \u062C\u0627\u06CC \u0642\u0637\u0639\u0647 \u0631\u0648\u06CC \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631.");
  warn("toile", "\u062A\u0623\u06CC\u06CC\u062F \u062A\u0646\u200C\u062E\u0648\u0631 \u0641\u0642\u0637 \u0628\u0627 \u0645\u062A\u0642\u0627\u0644", "\u0627\u06CC\u0646 \u0645\u0645\u06CC\u0632\u06CC \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u0639\u062F\u062F\u06CC \u0648 \u0647\u0646\u062F\u0633\u06CC \u0631\u0627 \u0645\u06CC\u200C\u0633\u0646\u062C\u062F\u060C \u0646\u0647 \u062A\u0646\u200C\u062E\u0648\u0631\u060C \u0631\u0641\u062A\u0627\u0631 \u067E\u0627\u0631\u0686\u0647 \u06CC\u0627 \u0635\u062D\u062A \u062A\u0645\u0627\u0645 \u0645\u062E\u062A\u0635\u0627\u062A \u0631\u0648\u0634 \u0645\u0648\u0644\u0631. \u067E\u06CC\u0634 \u0627\u0632 \u0628\u0631\u0634 \u067E\u0627\u0631\u0686\u0647 \u0646\u0645\u0648\u0646\u0647\u0654 \u0645\u062A\u0642\u0627\u0644 \u0628\u062F\u0648\u0632\u06CC\u062F.");
  warn("hip-policy", "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0633\u0646\u060C \u0641\u0631\u0636 \u0642\u0627\u0628\u0644\u200C\u0648\u06CC\u0631\u0627\u06CC\u0634", "\u062A\u0646\u0627\u0642\u0636 \u06F8 \u0631\u0648\u06CC \u0646\u0635\u0641 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u06F8 \u0631\u0648\u06CC \u06A9\u0644 \u0627\u0632 \u0645\u0646\u0628\u0639 \u0631\u0633\u0645\u06CC \u062D\u0644 \u0646\u0634\u062F\u061B \u0645\u062B\u0627\u0644 \u0646\u0642\u062F\u0634\u062F\u0647 \u0645\u0631\u0628\u0648\u0637 \u0628\u0647 \u0628\u0644\u0648\u06A9 \u0632\u0646\u0627\u0646\u0647 \u0627\u0633\u062A. \u0647\u062F\u0641 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u06A9\u0644 \u062F\u0648\u0631 \u0635\u0631\u06CC\u062D \u0648 \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0646\u0647 \u062D\u062F\u0627\u0642\u0644 \u0627\u062C\u0628\u0627\u0631\u06CC \u06F1\u06F6.");
  warn("reconstruction", "\u0647\u0646\u062F\u0633\u0647\u0654 \u062D\u0644\u0642\u0647 \u0648 \u062C\u0632\u0626\u06CC\u0627\u062A \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0627\u0633\u062A", "\u0645\u062E\u062A\u0635\u0627\u062A \u06A9\u0627\u0645\u0644 \u0635\u0641\u062D\u0647\u0654 \u06F4\u06F9\u060C \u0628\u0644\u0648\u06A9 \u0634\u06A9\u0645\u200C\u062F\u0627\u0631\u060C \u0628\u0627\u0632\u062A\u0627\u0628 \u06A9\u0627\u0645\u0644 \u06CC\u0642\u0647\u0654 \u0633\u062C\u0627\u0641 \u0648 \u0641\u0631\u0645 \u067E\u0644\u0627\u06A9\u062A \u0628\u0631\u062C\u06CC \u0648 \u0627\u0641\u0632\u0648\u0646\u0647\u0654 \u062A\u0639\u0627\u062F\u0644 \u0642\u062F \u062C\u0644\u0648 \u062F\u0631 \u0645\u0646\u0628\u0639 \u0639\u0645\u0648\u0645\u06CC \u062A\u0623\u06CC\u06CC\u062F \u0646\u0634\u062F\u0647\u200C\u0627\u0646\u062F. \u0627\u06CC\u0646 \u0645\u0648\u0627\u0631\u062F \u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC \u0647\u0633\u062A\u0646\u062F.");
  if (fit !== "slim") warn("cap-method", "\u0627\u0631\u062A\u0641\u0627\u0639 \u062A\u0627\u062C \u0627\u06CC\u0646 \u0641\u0631\u0645\u060C \u0641\u0631\u0636 \u0645\u0647\u0646\u062F\u0633\u06CC", "\u0641\u0631\u0645\u0648\u0644 Ac/3\u22126 \u0641\u0642\u0637 \u0628\u0631\u0627\u06CC \u062A\u062E\u062A \u062C\u0630\u0628 \u062F\u0631 \u0633\u0646\u062F \u0622\u0645\u062F\u0647\u061B \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0641\u0631\u0645 \u06A9\u0633\u0631 \u0642\u0627\u0628\u0644\u200C\u0648\u06CC\u0631\u0627\u06CC\u0634 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0627\u0646\u062A\u0633\u0627\u0628 \u0631\u0633\u0645\u06CC \u0628\u0647 \u0645\u0648\u0644\u0631 \u0646\u062F\u0627\u0631\u062F.");
  if (draft.refs.figure === "belly") warn("belly-block", "\u0627\u0646\u062F\u0627\u0645 \u0634\u06A9\u0645\u200C\u062F\u0627\u0631: \u067E\u0631\u0648 \u0627\u0644\u0632\u0627\u0645\u06CC", "\u062A\u0648\u0632\u06CC\u0639 \u062B\u0627\u0628\u062A \u0639\u0631\u0636 \u0628\u0647 \u062C\u0644\u0648 \u0628\u0627 \u062D\u0641\u0638 \u0637\u0648\u0644 \u067E\u0647\u0644\u0648 \u067E\u06CC\u0627\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A\u060C \u0646\u0647 \u0628\u0644\u0648\u06A9 \u0631\u0633\u0645\u06CC \u0634\u06A9\u0645\u200C\u062F\u0627\u0631 \u0645\u0648\u0644\u0631. \u062A\u0639\u0627\u062F\u0644 \u0642\u062F \u062C\u0644\u0648 \u0631\u0627 \u0631\u0648\u06CC \u0645\u062A\u0642\u0627\u0644 \u0627\u0635\u0644\u0627\u062D \u06A9\u0646\u06CC\u062F.");
  const passed = rows.filter((r) => r.level === "ok").length, failed = rows.filter((r) => r.level === "bad").length, warnings = rows.filter((r) => r.level === "warn").length;
  return { rows, passed, failed, warnings, canExport: failed === 0, measurements };
}
function assertExportable(report) {
  if (!report.canExport) throw new Error(`\u062E\u0631\u0648\u062C\u06CC \u0645\u0633\u062F\u0648\u062F \u0627\u0633\u062A: ${report.rows.filter((r) => r.level === "bad").map((r) => r.label).join("\u060C ")}`);
}

// olgoo/shirt-mueller/src/export/guard.ts
function guardExport(draft, scene, supplied) {
  assertExportable(supplied);
  const cuts = allCutLines(draft.pieces, draft.project), current = auditDraft(draft, cuts);
  assertExportable(current);
  const expected = buildScene(draft, cuts);
  if (JSON.stringify(expected.local) !== JSON.stringify(scene.local) || JSON.stringify(expected.placed) !== JSON.stringify(scene.placed)) throw new Error("\u0635\u062D\u0646\u0647\u0654 \u062E\u0631\u0648\u062C\u06CC \u0628\u0627 \u0647\u0646\u062F\u0633\u0647\u0654 \u0645\u0645\u06CC\u0632\u06CC\u200C\u0634\u062F\u0647 \u06CC\u06A9\u0633\u0627\u0646 \u0646\u06CC\u0633\u062A\u061B \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0644\u06AF\u0648 \u0631\u0627 \u0628\u0633\u0627\u0632\u06CC\u062F.");
  return current;
}

// olgoo/shirt-mueller/src/export/pdf-base.ts
var INK = "#253d3d";
var K = 72 / 25.4;
var n = (v) => String(Math.round(v * 1e3) / 1e3);
var PdfCanvas = class {
  constructor() {
    this.out = [];
  }
  raw(s) {
    this.out.push(s);
  }
  rgb(hex, op) {
    const v = [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255));
    this.out.push(`${v.join(" ")} ${op}`);
  }
  stroke(hex, w, dash) {
    this.rgb(hex, "RG");
    this.out.push(`${n(w)} w [${dash ? dash.join(" ") : ""}] 0 d`);
  }
  fill(hex) {
    this.rgb(hex, "rg");
  }
  line(x0, y0, x1, y1) {
    this.out.push(`${n(x0)} ${n(y0)} m ${n(x1)} ${n(y1)} l S`);
  }
  rect(x, y, w, h, op = "S") {
    this.out.push(`${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${op}`);
  }
  segs(segs) {
    let lx = NaN;
    let ly = NaN;
    for (const s of segs) {
      if (!(Math.abs(s.a.x - lx) < 1e-6 && Math.abs(s.a.y - ly) < 1e-6)) this.out.push(`${n(s.a.x)} ${n(s.a.y)} m`);
      this.out.push(
        s.k === "L" ? `${n(s.b.x)} ${n(s.b.y)} l` : `${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)} c`
      );
      lx = s.b.x;
      ly = s.b.y;
    }
    this.out.push("S");
  }
  text(x, y, txt, size, align = "r", color = INK, rot = 0, bold = false) {
    const s = shape(txt);
    const k = size / 1e3;
    const x0 = Math.round(align === "l" ? 0 : align === "r" ? -s.w : -s.w / 2);
    const r = rot * Math.PI / 180;
    const c = k * Math.cos(r);
    const q = k * Math.sin(r);
    const e = (v) => String(Math.round(v * 1e6) / 1e6);
    this.out.push(`q ${e(c)} ${e(q)} ${e(-q)} ${e(c)} ${n(x)} ${n(y)} cm`);
    this.fill(color);
    if (bold) this.stroke(color, 35);
    const i = Math.round;
    for (const g of s.glyphs) {
      const ox = g.x + x0;
      let cx = 0;
      let cy = 0;
      for (const m of parseD(g.d)) {
        const a = m.a;
        if (m.c === "M" || m.c === "L") {
          this.out.push(`${a[0] + ox} ${a[1]} ${m.c === "M" ? "m" : "l"}`);
          [cx, cy] = a;
        } else if (m.c === "Q") {
          const [qx, qy, ex, ey] = a;
          this.out.push(
            `${i(cx + 2 / 3 * (qx - cx)) + ox} ${i(cy + 2 / 3 * (qy - cy))} ${i(ex + 2 / 3 * (qx - ex)) + ox} ${i(ey + 2 / 3 * (qy - ey))} ${ex + ox} ${ey} c`
          );
          cx = ex;
          cy = ey;
        } else if (m.c === "C") {
          this.out.push(`${a[0] + ox} ${a[1]} ${a[2] + ox} ${a[3]} ${a[4] + ox} ${a[5]} c`);
          cx = a[4];
          cy = a[5];
        } else this.out.push("h");
      }
      this.out.push(bold ? "B" : "f");
    }
    this.out.push("Q");
  }
  toString() {
    return this.out.join("\n");
  }
};
var enc = new TextEncoder();
async function deflate(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}
var PdfFile = class {
  constructor() {
    this.objs = [];
  }
  reserve() {
    this.objs.push(null);
    return this.objs.length;
  }
  set(id, body) {
    this.objs[id - 1] = [enc.encode(body)];
  }
  async stream(id, dict, content) {
    const rawBytes = enc.encode(content);
    const z = await deflate(rawBytes);
    const data = z ?? rawBytes;
    this.objs[id - 1] = [
      enc.encode(`<< ${dict} /Length ${data.length}${z ? " /Filter /FlateDecode" : ""} >>
stream
`),
      data,
      enc.encode("\nendstream")
    ];
  }
  build(root, info) {
    const parts = [enc.encode("%PDF-1.5\n%\xE2\xE3\n")];
    let pos = parts[0].length;
    const offs = [];
    const push = (b) => {
      parts.push(b);
      pos += b.length;
    };
    this.objs.forEach((o, i) => {
      offs.push(pos);
      push(enc.encode(`${i + 1} 0 obj
`));
      (o ?? [enc.encode("null")]).forEach(push);
      push(enc.encode("\nendobj\n"));
    });
    const xref = pos;
    push(enc.encode(
      `xref
0 ${this.objs.length + 1}
0000000000 65535 f 
${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n 
`).join("")}trailer
<< /Size ${this.objs.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>
startxref
${xref}
%%EOF
`
    ));
    const out = new Uint8Array(pos);
    let p = 0;
    for (const b of parts) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
};
var utf16 = (s) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

// olgoo/shirt-mueller/src/export/pdf.ts
function fitText(text, maxWidth, size) {
  let value = text, font = size;
  while (shape(value).w * font / 1e3 > maxWidth && font > 2.4) font -= 0.1;
  while (shape(value).w * font / 1e3 > maxWidth && value.length > 4) value = value.slice(0, -4) + "...";
  return { text: value, size: font };
}
var DEFAULT_PRINT = { paper: "A4", overlap: 10, margin: 10, guides: false };
function paperSize(paper) {
  if (paper === "A4") return [210, 297];
  if (paper === "A3") return [297, 420];
  if (!Number.isFinite(paper.w) || !Number.isFinite(paper.h) || Math.min(paper.w, paper.h) < 148 || Math.max(paper.w, paper.h) < 210 || Math.max(paper.w, paper.h) > 5e3) throw new Error("\u06A9\u0627\u063A\u0630 \u062F\u0644\u062E\u0648\u0627\u0647 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F1\u06F4\u06F8\xD7\u06F2\u06F1\u06F0 \u0648 \u062D\u062F\u0627\u06A9\u062B\u0631 \u06F5\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0628\u0627\u0634\u062F");
  return [paper.w, paper.h];
}
function printLayers(settings) {
  return settings.guides ? [...PRINT_LAYERS, "guides"] : [...PRINT_LAYERS];
}
function planTiles(scene, selected, settings) {
  const [pw, ph] = paperSize(settings.paper), { margin, overlap } = settings;
  if (!Number.isFinite(margin) || margin < 5 || margin > 20 || !Number.isFinite(overlap) || overlap < 0 || overlap > 30) throw new Error("\u062D\u0627\u0634\u06CC\u0647 \u06CC\u0627 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A");
  const usableW = pw - 2 * margin, usableH = ph - 2 * margin - 22;
  if (usableW <= overlap + 10 || usableH <= overlap + 10) throw new Error("\u0646\u0627\u062D\u06CC\u0647\u0654 \u0686\u0627\u067E \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u06A9\u0627\u0641\u06CC \u0646\u06CC\u0633\u062A");
  let page = 3;
  const layers = new Set(printLayers(settings));
  const plans = selected.map((piece) => {
    if (!scene.local[piece]) throw new Error("\u0642\u0637\u0639\u0647\u0654 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F");
    const raw = itemsBox(scene.local[piece], layers), box = { x0: raw.x0 * 10 - 1, y0: raw.y0 * 10 - 1, x1: raw.x1 * 10 + 1, y1: raw.y1 * 10 + 1 };
    const cols = Math.max(1, Math.ceil((box.x1 - box.x0 - overlap) / (usableW - overlap))), rows = Math.max(1, Math.ceil((box.y1 - box.y0 - overlap) / (usableH - overlap)));
    const tiles = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) tiles.push({ page: page++, row, col, ox: box.x0 + col * (usableW - overlap), oy: box.y0 + row * (usableH - overlap) });
    return { piece, box, cols, rows, pw, ph, usableW, usableH, tiles };
  });
  if (page > 402) throw new Error("\u062A\u0639\u062F\u0627\u062F \u0628\u0631\u06AF\u200C\u0647\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u06F4\u06F0\u06F0 \u0627\u0633\u062A\u061B \u06A9\u0627\u063A\u0630 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u06CC\u0627 \u0642\u0637\u0639\u0627\u062A \u06A9\u0645\u062A\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F");
  return plans;
}
function drawItems(c, items, layers) {
  for (const item of items) {
    if (!layers.has(item.layer)) continue;
    const style = STYLES[item.layer];
    c.raw(`/Layer_${item.layer} BMC`);
    if (item.kind === "path") {
      c.stroke(style.color, style.width * 10, style.dash ? style.dash.split(" ").map(Number).map((n2) => n2 * 10) : void 0);
      c.segs(item.segs.map((s) => mapSeg(s, (p) => pt(p.x * 10, p.y * 10))));
    } else c.text(item.p.x * 10, item.p.y * 10, item.text, item.size * 10, item.align ?? "c", style.color);
    c.raw("EMC");
  }
}
async function exportPdf(draft, scene, audit, selected, settings) {
  guardExport(draft, scene, audit);
  if (!selected.length) throw new Error("\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0642\u0637\u0639\u0647 \u0631\u0627 \u0628\u0631\u0627\u06CC \u0686\u0627\u067E \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F");
  const plans = planTiles(scene, selected, settings), [pw, ph] = paperSize(settings.paper), layers = new Set(printLayers(settings));
  const f = new PdfFile(), catalog = f.reserve(), pages = f.reserve(), info = f.reserve(), pageIds = [];
  const forms = /* @__PURE__ */ new Map();
  for (const plan of plans) {
    const id = f.reserve(), c = new PdfCanvas();
    drawItems(c, scene.local[plan.piece], layers);
    await f.stream(id, `/Type /XObject /Subtype /Form /FormType 1 /BBox [${plan.box.x0} ${plan.box.y0} ${plan.box.x1} ${plan.box.y1}] /Resources << >>`, c.toString());
    forms.set(plan.piece, id);
  }
  const addPage = async (c, resources = "") => {
    const page = f.reserve(), content = f.reserve();
    pageIds.push(page);
    await f.stream(content, "", `q
${K} 0 0 ${-K} 0 ${ph * K} cm
${c.toString()}
Q`);
    f.set(page, `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${pw * K} ${ph * K}] /Resources << ${resources} >> /Contents ${content} 0 R >>`);
  };
  const summary = new PdfCanvas(), count = 2 + plans.reduce((n2, p) => n2 + p.tiles.length, 0), project = draft.project;
  summary.text(pw - 12, 12, "\u0627\u064F\u0644\u06AF\u0648 | \u06A9\u0627\u0631\u06AF\u0627\u0647 \u067E\u06CC\u0631\u0627\u0647\u0646 \u0645\u0631\u062F\u0627\u0646\u0647", 5, "r", "#294c4d", 0, true);
  const summaryName = fitText(project.name, pw - 24, 3.6);
  summary.text(pw - 12, 21, summaryName.text, summaryName.size, "r");
  summary.text(pw - 12, 29, `\u062C\u062F\u0648\u0644 ${project.table} \xB7 \u0633\u0627\u06CC\u0632 ${fa(project.size, 0)} \xB7 \u0645\u0642\u06CC\u0627\u0633 \u06F1:\u06F1`, 3, "r");
  summary.stroke("#294c4d", 0.35);
  summary.raw("/CalibrationSquare BMC");
  summary.rect(20, 36, 100, 100);
  summary.raw("EMC");
  summary.text(70, 83, "\u06F1\u06F0\u06F0 \xD7 \u06F1\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631", 4, "c");
  summary.text(70, 91, "\u0647\u0631 \u062F\u0648 \u0636\u0644\u0639 \u0631\u0627 \u0628\u0627 \u062E\u0637\u200C\u06A9\u0634 \u0628\u0633\u0646\u062C\u06CC\u062F", 2.8, "c");
  summary.text(pw - 12, ph - 5, "\u0686\u0627\u067E \u06F1\u06F0\u06F0\u066A\u060C \u0628\u062F\u0648\u0646 \u062A\u0646\u0638\u06CC\u0645 \u0628\u0627 \u0635\u0641\u062D\u0647", 2.8, "r");
  summary.raw(`%OLGOO_MANIFEST ${JSON.stringify({ version: 1, pieces: selected, pages: count, table: project.table, tableSource: project.table === "A" ? "\u0633\u0646\u062F \u067E\u06CC\u0648\u0633\u062A: Fundamentals Menswear (A)" : "\u0633\u0646\u062F \u067E\u06CC\u0648\u0633\u062A: Standard Sizes for Menswear Muller (B)", fit: project.fit, scale: K, inputs: { m: project.m, p: project.p, provenance: project.provenance, seamEnabled: project.seamEnabled, pocketEnabled: project.pocketEnabled } })}`);
  await addPage(summary);
  const instructions = new PdfCanvas();
  instructions.text(pw - 12, 17, "\u0634\u0646\u0627\u0633\u0646\u0627\u0645\u0647 \u0648 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0645\u0648\u0646\u062A\u0627\u0698", 4.8, "r", "#294c4d", 0, true);
  const lines = [
    `${project.name} \xB7 \u062C\u062F\u0648\u0644 ${project.table} \xB7 \u0633\u0627\u06CC\u0632 ${fa(project.size, 0)} \xB7 ${FITS.find((f2) => f2.id === project.fit).label}`,
    `\u0628\u062F\u0646: \u0633\u06CC\u0646\u0647 ${fa(project.m.chest)} \xB7 \u06A9\u0645\u0631 ${fa(project.m.waist)} \xB7 \u0628\u0627\u0633\u0646 ${fa(project.m.hip)} \xB7 \u06AF\u0631\u062F\u0646 ${fa(project.m.neck_girth)}`,
    `\u062F\u0648\u0631 \u062A\u0645\u0627\u0645\u200C\u0634\u062F\u0647: \u0633\u06CC\u0646\u0647 ${fa(audit.measurements.chest)} \xB7 \u06A9\u0645\u0631 ${fa(audit.measurements.waist)} \xB7 \u0628\u0627\u0633\u0646 ${fa(audit.measurements.hip)}`,
    `\u0628\u0631\u06AF\u200C\u0647\u0627: ${fa(count, 0)} \xB7 \u0642\u0637\u0639\u0627\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u06CC: ${fa(selected.length, 0)} \xB7 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC: ${fa(settings.overlap)} mm`,
    "\u0647\u0631 \u0642\u0637\u0639\u0647 \u0627\u0632 \u06CC\u06A9 \u0634\u0628\u06A9\u0647\u0654 \u0645\u0633\u062A\u0642\u0644 \u0686\u0627\u067E \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0647\u06CC\u0686 \u0628\u0631\u06AF \u062E\u0627\u0644\u06CC \u062D\u0630\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.",
    "\u0631\u062F\u06CC\u0641 R \u0648 \u0633\u062A\u0648\u0646 C \u0631\u0627 \u0628\u0647\u200C\u062A\u0631\u062A\u06CC\u0628 \u0634\u0646\u0627\u0633\u0646\u0627\u0645\u0647\u0654 \u0628\u0631\u06AF\u200C\u0647\u0627 \u06A9\u0646\u0627\u0631 \u0647\u0645 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F.",
    "\u062E\u0637 \u062F\u0648\u062E\u062A\u060C \u062E\u0637 \u0628\u0631\u0634 \u0648 \u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647 \u0645\u0633\u062A\u0642\u0644\u200C\u0627\u0646\u062F\u061B \u0631\u0648\u06CC \u062F\u0648\u0644\u0627 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u0635\u0641\u0631 \u0627\u0633\u062A.",
    `\u06A9\u0646\u062A\u0631\u0644 \u0647\u0646\u062F\u0633\u06CC: ${fa(audit.passed, 0)} \u0633\u0627\u0632\u06AF\u0627\u0631\u061B ${fa(audit.warnings, 0)} \u0647\u0634\u062F\u0627\u0631 \u0631\u0648\u0634.`,
    "\u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u0633\u062A\u060C \u0646\u0647 \u062A\u0623\u06CC\u06CC\u062F \u06A9\u0627\u0645\u0644 \u0628\u0644\u0648\u06A9 \u0631\u0633\u0645\u06CC \u0645\u0648\u0644\u0631.",
    "\u062D\u0644\u0642\u0647\u060C \u0641\u0631\u0645 \u06A9\u0627\u067E\u060C \u0633\u062C\u0627\u0641 \u0648 \u067E\u0644\u0627\u06A9\u062A \u0628\u0627\u06CC\u062F \u062F\u0631 \u067E\u0631\u0648 \u0648 \u0646\u0645\u0648\u0646\u0647\u0654 \u062F\u0648\u062E\u062A \u0628\u0631\u0631\u0633\u06CC \u0634\u0648\u0646\u062F.",
    "\u067E\u06CC\u0634 \u0627\u0632 \u0628\u0631\u0634 \u067E\u0627\u0631\u0686\u0647\u060C \u062D\u062A\u0645\u0627\u064B \u0646\u0645\u0648\u0646\u0647\u0654 \u0645\u062A\u0642\u0627\u0644 \u0628\u062F\u0648\u0632\u06CC\u062F."
  ];
  lines.forEach((text, i) => {
    const fitted = fitText(text, pw - 24, i === lines.length - 1 ? 3.7 : 2.8);
    instructions.text(pw - 12, 32 + i * 10, fitted.text, fitted.size, "r", i === lines.length - 1 ? "#a35d39" : "#62735b");
  });
  await addPage(instructions);
  for (const plan of plans) {
    const piece = draft.pieces.find((p) => p.id === plan.piece);
    for (const tile of plan.tiles) {
      const c = new PdfCanvas(), top = settings.margin + 12, left = settings.margin;
      c.raw(`%OLGOO_TILE ${JSON.stringify({ piece: piece.id, page: tile.page, row: tile.row, col: tile.col, ox: tile.ox, oy: tile.oy, width: plan.usableW, height: plan.usableH, overlap: settings.overlap })}`);
      const header = fitText(`${project.name}  |  ${piece.code} ${piece.name}`, pw - 2 * settings.margin - 38, 3.4);
      c.text(pw - settings.margin, settings.margin - 1, header.text, header.size, "r");
      c.text(settings.margin, settings.margin - 1, `A${tile.row + 1} \xB7 ${tile.col + 1}  /  ${tile.page}`, 3.2, "l");
      c.raw("q");
      c.rect(left, top, plan.usableW, plan.usableH, "W n");
      c.raw(`1 0 0 1 ${left - tile.ox} ${top - tile.oy} cm
/P Do
Q`);
      c.stroke("#a7b7ad", 0.15, [2, 1]);
      c.rect(left, top, plan.usableW, plan.usableH);
      if (settings.overlap > 0) {
        c.line(left + plan.usableW - settings.overlap, top, left + plan.usableW - settings.overlap, top + plan.usableH);
        c.line(left, top + plan.usableH - settings.overlap, left + plan.usableW, top + plan.usableH - settings.overlap);
      }
      c.stroke("#294c4d", 0.25);
      for (const [x, y] of [[left, top], [left + plan.usableW, top], [left, top + plan.usableH], [left + plan.usableW, top + plan.usableH]]) {
        c.line(x - 2, y, x + 2, y);
        c.line(x, y - 2, x, y + 2);
      }
      const footer = ph - settings.margin + 1;
      c.text(pw - settings.margin, footer, `\u062C\u062F\u0648\u0644 ${project.table} \xB7 \u0633\u0627\u06CC\u0632 ${fa(project.size, 0)} \xB7 \u0628\u0631\u0634 ${fa(piece.cut, 0)}${piece.fold ? " \u0631\u0648\u06CC \u062F\u0648\u0644\u0627" : piece.mirrored ? " \u0642\u0631\u06CC\u0646\u0647" : ""} \xB7 \u0644\u0627\u06CC\u06CC ${fa(piece.interfacing, 0)}`, 2.8, "r");
      c.text(settings.margin, footer, `1:1 \xB7 ${tile.page}/${count} \xB7 R${tile.row + 1}C${tile.col + 1} \xB7 ${piece.code}`, 2.8, "l");
      c.text(pw / 2, footer + 4, "\u0628\u062F\u0648\u0646 \u062A\u063A\u06CC\u06CC\u0631 \u0645\u0642\u06CC\u0627\u0633 \u0686\u0627\u067E \u06A9\u0646\u06CC\u062F \xB7 \u0645\u062A\u0642\u0627\u0644 \u0627\u0644\u0632\u0627\u0645\u06CC", 2.5, "c");
      await addPage(c, `/XObject << /P ${forms.get(piece.id)} 0 R >>`);
    }
  }
  f.set(pages, `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((p) => `${p} 0 R`).join(" ")}] >>`);
  f.set(catalog, `<< /Type /Catalog /Pages ${pages} 0 R /ViewerPreferences << /PrintScaling /None >> >>`);
  f.set(info, `<< /Title ${utf16(project.name)} /Creator (Olgoo Shirt Mueller) /Subject ${utf16(`\u062C\u062F\u0648\u0644 ${project.table}\u061B ${project.fit}\u061B \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0645\u062A\u0642\u0627\u0644`)} /Keywords (1:1, net-pattern, toile-required) >>`);
  return f.build(catalog, info);
}

// olgoo/shirt-mueller/src/export/svg.ts
var xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function itemSvg(item) {
  const style = STYLES[item.layer];
  if (item.kind === "path") return `<path data-layer="${item.layer}" d="${svgPath(item.segs, item.closed)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""}/>`;
  const s = shape(item.text), scale = item.size / 1e3, start = item.align === "l" ? 0 : item.align === "r" ? -s.w : -s.w / 2;
  return `<g aria-label="${xml(item.text)}" fill="${style.color}" transform="translate(${item.p.x} ${item.p.y}) scale(${scale})">${s.glyphs.map((g) => `<path transform="translate(${g.x + start} 0)" d="${g.d}"/>`).join("")}</g>`;
}
function exportSvg(draft, scene, audit, selected, layers = PRINT_LAYERS) {
  guardExport(draft, scene, audit);
  if (!layers.includes("net") || !layers.includes("marks") || draft.project.seamEnabled && !layers.includes("seam")) throw new Error("\u0644\u0627\u06CC\u0647\u200C\u0647\u0627\u06CC \u0627\u062C\u0628\u0627\u0631\u06CC \u062E\u0637 \u062F\u0648\u062E\u062A\u060C \u0646\u0634\u0627\u0646\u0647\u200C\u0647\u0627 \u0648 \u062E\u0637 \u0628\u0631\u0634 \u0631\u0627 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u0627\u0632 \u062E\u0631\u0648\u062C\u06CC \u062D\u0630\u0641 \u06A9\u0631\u062F");
  if (!selected.length || selected.some((id) => !scene.local[id])) throw new Error("\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0642\u0637\u0639\u0647\u0654 \u0645\u0639\u062A\u0628\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F");
  const set = new Set(layers), { box: b } = scene, x = b.x0 - 3, y = b.y0 - 3, w = b.x1 - x + 3, h = b.y1 - y + 21;
  const items = scene.placed.filter((p) => selected.includes(p.piece.id)).flatMap((p) => p.items).filter((it) => set.has(it.layer));
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${w * 10}mm" height="${h * 10}mm" viewBox="${x} ${y} ${w} ${h}" lang="fa"><title>${xml(draft.project.name)} \xB7 1:1</title><metadata>${xml(JSON.stringify({ project: draft.project, selected, scale: "1cm=10mm", limitations: audit.rows.filter((r) => r.level === "warn").map((r) => r.note) }))}</metadata><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white"/>${items.map(itemSvg).join("")}<rect id="calibration-100mm" x="${x + 4}" y="${b.y1 + 5}" width="10" height="10" fill="none" stroke="#294c4d" stroke-width="0.035"/><text x="${x + 4}" y="${b.y1 + 17}" font-family="sans-serif" font-size="0.45">100 \xD7 100 mm \xB7 Print 100% \xB7 Toile required</text></svg>`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ALL_LAYERS,
  DEFAULT_PRINT,
  EVIDENCE_LABEL,
  FITS,
  FORMULA_ROWS,
  LAYERS,
  MEASURE_FIELDS,
  PARAM_FIELDS,
  PIECE_DEFINITIONS,
  PRINT_LAYERS,
  SIZES,
  SOURCES,
  STYLES,
  allCutLines,
  assertExportable,
  auditDraft,
  baseProvenance,
  buildScene,
  changeFit,
  changeSize,
  createProject,
  cutLine,
  draftShirt,
  exportPdf,
  exportSvg,
  fa,
  figureType,
  fitParameters,
  itemsBox,
  paperSize,
  planTiles,
  pointInside,
  printLayers,
  rawWidths,
  sectionWidth,
  selfCrosses,
  standardMeasures,
  svgPath,
  textBox,
  validateProject,
  xml
});
