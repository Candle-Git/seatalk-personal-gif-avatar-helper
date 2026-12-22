/*
 * Offline avatar export. An invocation takes ownership of the supplied RGBA
 * ArrayBuffers (including any other views sharing them). Every pixel is opaque.
 * delay is one value or one per frame, in milliseconds. GIF stores ticks
 * of 10 ms. maxBytes is an optional exclusive limit for size retries.
 * A single self-contained classic worker handles each request.
 */
(function () {
  'use strict';

  localStudio.encodeAvatarGif = async function encodeAvatarGif({
    width, height, frames, delay, maxBytes, onProgress, signal
  }) {
    const abortError = () => signal.reason || new DOMException('Export cancelled', 'AbortError');
    if (signal && signal.aborted) throw abortError();
    if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 65535)) {
      throw new RangeError('GIF dimensions must be integers from 1 to 65535');
    }
    if (!Array.isArray(frames) || !frames.length) throw new TypeError('Missing GIF frames');
    if (Array.isArray(delay) && delay.length !== frames.length) throw new RangeError('Expected one delay per frame');
    for (const ms of Array.isArray(delay) ? delay : [delay]) {
      if (!Number.isInteger(ms) || ms < 0 || Math.round(ms / 10) > 65535) {
        throw new RangeError('Invalid frame delay in milliseconds');
      }
    }
    if (maxBytes !== undefined && (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)) {
      throw new RangeError('Invalid GIF size limit');
    }
    const transfers = new Set();
    for (const frame of frames) {
      if (!(frame instanceof Uint8ClampedArray) || frame.length !== width * height * 4) {
        throw new TypeError('Expected full-size RGBA Uint8ClampedArray frames');
      }
      transfers.add(frame.buffer);
    }
    const report = p => { if (onProgress) onProgress(p); };
    report(0);
    if (signal && signal.aborted) throw abortError();

    const source = [gifLibrary.toString(), '\n(', avatarWorker.toString(), ')();'];
    const url = URL.createObjectURL(new Blob(source, { type: 'text/javascript' }));
    let worker, cancel;
    try {
      worker = new Worker(url);
      return await new Promise((resolve, reject) => {
        cancel = () => reject(abortError());
        if (signal) signal.addEventListener('abort', cancel, { once: true });
        worker.onerror = e => reject(new Error(e.message || 'GIF worker failed'));
        worker.onmessageerror = () => reject(new Error('Cannot read GIF worker response'));
        worker.onmessage = ({ data }) => {
          try {
            if (typeof data === 'number') return report(data);
            if (data.error === 'GIF_TOO_LARGE') throw new RangeError(data.error);
            if (data.error) throw new Error(data.error);
            const result = new Blob([data.bytes], { type: 'image/gif' });
            report(1);
            resolve(result);
          } catch (error) { reject(error); }
        };
        worker.postMessage({ width, height, frames, delay, maxBytes }, Array.from(transfers));
      });
    } finally {
      if (signal && cancel) signal.removeEventListener('abort', cancel);
      if (worker) worker.terminate();
      URL.revokeObjectURL(url);
    }
  };

  function avatarWorker() {
    'use strict';
    const { quantize, GIFEncoder } = gifLibrary();

    // Include the actual portrait and a bounded sample of the moving highlights.
    // Sampling only changed pixels keeps small bright details in the palette.
    function buildPalette(pixels) {
      const base = pixels[0];
      const budget = Math.max(1, Math.floor(32768 / pixels.length));
      const samples = new Uint32Array(base.length + (pixels.length - 1) * budget);
      samples.set(base);
      let count = base.length;
      for (let t = 1; t < pixels.length; ++t) {
        const frame = pixels[t];
        let seen = 0, seed = t;
        for (let i = 0; i < frame.length; ++i) {
          if (frame[i] === base[i]) continue;
          // Deterministic reservoir sampling across the entire image.
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const j = seen < budget ? seen : Math.floor(seed / 4294967296 * (seen + 1));
          if (j < budget) samples[count + j] = frame[i];
          ++seen;
        }
        count += Math.min(seen, budget);
      }
      const colors = new Set();
      for (let i = 0; i < count; ++i) {
        colors.add(samples[i]);
        if (colors.size > 255) {
          return quantize(new Uint8Array(samples.buffer.slice(0, count * 4)), 255);
        }
      }
      // Preserve flat artwork exactly, including colors in the same RGB565 bin.
      return Array.from(colors, c => [c & 255, c >>> 8 & 255, c >>> 16 & 255]);
    }

    // A moving portrait can change completely after frame one. Sample every
    // pose equally and cap the quadratic quantizer's work on busy footage.
    function motionPalette(pixels) {
      const budget = Math.min(pixels[0].length, Math.max(1, Math.floor(131072 / pixels.length)));
      const samples = new Uint32Array(budget * pixels.length);
      const colors = new Set(), bins = new Uint8Array(65536);
      let used = 0, count = 0, seed = 53;
      for (const frame of pixels) {
        if (colors.size <= 255) {
          for (const color of frame) {
            colors.add(color);
            if (colors.size > 255) break;
          }
        }
        const stride = frame.length / budget;
        for (let i = 0; i < budget; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const color = frame[Math.floor((i + seed / 4294967296) * stride)];
          samples[count++] = color;
          const key = (color & 248) << 8 | (color >>> 5 & 2016) | (color >>> 19 & 31);
          if (!bins[key]) { bins[key] = 1; ++used; }
        }
      }
      if (colors.size <= 255) return Array.from(colors, c => [c & 255, c >>> 8 & 255, c >>> 16 & 255]);
      return quantize(new Uint8Array(samples.buffer), 255, {format: used > 8192 ? 'rgb444' : 'rgb565'});
    }

    // A stable, shared lookup prevents identical colors from shimmering.
    // For moving inputs preserve exact palette hits, then use a 256 KiB
    // RGB666 table instead of caching millions of distinct RGB values.
    function indexLookup(palette, moving) {
      const cache = new Map();
      const table = moving ? new Uint8Array(1 << 18) : null;
      if (moving) palette.forEach(([r,g,b],i) => cache.set((r | g << 8 | b << 16 | 0xff000000) >>> 0, i + 1));
      return function indexOf(color) {
        const known = cache.get(color);
        if (known !== undefined) return known;
        let r = color & 255, g = color >>> 8 & 255, b = color >>> 16 & 255, key;
        if (table) {
          key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
          if (table[key]) return table[key];
          r = (r & 252) + 1.5; g = (g & 252) + 1.5; b = (b & 252) + 1.5;
        }
        let best = Infinity, index = 0;
        for (let i = 0; i < palette.length; ++i) {
          const rgb = palette[i];
          const dr = r - rgb[0], dg = g - rgb[1], db = b - rgb[2];
          const distance = dr * dr + dg * dg + db * db;
          if (distance < best) {
            best = distance;
            index = i + 1; // Zero is reserved for unchanged pixels.
            if (!distance) break;
          }
        }
        if (table) table[key] = index;
        else cache.set(color, index);
        return index;
      };
    }

    function encode({ width, height, frames, delay, maxBytes }) {
      const pixels = frames.map(frame => frame.byteOffset % 4
        ? new Uint32Array(frame.slice().buffer)
        : new Uint32Array(frame.buffer, frame.byteOffset, width * height));
      const moving = Array.isArray(delay);
      const palette = moving ? motionPalette(pixels) : buildPalette(pixels);
      const indexOf = indexLookup(palette, moving);
      self.postMessage(0.2);
      const gif = GIFEncoder({ initialCapacity: width * height });
      const previous = new Uint8Array(width * height);
      const delta = new Uint8Array(previous.length);
      for (let t = 0; t < pixels.length; ++t) {
        const frame = pixels[t], old = pixels[t - 1];
        let left = width, top = height, right = -1, bottom = -1;
        delta.fill(0);
        for (let i = 0; i < frame.length; ++i) {
          if (old && frame[i] === old[i]) continue;
          const index = indexOf(frame[i]);
          if (index === previous[i]) continue;
          delta[i] = previous[i] = index;
          const x = i % width, y = Math.floor(i / width);
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          bottom = y;
        }
        // A 1x1 transparent no-op preserves the duration of an identical frame.
        if (right < 0) left = top = right = bottom = 0;
        const w = right - left + 1, h = bottom - top + 1;
        if (w !== width || top !== 0) {
          for (let y = 0; y < h; ++y) {
            const start = (top + y) * width + left;
            delta.copyWithin(y * w, start, start + w);
          }
        }
        gif.writeFrame(delta.subarray(0, w * h), w, h, {
          left, top, delay: moving ? delay[t] : delay, repeat: 0, dispose: 1,
          palette: t ? null : [[0, 0, 0], ...palette],
          transparent: t !== 0, transparentIndex: 0
        });
        // Reserve one byte for the trailer and stop before wasting time
        // encoding the rest of a rendition that already exceeds the limit.
        if (maxBytes && gif.bytesView().length + 1 >= maxBytes) throw new RangeError('GIF_TOO_LARGE');
        self.postMessage(0.4 + 0.59 * (t + 1) / pixels.length);
      }
      gif.finish();
      return gif.bytesView();
    }

    self.onmessage = ({ data }) => {
      try {
        const bytes = encode(data);
        self.postMessage({ bytes }, [bytes.buffer]);
      } catch (error) {
        self.postMessage({ error: error.message || String(error) });
      }
    };
  }

  /*
   * gifenc 1.0.3, bundled from npm's dist/gifenc.js with unused exports
   * and palettize helpers omitted. The image descriptor accepts offsets
   * for rectangular deltas. No runtime dependencies or network requests.

The MIT License (MIT)
Copyright (c) 2017 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.

  */
/*
  LZWEncoder.js
  Authors
  Kevin Weiner (original Java version - kweiner@fmsware.com)
  Thibault Imbert (AS3 version - bytearray.org)
  Johan Nordberg (JS version - code@johan-nordberg.com)
  Acknowledgements
  GIFCOMPR.C - GIF Image compression routines
  Lempel-Ziv compression based on 'compress'. GIF modifications by
  David Rowley (mgardi@watdcsu.waterloo.edu)
  GIF Image compression - modified 'compress'
  Based on: compress.c - File compression ala IEEE Computer, June 1984.
  By Authors: Spencer W. Thomas (decvax!harpo!utah-cs!utah-gr!thomas)
  Jim McKie (decvax!mcvax!jim)
  Steve Davies (decvax!vax135!petsd!peora!srd)
  Ken Turkowski (decvax!decwrl!turtlevax!ken)
  James A. Woods (decvax!ihnp4!ames!jaw)
  Joe Orost (decvax!vax135!petsd!joe)
  Matt DesLauriers (@mattdesl - V8/JS optimizations)
  Mathieu Henri (@p01 - JS optimization)
*/
// Modified from:
// https://github.com/mcychan/PnnQuant.js/blob/master/src/pnnquant.js

/* Fast pairwise nearest neighbor based algorithm for multilevel thresholding
Copyright (C) 2004-2019 Mark Tyler and Dmitry Groshev
Copyright (c) 2018-2021 Miller Cy Chan
* error measure; time used is proportional to number of bins squared - WJ */
  function gifLibrary() {
    // src/constants.js
    var constants_default = {
      signature: "GIF",
      version: "89a",
      trailer: 59,
      extensionIntroducer: 33,
      applicationExtensionLabel: 255,
      graphicControlExtensionLabel: 249,
      imageSeparator: 44,
      signatureSize: 3,
      versionSize: 3,
      globalColorTableFlagMask: 128,
      colorResolutionMask: 112,
      sortFlagMask: 8,
      globalColorTableSizeMask: 7,
      applicationIdentifierSize: 8,
      applicationAuthCodeSize: 3,
      disposalMethodMask: 28,
      userInputFlagMask: 2,
      transparentColorFlagMask: 1,
      localColorTableFlagMask: 128,
      interlaceFlagMask: 64,
      idSortFlagMask: 32,
      localColorTableSizeMask: 7
    };

    // src/stream.js
    function createStream(initialCapacity = 256) {
      let cursor = 0;
      let contents = new Uint8Array(initialCapacity);
      return {
        get buffer() {
          return contents.buffer;
        },
        reset() {
          cursor = 0;
        },
        bytesView() {
          return contents.subarray(0, cursor);
        },
        bytes() {
          return contents.slice(0, cursor);
        },
        writeByte(byte) {
          expand(cursor + 1);
          contents[cursor] = byte;
          cursor++;
        },
        writeBytes(data, offset = 0, byteLength = data.length) {
          expand(cursor + byteLength);
          for (let i = 0; i < byteLength; i++) {
            contents[cursor++] = data[i + offset];
          }
        },
        writeBytesView(data, offset = 0, byteLength = data.byteLength) {
          expand(cursor + byteLength);
          contents.set(data.subarray(offset, offset + byteLength), cursor);
          cursor += byteLength;
        }
      };
      function expand(newCapacity) {
        var prevCapacity = contents.length;
        if (prevCapacity >= newCapacity)
          return;
        var CAPACITY_DOUBLING_MAX = 1024 * 1024;
        newCapacity = Math.max(newCapacity, prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2 : 1.125) >>> 0);
        if (prevCapacity != 0)
          newCapacity = Math.max(newCapacity, 256);
        const oldContents = contents;
        contents = new Uint8Array(newCapacity);
        if (cursor > 0)
          contents.set(oldContents.subarray(0, cursor), 0);
      }
    }

    // src/lzwEncode.js
    var BITS = 12;
    var DEFAULT_HSIZE = 5003;
    var MASKS = [
      0,
      1,
      3,
      7,
      15,
      31,
      63,
      127,
      255,
      511,
      1023,
      2047,
      4095,
      8191,
      16383,
      32767,
      65535
    ];
    function lzwEncode(width, height, pixels, colorDepth, outStream = createStream(512), accum = new Uint8Array(256), htab = new Int32Array(DEFAULT_HSIZE), codetab = new Int32Array(DEFAULT_HSIZE)) {
      const hsize = htab.length;
      const initCodeSize = Math.max(2, colorDepth);
      accum.fill(0);
      codetab.fill(0);
      htab.fill(-1);
      let cur_accum = 0;
      let cur_bits = 0;
      const init_bits = initCodeSize + 1;
      const g_init_bits = init_bits;
      let clear_flg = false;
      let n_bits = g_init_bits;
      let maxcode = (1 << n_bits) - 1;
      const ClearCode = 1 << init_bits - 1;
      const EOFCode = ClearCode + 1;
      let free_ent = ClearCode + 2;
      let a_count = 0;
      let ent = pixels[0];
      let hshift = 0;
      for (let fcode = hsize; fcode < 65536; fcode *= 2) {
        ++hshift;
      }
      hshift = 8 - hshift;
      outStream.writeByte(initCodeSize);
      output(ClearCode);
      const length = pixels.length;
      for (let idx = 1; idx < length; idx++) {
        next_block: {
          const c = pixels[idx];
          const fcode = (c << BITS) + ent;
          let i = c << hshift ^ ent;
          if (htab[i] === fcode) {
            ent = codetab[i];
            break next_block;
          }
          const disp = i === 0 ? 1 : hsize - i;
          while (htab[i] >= 0) {
            i -= disp;
            if (i < 0)
              i += hsize;
            if (htab[i] === fcode) {
              ent = codetab[i];
              break next_block;
            }
          }
          output(ent);
          ent = c;
          if (free_ent < 1 << BITS) {
            codetab[i] = free_ent++;
            htab[i] = fcode;
          } else {
            htab.fill(-1);
            free_ent = ClearCode + 2;
            clear_flg = true;
            output(ClearCode);
          }
        }
      }
      output(ent);
      output(EOFCode);
      outStream.writeByte(0);
      return outStream.bytesView();
      function output(code) {
        cur_accum &= MASKS[cur_bits];
        if (cur_bits > 0)
          cur_accum |= code << cur_bits;
        else
          cur_accum = code;
        cur_bits += n_bits;
        while (cur_bits >= 8) {
          accum[a_count++] = cur_accum & 255;
          if (a_count >= 254) {
            outStream.writeByte(a_count);
            outStream.writeBytesView(accum, 0, a_count);
            a_count = 0;
          }
          cur_accum >>= 8;
          cur_bits -= 8;
        }
        if (free_ent > maxcode || clear_flg) {
          if (clear_flg) {
            n_bits = g_init_bits;
            maxcode = (1 << n_bits) - 1;
            clear_flg = false;
          } else {
            ++n_bits;
            maxcode = n_bits === BITS ? 1 << n_bits : (1 << n_bits) - 1;
          }
        }
        if (code == EOFCode) {
          while (cur_bits > 0) {
            accum[a_count++] = cur_accum & 255;
            if (a_count >= 254) {
              outStream.writeByte(a_count);
              outStream.writeBytesView(accum, 0, a_count);
              a_count = 0;
            }
            cur_accum >>= 8;
            cur_bits -= 8;
          }
          if (a_count > 0) {
            outStream.writeByte(a_count);
            outStream.writeBytesView(accum, 0, a_count);
            a_count = 0;
          }
        }
      }
    }
    var lzwEncode_default = lzwEncode;

    // src/rgb-packing.js
    function rgb888_to_rgb565(r, g, b) {
      return r << 8 & 63488 | g << 2 & 992 | b >> 3;
    }
    function rgba8888_to_rgba4444(r, g, b, a) {
      return r >> 4 | g & 240 | (b & 240) << 4 | (a & 240) << 8;
    }
    function rgb888_to_rgb444(r, g, b) {
      return r >> 4 << 8 | g & 240 | b >> 4;
    }

    // src/pnnquant2.js
    function clamp(value, min, max) {
      return value < min ? min : value > max ? max : value;
    }
    function sqr(value) {
      return value * value;
    }
    function find_nn(bins, idx, hasAlpha) {
      var nn = 0;
      var err = 1e100;
      const bin1 = bins[idx];
      const n1 = bin1.cnt;
      const wa = bin1.ac;
      const wr = bin1.rc;
      const wg = bin1.gc;
      const wb = bin1.bc;
      for (var i = bin1.fw; i != 0; i = bins[i].fw) {
        const bin = bins[i];
        const n2 = bin.cnt;
        const nerr2 = n1 * n2 / (n1 + n2);
        if (nerr2 >= err)
          continue;
        var nerr = 0;
        if (hasAlpha) {
          nerr += nerr2 * sqr(bin.ac - wa);
          if (nerr >= err)
            continue;
        }
        nerr += nerr2 * sqr(bin.rc - wr);
        if (nerr >= err)
          continue;
        nerr += nerr2 * sqr(bin.gc - wg);
        if (nerr >= err)
          continue;
        nerr += nerr2 * sqr(bin.bc - wb);
        if (nerr >= err)
          continue;
        err = nerr;
        nn = i;
      }
      bin1.err = err;
      bin1.nn = nn;
    }
    function create_bin() {
      return {
        ac: 0,
        rc: 0,
        gc: 0,
        bc: 0,
        cnt: 0,
        nn: 0,
        fw: 0,
        bk: 0,
        tm: 0,
        mtm: 0,
        err: 0
      };
    }
    function create_bin_list(data, format) {
      const bincount = format === "rgb444" ? 4096 : 65536;
      const bins = new Array(bincount);
      const size = data.length;
      if (format === "rgba4444") {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const a = color >> 24 & 255;
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgba8888_to_rgba4444(r, g, b, a);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.ac += a;
          bin.cnt++;
        }
      } else if (format === "rgb444") {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgb888_to_rgb444(r, g, b);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.cnt++;
        }
      } else {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgb888_to_rgb565(r, g, b);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.cnt++;
        }
      }
      return bins;
    }
    function quantize(rgba, maxColors, opts = {}) {
      const {
        format = "rgb565",
        clearAlpha = true,
        clearAlphaColor = 0,
        clearAlphaThreshold = 0,
        oneBitAlpha = false
      } = opts;
      if (!rgba || !rgba.buffer) {
        throw new Error("quantize() expected RGBA Uint8Array data");
      }
      if (!(rgba instanceof Uint8Array) && !(rgba instanceof Uint8ClampedArray)) {
        throw new Error("quantize() expected RGBA Uint8Array data");
      }
      const data = new Uint32Array(rgba.buffer);
      let useSqrt = opts.useSqrt !== false;
      const hasAlpha = format === "rgba4444";
      const bins = create_bin_list(data, format);
      const bincount = bins.length;
      const bincountMinusOne = bincount - 1;
      const heap = new Uint32Array(bincount + 1);
      var maxbins = 0;
      for (var i = 0; i < bincount; ++i) {
        const bin = bins[i];
        if (bin != null) {
          var d = 1 / bin.cnt;
          if (hasAlpha)
            bin.ac *= d;
          bin.rc *= d;
          bin.gc *= d;
          bin.bc *= d;
          bins[maxbins++] = bin;
        }
      }
      if (sqr(maxColors) / maxbins < 0.022) {
        useSqrt = false;
      }
      var i = 0;
      for (; i < maxbins - 1; ++i) {
        bins[i].fw = i + 1;
        bins[i + 1].bk = i;
        if (useSqrt)
          bins[i].cnt = Math.sqrt(bins[i].cnt);
      }
      if (useSqrt)
        bins[i].cnt = Math.sqrt(bins[i].cnt);
      var h, l, l2;
      for (i = 0; i < maxbins; ++i) {
        find_nn(bins, i, false);
        var err = bins[i].err;
        for (l = ++heap[0]; l > 1; l = l2) {
          l2 = l >> 1;
          if (bins[h = heap[l2]].err <= err)
            break;
          heap[l] = h;
        }
        heap[l] = i;
      }
      var extbins = maxbins - maxColors;
      for (i = 0; i < extbins; ) {
        var tb;
        for (; ; ) {
          var b1 = heap[1];
          tb = bins[b1];
          if (tb.tm >= tb.mtm && bins[tb.nn].mtm <= tb.tm)
            break;
          if (tb.mtm == bincountMinusOne)
            b1 = heap[1] = heap[heap[0]--];
          else {
            find_nn(bins, b1, false);
            tb.tm = i;
          }
          var err = bins[b1].err;
          for (l = 1; (l2 = l + l) <= heap[0]; l = l2) {
            if (l2 < heap[0] && bins[heap[l2]].err > bins[heap[l2 + 1]].err)
              l2++;
            if (err <= bins[h = heap[l2]].err)
              break;
            heap[l] = h;
          }
          heap[l] = b1;
        }
        var nb = bins[tb.nn];
        var n1 = tb.cnt;
        var n2 = nb.cnt;
        var d = 1 / (n1 + n2);
        if (hasAlpha)
          tb.ac = d * (n1 * tb.ac + n2 * nb.ac);
        tb.rc = d * (n1 * tb.rc + n2 * nb.rc);
        tb.gc = d * (n1 * tb.gc + n2 * nb.gc);
        tb.bc = d * (n1 * tb.bc + n2 * nb.bc);
        tb.cnt += nb.cnt;
        tb.mtm = ++i;
        bins[nb.bk].fw = nb.fw;
        bins[nb.fw].bk = nb.bk;
        nb.mtm = bincountMinusOne;
      }
      let palette = [];
      var k = 0;
      for (i = 0; ; ++k) {
        let r = clamp(Math.round(bins[i].rc), 0, 255);
        let g = clamp(Math.round(bins[i].gc), 0, 255);
        let b = clamp(Math.round(bins[i].bc), 0, 255);
        let a = 255;
        if (hasAlpha) {
          a = clamp(Math.round(bins[i].ac), 0, 255);
          if (oneBitAlpha) {
            const threshold = typeof oneBitAlpha === "number" ? oneBitAlpha : 127;
            a = a <= threshold ? 0 : 255;
          }
          if (clearAlpha && a <= clearAlphaThreshold) {
            r = g = b = clearAlphaColor;
            a = 0;
          }
        }
        const color = hasAlpha ? [r, g, b, a] : [r, g, b];
        const exists = existsInPalette(palette, color);
        if (!exists)
          palette.push(color);
        if ((i = bins[i].fw) == 0)
          break;
      }
      return palette;
    }
    function existsInPalette(palette, color) {
      for (let i = 0; i < palette.length; i++) {
        const p = palette[i];
        let matchesRGB = p[0] === color[0] && p[1] === color[1] && p[2] === color[2];
        let matchesAlpha = p.length >= 4 && color.length >= 4 ? p[3] === color[3] : true;
        if (matchesRGB && matchesAlpha)
          return true;
      }
      return false;
    }

    // src/index.js
    function GIFEncoder(opt = {}) {
      const {initialCapacity = 4096, auto = true} = opt;
      const stream = createStream(initialCapacity);
      const HSIZE = 5003;
      const accum = new Uint8Array(256);
      const htab = new Int32Array(HSIZE);
      const codetab = new Int32Array(HSIZE);
      let hasInit = false;
      return {
        reset() {
          stream.reset();
          hasInit = false;
        },
        finish() {
          stream.writeByte(constants_default.trailer);
        },
        bytes() {
          return stream.bytes();
        },
        bytesView() {
          return stream.bytesView();
        },
        get buffer() {
          return stream.buffer;
        },
        get stream() {
          return stream;
        },
        writeHeader,
        writeFrame(index, width, height, opts = {}) {
          const {
            transparent = false,
            transparentIndex = 0,
            delay = 0,
            palette = null,
            repeat = 0,
            colorDepth = 8,
            dispose = -1
          } = opts;
          let first = false;
          if (auto) {
            if (!hasInit) {
              first = true;
              writeHeader();
              hasInit = true;
            }
          } else {
            first = Boolean(opts.first);
          }
          width = Math.max(0, Math.floor(width));
          height = Math.max(0, Math.floor(height));
          if (first) {
            if (!palette) {
              throw new Error("First frame must include a { palette } option");
            }
            encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth);
            encodeColorTable(stream, palette);
            if (repeat >= 0) {
              encodeNetscapeExt(stream, repeat);
            }
          }
          const delayTime = Math.round(delay / 10);
          encodeGraphicControlExt(stream, dispose, delayTime, transparent, transparentIndex);
          const useLocalColorTable = Boolean(palette) && !first;
          encodeImageDescriptor(stream, width, height, useLocalColorTable ? palette : null, opts.left, opts.top);
          if (useLocalColorTable)
            encodeColorTable(stream, palette);
          encodePixels(stream, index, width, height, colorDepth, accum, htab, codetab);
        }
      };
      function writeHeader() {
        writeUTFBytes(stream, "GIF89a");
      }
    }
    function encodeGraphicControlExt(stream, dispose, delay, transparent, transparentIndex) {
      stream.writeByte(33);
      stream.writeByte(249);
      stream.writeByte(4);
      if (transparentIndex < 0) {
        transparentIndex = 0;
        transparent = false;
      }
      var transp, disp;
      if (!transparent) {
        transp = 0;
        disp = 0;
      } else {
        transp = 1;
        disp = 2;
      }
      if (dispose >= 0) {
        disp = dispose & 7;
      }
      disp <<= 2;
      const userInput = 0;
      stream.writeByte(0 | disp | userInput | transp);
      writeUInt16(stream, delay);
      stream.writeByte(transparentIndex || 0);
      stream.writeByte(0);
    }
    function encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth = 8) {
      const globalColorTableFlag = 1;
      const sortFlag = 0;
      const globalColorTableSize = colorTableSize(palette.length) - 1;
      const fields = globalColorTableFlag << 7 | colorDepth - 1 << 4 | sortFlag << 3 | globalColorTableSize;
      const backgroundColorIndex = 0;
      const pixelAspectRatio = 0;
      writeUInt16(stream, width);
      writeUInt16(stream, height);
      stream.writeBytes([fields, backgroundColorIndex, pixelAspectRatio]);
    }
    function encodeNetscapeExt(stream, repeat) {
      stream.writeByte(33);
      stream.writeByte(255);
      stream.writeByte(11);
      writeUTFBytes(stream, "NETSCAPE2.0");
      stream.writeByte(3);
      stream.writeByte(1);
      writeUInt16(stream, repeat);
      stream.writeByte(0);
    }
    function encodeColorTable(stream, palette) {
      const colorTableLength = 1 << colorTableSize(palette.length);
      for (let i = 0; i < colorTableLength; i++) {
        let color = [0, 0, 0];
        if (i < palette.length) {
          color = palette[i];
        }
        stream.writeByte(color[0]);
        stream.writeByte(color[1]);
        stream.writeByte(color[2]);
      }
    }
    function encodeImageDescriptor(stream, width, height, localPalette, left = 0, top = 0) {
      stream.writeByte(44);
      writeUInt16(stream, left);
      writeUInt16(stream, top);
      writeUInt16(stream, width);
      writeUInt16(stream, height);
      if (localPalette) {
        const interlace = 0;
        const sorted = 0;
        const palSize = colorTableSize(localPalette.length) - 1;
        stream.writeByte(128 | interlace | sorted | 0 | palSize);
      } else {
        stream.writeByte(0);
      }
    }
    function encodePixels(stream, index, width, height, colorDepth = 8, accum, htab, codetab) {
      lzwEncode_default(width, height, index, colorDepth, stream, accum, htab, codetab);
    }
    function writeUInt16(stream, short) {
      stream.writeByte(short & 255);
      stream.writeByte(short >> 8 & 255);
    }
    function writeUTFBytes(stream, text) {
      for (var i = 0; i < text.length; i++) {
        stream.writeByte(text.charCodeAt(i));
      }
    }
    function colorTableSize(length) {
      return Math.max(Math.ceil(Math.log2(length)), 1);
    }
    return { GIFEncoder, quantize };
  }
})();
