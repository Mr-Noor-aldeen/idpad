# Make every ID the same length

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

An import that wants eight characters and a file with seven, six and ten. A ledger where `42` and `000042` are the same account but only one of them joins.

https://mr-noor-aldeen.github.io/idpad/

## What it does

- Pick a column (or every column) and a length.
- Pad short values on the left (the default) or the right, with whatever character you choose, `0` by default.
- Cut long values to fit, keeping the end or the start, and say which. The default keeps the end, because an invoice or account number carries its meaning at the tail.
- Three modes: pad only, pad and cut, or cut only. Pad-only is the safe one: a value that is already too long is left alone rather than quietly losing its first characters.
- Strip the separators first: keep only the digits (`AB-12 34` becomes `1234`), or just remove spaces.
- Shows the length profile of the column before you start, so it is clear whether padding is even the right fix.
- Lists every change with the row, the column, before, after and whether it was padded or cut.

## What it does not do

It does not know your system's rules. If the target wants a check digit, a prefix or a modulo-97 suffix, padding will not produce a valid ID, and the file will import with the right length and the wrong values.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-two checks: padding on the left and right, a value already the right length, cutting to keep the tail and the head, pad-only leaving long values alone, both-mode padding and cutting, digits-only, space removal, a length of zero, empty cells left empty, one column versus every column, the header untouched, the padded/cut record, the changed counts, the input untouched, the length profile, CSV quoting, and semicolon files.
