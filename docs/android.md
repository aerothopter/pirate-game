# Running on Android

How to build the app on Windows and run it in the Android emulator or on a phone.

## One-time setup

1. **Install Android Studio** (the latest stable version) from https://developer.android.com/studio. Choose the Standard setup. It installs the Android SDK, an emulator and its own Java, so you don't need to install Java separately.
2. **Create an emulator.** In Android Studio, go to *Device Manager*, then *+* > *Create Virtual Device*. Pick **Pixel 9** (or any recent Pixel), then a system image with API 36 and *Google Play* or *Google APIs* (it downloads about 1 to 2 GB). Under *Show Advanced Settings*, set *Graphics* to **Hardware**, because the game uses WebGL.
3. **Get the project ready.** In the repo:
   ```
   git pull
   npm install
   ```

## Build and run

```
npm run sync              # type check, bundle to dist/, copy into android/
npx cap open android      # opens the android/ folder in Android Studio
```

The first time you open it, Android Studio runs a Gradle sync, which downloads build tools and takes a few minutes. When it's done, choose your emulator in the device dropdown on the toolbar and press the green ▶ Run button.

After any change to the web code, run `npm run sync` again and press ▶. You only need to reopen Android Studio if you closed it.

If `npx cap open android` can't find Android Studio, set the `CAPACITOR_ANDROID_STUDIO_PATH` environment variable to `C:\Program Files\Android\Android Studio\bin\studio64.exe`, or open the `android` folder from Android Studio's *File > Open*.

## Location in the emulator

On a device the app uses real GPS. In the emulator, that GPS is whatever you tell the emulator:

- On first launch the app asks for location. Choose **While using the app**.
- Open the emulator's **Extended controls** (the `⋯` button on the emulator's side bar), then **Location**.
  - **Single points:** search or click on the map (try `32.7678, -117.093`, the test point the map is baked around), then press **Set location**.
  - **Walking:** on the **Routes** tab, click a start and an end point on the map, choose walking, then **Play route**. You can set the playback speed (1x is real walking speed). You can also import a GPX or KML file. The ship should glide along as the route plays.
- The app only knows the streets within 3 km of the test point. Outside that area the ship still moves, but there are no islands.

## Running on your phone

1. On the phone, go to *Settings > About phone* and tap *Build number* 7 times to turn on developer options.
2. In *Settings > System > Developer options*, turn on **USB debugging**.
3. Plug the phone into the PC and accept the "Allow USB debugging" prompt. The phone then shows up in Android Studio's device dropdown. Press ▶.

## Debugging

- **Web console (`chrome://inspect`):** while the app runs, open `chrome://inspect` in desktop Chrome. The app's WebView appears under the emulator or phone. Click *inspect* to get the full DevTools for the game: console, network and performance. This works for debug builds, which is what ▶ makes.
- **On-screen log:** the debug overlay's *Errors* button shows errors caught in the app, with a copy button, even without a PC.
- **Logcat:** Android Studio's *Logcat* tab (bottom bar) shows native logs. Filter by `package:mine` to see only this app. Capacitor and plugin messages show here, for example location permission problems.

## Live updates (no reinstall)

The app updates its own web code (everything in `src/`, `public/`) over the internet, so small changes reach the phone without a cable.

- Every push to `main` runs the *Live update* GitHub Action (`.github/workflows/live-update.yml`). It builds the game and puts `bundle-<version>.zip` and `latest.json` on GitHub Pages: https://aerothopter.github.io/pirate-game/latest.json
- The app checks that file when it starts and each time you switch back to it. If there's a newer build, it downloads it (about 0.4 MB) and reloads, which takes a second or two. A journey in progress is saved and comes back.
- The debug overlay shows `Build <run>-<commit>` so you can see which build you're on. A cable build shows `Build dev` until the first update.
- If a new build crashes on start, the app goes back to the last build that worked, and won't try that build again.

**When you still need a cable (or wireless ADB) install:** when native code changes, such as a new Capacitor plugin or anything in `android/`. That change must bump both `versionCode` and `versionName` in `android/app/build.gradle`. The app only takes live updates built for its own `versionName`, so an old app simply waits for the reinstall instead of crashing.

Note: installing over the cable with the *same* `versionCode` keeps running the last live update, not your local build. For testing local changes, use `npm run dev` in Chrome, or bump `versionCode`.

One-time setup: in the repo on GitHub, *Settings > Pages > Build and deployment > Source*: **GitHub Actions**.
