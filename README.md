# Tab Tape

Turn a guitar recording into editable, scrolling tablature. Compare what you played with the generated tab, fix the fingering and export the result. The model runs on your computer. No account or API key is required.

## Try it

1. Open [Tab Tape](https://nfmjohn1.github.io/tab-tape-public/) in desktop Chrome. For offline use, [download the ZIP](https://github.com/nfmjohn1/tab-tape-public/releases/latest/download/TabTape.zip), unzip it and open **TabTape.html**.
2. Choose **Import audio**, pick a voice memo or recording, and set your tuning and capo. Try an M4A, MP3 or WAV of one guitar.
3. Select **Create tablature**. The first transcription may take a little time. You can disconnect from the internet before importing.

The app starts with an empty library. GitHub Pages serves the web app. Importing a recording runs the transcription locally. The hosted app and downloaded file have separate libraries. Recordings and edits stay in the current browser profile. Clearing site data, switching browsers or moving the HTML file may make saved work unavailable. Keep original recordings and export important edits. Sharing the original ZIP does not share browser storage.

## Play and edit

- **Recording** plays your original audio. **Tab** plays the written notes. **Follow** scrolls the continuous score. Select a note or drag across the waveform to seek. **Loop** repeats the current line.
- The highest string is at the top. Zero is an open string. Play vertically aligned numbers together. The vertical dividers group four attacks for readability.
- **Fretboard** shows positions. **Edit tab** lets you move, retime or delete a note. Select a string to add a note. Changing tuning or capo recalculates the fingering.
- Use **Export** for plain text, MIDI or a printable PDF.

## Accuracy

A worker runs Spotify Basic Pitch with TensorFlow.js. The app estimates tuning drift, groups simultaneous attacks and searches for playable string positions. Room noise, harmonics, bends and fast strumming can cause extra or missing notes. The same pitch can be played on different strings. Treat the output as a first draft.

## Develop

Use Node.js 22 and npm. From a clean checkout run

```sh
npm ci
npm test
npm run build
npm run check:share
npm start
```

Visit http://127.0.0.1:4187 or open `release/TabTape.html` directly. The HTML includes the model, fonts, artwork and third-party credits. Both the development server and standalone file run locally. Their libraries are separate.

## Sharing and privacy

The repository uses an explicit file list. Keep recordings, exports, personal builds, signing material and environment files outside the source tree. Review staged changes before each commit. The sharing check inspects the Git index and bundled HTML for common mistakes. It cannot detect every secret. Package only the clean release HTML from a reviewed checkout.

The [iPhone prototype and release plan](docs/ios.md) covers Xcode setup, simulator testing, signing and TestFlight.
