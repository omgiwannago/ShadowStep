import Foundation
import Observation
import CoreGraphics

enum RunPhase: Equatable {
    case playing
    case paused
    case selectingPerk
    case floorTransition
    case finished
}

@MainActor
@Observable
final class GameState {
    // MARK: - Floor & Objective
    var floorIndex: Int = 1
    let totalFloors: Int = 5
    var zoneTheme: ZoneTheme = .atrium
    var objective: FloorObjectiveProgress = FloorObjectiveProgress(type: .elimination(targetKOs: 3))

    // MARK: - Economy & Combo
    var runCash: Int = 0
    var runXP: Int = 0
    var comboMultiplier: Double = 1.0
    var comboTimeRemaining: Double = 0.0
    var comboMaxDuration: Double = 6.0
    var maxComboReached: Double = 1.0

    // MARK: - Active Loadout & Perks
    var loadout: EquippedLoadout = .starter
    var activePerks: [RunPerk] = []
    var offeredPerks: [RunPerk] = []

    // MARK: - Active Skill Cooldown
    var skillCooldownRemaining: TimeInterval = 0.0
    var skillCooldownTotal: TimeInterval = 7.5
    var skillActiveTimeRemaining: TimeInterval = 0.0

    // MARK: - Stealth & Tactical Feedback
    var isHiding: Bool = true
    var isInvisible: Bool = false
    var isBlackoutActive: Bool = false
    var blackoutRemaining: TimeInterval = 0.0
    var alertCountThisFloor: Int = 0
    var suspicionLevel: Float = 0.0 // 0.0 ... 1.0
    var hackProgress: Float = 0.0   // 0.0 ... 1.0
    var isHacking: Bool = false
    var bossHealth: Int = 0
    var bossMaxHealth: Int = 0

    // MARK: - Floating Toast / Banner
    var statusBannerText: String? = nil
    var statusBannerAccentHex: UInt32 = 0xFFFFFF
    private var bannerToken: Int = 0

    // MARK: - Joystick Visual Feedback (Read by SwiftUI Overlay)
    var joystickActive: Bool = false
    var joystickOrigin: CGPoint = .zero
    var joystickThumb: CGPoint = .zero
    var hasMovedOnce: Bool = false

    // MARK: - Camera Recenter Visibility
    var showRecenterButton: Bool = false

    // MARK: - Run Counters & Lifecycle
    var phase: RunPhase = .playing
    var totalKOs: Int = 0
    var totalHacks: Int = 0
    var ghostFloorsCleared: Int = 0
    var floorsCleared: Int = 0
    var runSummary: RunSummary? = nil

    // MARK: - Convenience Helpers

    var floorHeaderText: String {
        "FLOOR \(floorIndex)/\(totalFloors) - \(zoneTheme.rawValue)"
    }

    var formattedCash: String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        let num = formatter.string(from: NSNumber(value: runCash)) ?? "\(runCash)"
        return "$\(num)"
    }

    var comboText: String {
        String(format: "x%.1f", comboMultiplier)
    }

    var isSkillReady: Bool {
        skillCooldownRemaining <= 0.01 && phase == .playing
    }

    var skillCooldownProgress: Double {
        guard skillCooldownTotal > 0 else { return 0 }
        return min(1.0, max(0.0, skillCooldownRemaining / skillCooldownTotal))
    }

    func hasPerk(_ perk: RunPerk) -> Bool {
        activePerks.contains(perk)
    }

    func showBanner(_ text: String, duration: TimeInterval = 1.9) {
        statusBannerText = text
        bannerToken += 1
        let capturedToken = bannerToken
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(duration))
            guard let self, self.bannerToken == capturedToken else { return }
            self.statusBannerText = nil
        }
    }

    func resetForNewRun(loadout: EquippedLoadout) {
        self.loadout = loadout
        self.floorIndex = 1
        self.zoneTheme = .atrium
        self.runCash = 0
        self.runXP = 0
        self.comboMultiplier = 1.0
        self.comboTimeRemaining = 0.0
        self.comboMaxDuration = 6.0
        self.maxComboReached = 1.0
        self.activePerks = []
        self.offeredPerks = []
        self.skillCooldownRemaining = 0.0
        self.skillCooldownTotal = loadout.element.baseCooldown
        self.skillActiveTimeRemaining = 0.0
        self.isHiding = true
        self.isInvisible = false
        self.isBlackoutActive = false
        self.blackoutRemaining = 0.0
        self.alertCountThisFloor = 0
        self.suspicionLevel = 0.0
        self.hackProgress = 0.0
        self.isHacking = false
        self.bossHealth = 0
        self.bossMaxHealth = 0
        self.statusBannerText = nil
        self.joystickActive = false
        self.hasMovedOnce = false
        self.showRecenterButton = false
        self.phase = .playing
        self.totalKOs = 0
        self.totalHacks = 0
        self.ghostFloorsCleared = 0
        self.floorsCleared = 0
        self.runSummary = nil
    }
}
