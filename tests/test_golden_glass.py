import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class GoldenGlassSourceTests(unittest.TestCase):
    def test_golden_config_pins_golden_scene_and_enables_glass(self):
        cfg = json.loads((ROOT / "config.golden-glass.json").read_text())
        home = cfg["home"]
        self.assertEqual(home["look"], "night")
        self.assertEqual(home["scenes"], ["golden"])
        self.assertTrue(home["scene_fixed"])
        self.assertEqual(home["scene_fixed_id"], "golden")
        self.assertEqual(home["glass"], "on")
        self.assertTrue(home["glass_icons"])
        self.assertTrue(home["liquid_glass"])
        self.assertEqual(home["clock_style"], "liquid")

    def test_scene_pin_is_persisted_and_respected(self):
        app = (ROOT / "tv-home/web/app.js").read_text()
        self.assertIn('key: "scene-fixed"', app)
        self.assertIn("ST.scene_fixed = SCENE_FIXED", app)
        self.assertIn("ST.scene_fixed_id = SCENE_FIXED_ID", app)
        self.assertIn("if (SCENE_FIXED || !NIGHT || !SUN_SYNC", app)
        self.assertIn('if (!SCENE_FIXED && zone !== "settings"', app)

    def test_liquid_glass_renderer_is_bundled(self):
        index = (ROOT / "tv-home/web/index.html").read_text()
        js = (ROOT / "tv-home/web/liquid-glass.js").read_text()
        css = (ROOT / "tv-home/web/app.css").read_text()
        self.assertIn('<script src="liquid-glass.js"></script>', index)
        self.assertIn('getContext("webgl"', js)
        self.assertIn("u_scene", js)
        self.assertIn("liquid-glass-ready", css)
        self.assertIn("glass-icons", css)

    def test_custom_app_is_side_by_side_and_updater_is_disabled(self):
        gradle = (ROOT / "tv-home/android/app/build.gradle.kts").read_text()
        self.assertIn('applicationId = "app.couchtv.launcher.goldenglass"', gradle)
        self.assertIn('?: "").trim()', gradle)
        self.assertIn('versionName = "0.13.0-golden-glass.1"', gradle)
        updater = (ROOT / "tv-home/android/app/src/main/java/app/couchtv/launcher/Updater.kt").read_text()
        self.assertIn('app.couchtv.launcher.goldenglass.UPDATE_RESULT', updater)
        apply_sh = (ROOT / "tv-home/tools/apply.sh").read_text()
        self.assertIn('HOME_ACT=app.couchtv.launcher.goldenglass/app.couchtv.launcher.MainActivity', apply_sh)
        workflow = (ROOT / ".github/workflows/build-golden-glass.yml").read_text()
        self.assertIn("build-golden-glass.sh", workflow)

if __name__ == "__main__":
    unittest.main()
