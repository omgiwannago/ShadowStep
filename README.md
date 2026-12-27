# Shadow Step (iOS · SwiftUI + SceneKit + SwiftData)

A native 3D mobile arcade stealth game built in **SwiftUI + SceneKit** with local **SwiftData** persistence and **AVAudioEngine** procedural SFX synthesis.

## Opening & Running in Xcode
1. Open `ShadowStep/ShadowStep.xcodeproj` in **Xcode 15.0+** (iOS 17.0+ SDK).
2. Select an iPhone Simulator or physical iOS device and press **Run (`⌘R`)**.
3. Zero third-party dependencies and zero external image/audio files are required—all PBR architectural/claymation textures and sound effects are procedurally generated at runtime.

*(Optional: If you prefer regenerating the project with XcodeGen, run `xcodegen generate` in the `ShadowStep/` folder using `project.yml`.)*

## Controls
- **Move & Hide:** Drag anywhere in the bottom half of the screen with one thumb to steer 360° relative to the current 3D camera orientation. Lift your thumb to freeze and duck into shadow cover.
- **Auto-Strike:** Enter an enemy's blind spot within weapon range to automatically dash-strike.
- **Active Elemental Skill:** Tap the single bottom-left skill button for your equipped element (`Fire Dash`, `Mist Veil`, `Frost Kunai`, or `Arc Blink`).
- **360° Camera Orbit:** Two-finger twist to rotate the 3D camera smoothly around the focus point.
- **Tactical Zoom:** Two-finger pinch in/out (simultaneous with rotation).
- **Scout Ahead:** Drag vertically with one finger in the upper half of the screen to scout rooms, guards, and traps; tap **RECENTER** or resume moving to spring back.

## Architecture
- `ShadowStep/Game/GameScene.swift` — True 3D SceneKit simulation, nocturnal lighting, auto-strike dash, elemental passives/skills, enemy AI, vision cones with wall LOS occlusion, drone sonar, interactive props, and 5-floor contract loop.
- `ShadowStep/Game/CameraController.swift` — Simultaneous two-finger rotation + pinch zoom, one-finger vertical scouting pan, recenter, soft spring-back, and strict joystick touch isolation.
- `ShadowStep/Game/LevelGenerator.swift` — 5 modular modern architectural floors (`ATRIUM`, `SERVER VAULT`, `GLASS LAB`, `EXEC WING`, `PENTHOUSE` boss arena).
- `ShadowStep/Game/ClayCharacterFactory.swift` & `ProceduralTextureFactory.swift` — Matte stop-motion 3D claymation character rigs and procedural CoreGraphics PBR textures.
- `ShadowStep/Models/ProgressionStore.swift` — SwiftData `@Model` persistence for XP, level, cash, career stats, unlocks, and strict single-slot (`1 Skin / 1 Weapon / 1 Element`) loadout enforcement.
- `ShadowStep/Views/LoadoutView.swift` — Pre-run unlock & equip screen with a live 3D ninja turntable preview.
- `ShadowStep/Audio/SoundEngine.swift` — Procedural `AVAudioEngine` SFX synthesis + UIKit haptic feedback.
