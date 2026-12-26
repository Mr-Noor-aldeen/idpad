/* Making every value in a column the same length: padding with zeros, or cutting to fit. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PAD = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });

    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== '');
    });
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  function clean(value, options) {
    var text = String(value == null ? '' : value);
    if (options.digitsOnly) text = text.replace(/\D/g, '');
    else if (options.stripSpaces) text = text.replace(/\s+/g, '');
    return text;
  }

  // The heart of it: one value in, one value of exactly `length` characters out (or shorter, if it cannot be).
  function fit(value, options) {
    options = options || {};
    var length = Number(options.length);
    if (!length || length < 1) length = 0;
    var padWith = options.padWith === undefined || options.padWith === '' ? '0' : String(options.padWith).charAt(0);
    var text = clean(value, options);
    if (!length) return { text: text, changed: false, tooLong: false, tooShort: false };

    var mode = options.mode || 'pad';
    var original = text;

    if (mode === 'pad' || mode === 'both') {
      if (text.length < length) {
        var padding = '';
        while (padding.length < length - text.length) padding += padWith;
        padding = padding.slice(0, length - text.length);
        text = options.side === 'right' ? text + padding : padding + text;
      }
    }

    if ((mode === 'truncate' || mode === 'both') && text.length > length) {
      // Which end to keep is the question that matters: an account number usually keeps its tail.
      // Default keeps the tail: an account or invoice number carries its meaning at the end.
      text = options.truncateFrom === 'end' ? text.slice(0, length) : text.slice(text.length - length);
    }

    return { text: text, changed: text !== original, tooLong: original.length > length, tooShort: original.length < length };
  }

  function fitValue(value, options) {
    var result = fit(value, options);
    return result.text;
  }

  function fitRows(rows, options) {
    options = options || {};
    var head = headerNames(rows);
    var columns = options.columns === 'all' || options.columns === undefined
      ? head.map(function (name, index) { return index; })
      : options.columns.map(Number);
    var out = [rows[0] || []];
    var changes = [];

    for (var r = 1; r < rows.length; r++) {
      var source = rows[r];
      var row = source.slice();
      for (var c = 0; c < columns.length; c++) {
        var column = columns[c];
        var before = source[column] == null ? '' : String(source[column]);
        if (before.trim() === '') continue;
        var result = fit(before, options);
        if (!result.changed) continue;
        row[column] = result.text;
        changes.push({
          row: r,
          column: column,
          columnName: head[column],
          before: before,
          after: result.text,
          reason: result.tooLong ? 'cut' : 'padded'
        });
      }
      out.push(row);
    }

    var seen = Object.create(null);
    var rowsChanged = 0;
    changes.forEach(function (change) {
      if (!seen[change.row]) { seen[change.row] = true; rowsChanged++; }
    });

    return { rows: out, changes: changes, count: changes.length, rowsChanged: rowsChanged };
  }

  // Reports the lengths in a column, so a person can see whether padding is even the right fix.
  function lengthProfile(rows, column) {
    var lengths = Object.create(null);
    for (var r = 1; r < rows.length; r++) {
      var value = rows[r][Number(column)];
      var text = String(value == null ? '' : value).trim();
      if (text === '') continue;
      lengths[text.length] = (lengths[text.length] || 0) + 1;
    }
    return Object.keys(lengths).map(function (key) {
      return { length: Number(key), count: lengths[key] };
    }).sort(function (a, b) { return a.length - b.length; });
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    headerNames: headerNames,
    fitValue: fitValue,
    fitRows: fitRows,
    lengthProfile: lengthProfile,
    decodeBytes: decodeBytes
  };
});
