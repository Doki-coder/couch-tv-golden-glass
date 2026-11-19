# Couch TV — Golden Glass Edition

This is a small Option A fork of Couch TV 0.13.0 for the Toshiba/Hisense Android TV target.

## Design choices

- Starts in the Night scene with **Golden hour** selected.
- `scene_fixed` pins the current scene across restarts. In Home settings → Look and scenes, the person can unpin it or select a different scene.
- Personal photos added in Home settings → Your photos are included in the scene list and can be selected like the built-in scenes.
- Liquid Glass is enabled by default: glass panels, clear glass app icons, glass clock digits, and the optical dock renderer.
- The dock renderer samples the current still scene into a small WebGL texture and applies pixel displacement, subtle chromatic separation, an edge/Fresnel rim and specular highlights. It renders only when the still scene or dock geometry changes; it does not run a full-screen animation loop.
- If WebGL is unavailable, the background is a video, or Lighter home is enabled, the UI falls back to layered CSS glass. Video backgrounds are not refracted by the WebGL renderer in this first build.
- The original Golden Hour layout and the dock's position/order are preserved.

## App identity and safety

The custom app uses `app.couchtv.launcher.goldenglass` so it can be installed beside the official `app.couchtv.launcher` release. It does not replace or uninstall the official app, the Toshiba/Hisense home app, or Android TV Launcher. The upstream in-app updater is disabled for this fork to prevent it from offering an incompatible official APK.

## Build

Requirements:
- JDK 21
- Android SDK platform 34 and Build Tools 34.0.0
- Network access for the Gradle wrapper on the first build

From the repository root:

```sh
ANDROID_HOME=/path/to/android-sdk JAVA_HOME=/path/to/jdk-21 sh scripts/build-golden-glass.sh
```

Output:

```text
dist/couch-tv-golden-glass.apk
```

## Install without changing the current home

```sh
adb install -r dist/couch-tv-golden-glass.apk
```

Launch it from the TV's Apps list first. Do not change the default Home activity until the new app has been tested. To return to the existing home, leave the current default Home selection unchanged.


## Build in GitHub Actions (no local SDK required)

The repository includes `.github/workflows/build-golden-glass.yml`. After pushing this source to a GitHub repository:

1. Open the repository's **Actions** tab.
2. Select **Build Golden Glass APK**.
3. Press **Run workflow**.
4. When it finishes, open the run and download the `couch-tv-golden-glass` artifact.

The workflow builds only Option A and uploads the APK; it does not install anything on the TV.
