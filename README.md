# Lead Guitar

A seven-level course that takes a rhythm guitarist to confident lead playing: tab reading, the five pentatonic boxes (tied to CAGED chord shapes), bends and vibrato, phrasing, chord tones, and band fills. Built on the same pattern as the cello and speedcubing courses.

Static site, no build step. Open `index.html` or serve the folder.

- `index.html` — screens, lesson text and styles
- `guitar.js` — engine: note maths, scales and the five boxes, chords, tab parsing and drawing, fretboard drawing, pitch detection
- `sound.js` — plucked-string guitar with bends, slides, vibrato, drive and delay; a backing band (drums, bass, comping, pad) in six feels
- `data.js` — licks and exercises as tab text, backing tracks, video searches
- `app.js` — router, neck explorer, lick player, jam, trainers, practice log
- `test.js` — `node test.js` checks every box in every key and scale, every lick's bar lengths and notes, every chart, and the pitch detector

Tab text: `3:7` is string 3 fret 7 (string 1 = high E); `H P S` hammer, pull, slide from the note before; `B2` bend a whole step, `R` release, `~` vibrato; lengths `s t e q h w`, `.` dotted; `2:8+1:8` a double stop; `-` a rest; `|` a barline.

Progress is saved in the browser's local storage, per device. The echo trainer's microphone needs HTTPS (or localhost).
