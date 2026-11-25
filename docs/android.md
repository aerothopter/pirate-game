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
