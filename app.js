(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'id,sku,name',
    '42,A-7,Ana Ruiz',
    '7,A-1234,Ben Carter',
    '000123,A-9,Cara Diaz'
  ].join('\n');

  var state = { rows: null, output: null, fileName: 'data.csv' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function options() {
    return {
      columns: $('column').value === 'all' ? 'all' : [Number($('column').value)],
      length: Number($('length').value) || 0,
      padWith: $('pad-with').value || '0',
      side: $('side').value,
      mode: $('mode').value,
      truncateFrom: $('truncate-from').value,
      digitsOnly: $('digits-only').checked,
      stripSpaces: $('strip-spaces').checked
    };
  }

  function buildControls() {
    var head = PAD.headerNames(state.rows);
    var select = $('column');
    select.innerHTML = '';
    var all = document.createElement('option');
    all.value = 'all';
    all.textContent = 'Every column';
    select.appendChild(all);
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      select.appendChild(option);
    });
    select.value = '0';
    updateProfile();
  }

  function updateProfile() {
    if (!state.rows) return;
    var column = $('column').value;
    if (column === 'all') { $('profile').textContent = ''; return; }
    var profile = PAD.lengthProfile(state.rows, Number(column));
    if (!profile.length) { $('profile').textContent = ''; return; }
    $('profile').textContent = 'Lengths in this column: ' + profile.map(function (item) {
      return item.length + ' characters (' + item.count + ' row' + (item.count === 1 ? '' : 's') + ')';
    }).join(', ') + '.';
  }

  function load(text, name) {
    var rows = PAD.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    if (!state.rows) return;
    var out = PAD.fitRows(state.rows, options());

    if (!out.count) {
      $('summary').textContent = 'Nothing to change: every value in that column is already the right length.';
      $('changes').innerHTML = '';
      state.output = null;
      $('download').disabled = true;
      return;
    }

    $('summary').innerHTML = '<span class="count">' + out.count + '</span> value' + (out.count === 1 ? '' : 's') +
      ' changed in <span class="count">' + out.rowsChanged + '</span> row' + (out.rowsChanged === 1 ? '' : 's') + '.';

    var limit = Math.min(out.changes.length, 20);
    var html = '<tr><th>Row</th><th>Column</th><th>Before</th><th>After</th><th>What happened</th></tr>';
    for (var i = 0; i < limit; i++) {
      var change = out.changes[i];
      html += '<tr><td class="mono">' + (change.row + 1) + '</td><td>' + escapeHtml(change.columnName) +
        '</td><td class="mono">' + escapeHtml(change.before) + '</td><td class="mono">' + escapeHtml(change.after) +
        '</td><td class="small">' + escapeHtml(change.reason) + '</td></tr>';
    }
    $('changes').innerHTML = html;
    $('more').textContent = out.changes.length > limit
      ? 'Showing the first ' + limit + ' of ' + out.changes.length + ' changes. The download has all of them.'
      : '';
    state.output = toCSV(out.rows);
    $('download').disabled = false;
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = PAD.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-ids.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  $('column').addEventListener('change', function () { updateProfile(); render(); });
  ['length', 'pad-with', 'side', 'mode', 'truncate-from', 'digits-only', 'strip-spaces'].forEach(function (id) {
    $(id).addEventListener('input', function () { if (state.rows) render(); });
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-fixed-length.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
