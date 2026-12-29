# LectureMate Online (personal Android app)

A private, mobile-first web app (PWA) that listens to your iSkill lecture through the phone's
microphone, transcribes it with Chrome's built-in speech recognition, and saves a note every time
you say **"Note it"** (or **"نوٹ کرو"**). Everything is stored on your phone. No paid API, no
subscription, nothing is published on the internet.

## Important limitations (read first)

1. **Chrome must be used.** Chrome on Android provides the speech recognition (Web Speech API).
   Samsung Internet, Firefox and most in-app browsers do not provide it reliably.
2. **Speech recognition needs internet.** Chrome sends the microphone audio to Google's speech
   service to get text. Urdu, Roman Urdu and English recognition all depend on that service.
   The app itself (and past notes) works offline; live recognition does not.
   Cost to you: none for this usage. Google does not charge you through this app, and you do not
   need an API key.
3. **Background listening is not guaranteed.** Android and Chrome pause microphone access when
   Chrome goes to the background. Best results:
   - Keep LectureMate on screen (the screen stays awake during recording), or
   - Use Android **split screen / multi-window** so LectureMate stays visible beside iSkill.
   LectureMate detects when it is hidden, shows "Paused in background", and restarts listening
   automatically when you come back. Whether Android keeps the mic while you are in iSkill depends
   on the phone model and Android version; test it with your phone.
4. **Urdu accuracy** depends on the speaker's audio quality, the speaker's accent, background noise
   and the phone speaker. Pick the speaker volume so the teacher is clear. Words are saved exactly as
   recognized; the app does not summarize, paraphrase or correct them.
5. **Why not just open index.html?** Chrome allows microphone access only on secure origins:
   HTTPS or `localhost`. Opening a file directly (`file://`) or a plain `http://192.168...` address
   does not reliably allow microphone access or the app install. So the app is served from
   `http://localhost:8080` on the phone itself (Termux), or from a laptop through `adb reverse`.

## Install on your Android phone (recommended: Termux, fully on the phone)

### Step 1 - Install the apps
1. Install **Chrome** from Google Play (keep it updated).
2. Install **Termux** from **F-Droid** (recommended) or Google Play. (The F-Droid version is the
   one that is kept up to date.)

### Step 2 - Put the project on the phone
1. Copy `lecturemate.zip` to the phone (USB, Google Drive, or the Downloads folder).
2. Open Termux and run (one time only):
   ```
   pkg update -y && pkg install -y python unzip
   termux-setup-storage
   ```
   Tap **Allow** when asked.
3. Unzip the project into Termux's home folder:
   ```
   cd ~
   unzip -o /storage/emulated/0/Download/lecturemate.zip -d ~/
   ```
   (If your zip is in another folder, change the path. The result must be `~/lecturemate/index.html`.)
   Check it: `ls ~/lecturemate` should show `index.html`, `manifest.json`, `service-worker.js`.

### Step 3 - Start the local server
```
bash ~/lecturemate/scripts/serve-termux.sh
```
Leave this Termux session running. Keep Termux in the background (do not swipe it away from recents).
It prints `LectureMate running at http://localhost:8080`.

### Step 4 - Open and install
1. Open **Chrome** and go to **http://localhost:8080**
2. Tap **Allow** when Chrome asks for **microphone** permission.
3. Tap the **⋮** menu (top right) > **Install app** (or **Add to Home screen**). Confirm **Install**.
4. An icon named **LectureMate** appears on your home screen. Open it from there.
   It runs in its own window, like a normal app.

After the first load, the app is cached on the phone. You only need the Termux server again when you
update the project files.

## Use it during an iSkill lecture
1. Open LectureMate. Check the status line says **Mic permission: granted**.
2. Tap **Start**. The status must change to **Mic active - listening** once you speak.
   Say a short test sentence and check that the grey **Hearing now** text changes.
3. Put the phone near the speaker. Play the iSkill lecture.
4. When the teacher says a point you want, say **"Note it"** or **"نوٹ کرو"** (after the point).
   Everything since the previous command is saved as one note. Or tap the big **NOTE IT** button.
5. Use **+ Section** to start a new section (for example Chapter 2). Next notes go under it.
6. **Pause** / **Resume** pause listening (anything waiting is kept). **Stop** saves the remaining
   words as a final note and ends the session.
7. **Notes list**: tap **Edit** to fix text, **Delete** to remove a note.
8. **Lectures tab**: history of all lectures. Open, rename, export TXT, export PDF, or delete.

## Export
- **TXT**: plain text file saved to Downloads. Notes by section, then the full verbatim transcript.
- **PDF**: opens the Android print dialog. Choose **Save as PDF**. Urdu shows best when the phone has
  an Urdu font (most Android phones with Google fonts have one). Use TXT if the PDF looks wrong.

## Testing done for this build
- Core logic tests (`node tests/test-core.js`): Note it detection in English, Roman Urdu and Urdu
  script; text is never altered; exports and escaping. All pass.
- JavaScript syntax checks for every file.
- **Not tested here**: live microphone capture and real Urdu speech recognition. This build was made
  in a sandbox with no microphone or Android phone. Run the checklist below on your phone.

## Phone test checklist (5 minutes)
- [ ] Chrome shows http://localhost:8080 and the app installs to the home screen.
- [ ] Start > status changes to "Mic active - listening" and "Hearing now" updates when you speak.
- [ ] Say a sentence, then "Note it" > a note appears in the list with that sentence.
- [ ] Say "نوٹ کرو" > a second note appears.
- [ ] Edit a note and save > text changes. Delete a note > it disappears.
- [ ] Pause > status shows Paused. Resume > listening again.
- [ ] Stop > the remaining words become a note.
- [ ] Close the app completely, reopen from the home screen > lecture and notes are still there.
- [ ] Export TXT > file appears in Downloads. Export PDF > print dialog opens.
- [ ] Turn on airplane mode, reopen the app > it still opens (recognition will not work offline).

## Alternative: run from a laptop (USB debugging)
1. On the phone: Settings > About phone > tap Build number 7 times. Then Developer options > USB debugging on.
2. Install Android platform-tools (adb) on your laptop. Connect the phone with USB and accept the prompt.
3. In this project folder run `bash scripts/serve-laptop.sh` (Linux/macOS; on Windows run the two
   commands in it manually: `adb reverse tcp:8080 tcp:8080` then `python -m http.server 8080 --bind 127.0.0.1`).
4. On the phone open Chrome > http://localhost:8080 and install as in Step 4.

## Files
- `index.html` - screens and layout
- `css/style.css` - mobile styles, large Note it button
- `js/core.js` - command detection, text handling, export builders (no browser APIs)
- `js/app.js` - microphone, recognition restarts, auto-save, sections, history, export
- `manifest.json`, `service-worker.js`, `icons/` - installable app and offline shell cache
- `tests/test-core.js` - unit tests (`node tests/test-core.js`)
- `scripts/` - start scripts for Termux and laptop

## Customize "Note it" phrases
Edit `COMMAND_SOURCES` in `js/core.js`. Each entry is a regex. Re-run `node tests/test-core.js` after changes.
