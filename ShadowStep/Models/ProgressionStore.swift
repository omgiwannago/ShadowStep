import Foundation
import Observation
import SwiftData

// MARK: - SwiftData Persistent Profile

@Model
final class PlayerProfile {
    var xp: Int
    var level: Int
    var cash: Int
    var totalContractsCleared: Int
    var totalKOs: Int
    var totalHacks: Int
    var ghostFloorsCleared: Int
    var bestCombo: Double

    var unlockedSkinIDs: [String]
    var unlockedWeaponIDs: [String]
    var unlockedElementIDs: [String]

    var equippedSkinID: String
    var equippedWeaponID: String
    var equippedElementID: String

    var soundEnabled: Bool
    var hapticsEnabled: Bool

    init() {
        self.xp = 0
        self.level = 1
        self.cash = 150
        self.totalContractsCleared = 0
        self.totalKOs = 0
        self.totalHacks = 0
        self.ghostFloorsCleared = 0
        self.bestCombo = 1.0

        self.unlockedSkinIDs = [SkinType.midnightClay.rawValue]
        self.unlockedWeaponIDs = [WeaponType.katana.rawValue]
        self.unlockedElementIDs = [ElementType.fire.rawValue]

        self.equippedSkinID = SkinType.midnightClay.rawValue
        self.equippedWeaponID = WeaponType.katana.rawValue
        self.equippedElementID = ElementType.fire.rawValue

        self.soundEnabled = true
        self.hapticsEnabled = true
    }
}

// MARK: - Progression Store (@Observable Bridge Over SwiftData)

@MainActor
@Observable
final class ProgressionStore {
    private let modelContext: ModelContext
    private(set) var profile: PlayerProfile

    init(modelContext: ModelContext) {
        self.modelContext = modelContext
        let descriptor = FetchDescriptor<PlayerProfile>()
        if let existing = try? modelContext.fetch(descriptor).first {
            self.profile = existing
        } else {
            let fresh = PlayerProfile()
            modelContext.insert(fresh)
            try? modelContext.save()
            self.profile = fresh
        }
        enforceValidLoadout()
    }

    // MARK: - Computed Properties

    var level: Int { profile.level }
    var xp: Int { profile.xp }
    var cash: Int { profile.cash }
    var soundEnabled: Bool {
        get { profile.soundEnabled }
        set {
            profile.soundEnabled = newValue
            SoundEngine.shared.soundEnabled = newValue
            save()
        }
    }
    var hapticsEnabled: Bool {
        get { profile.hapticsEnabled }
        set {
            profile.hapticsEnabled = newValue
            SoundEngine.shared.hapticsEnabled = newValue
            save()
        }
    }

    var xpForNextLevel: Int {
        Self.xpRequired(forLevel: profile.level)
    }

    var levelProgress: Double {
        let req = max(1, xpForNextLevel)
        return min(1.0, max(0.0, Double(profile.xp) / Double(req)))
    }

    var equippedSkin: SkinType {
        SkinType(rawValue: profile.equippedSkinID) ?? .midnightClay
    }

    var equippedWeapon: WeaponType {
        WeaponType(rawValue: profile.equippedWeaponID) ?? .katana
    }

    var equippedElement: ElementType {
        ElementType(rawValue: profile.equippedElementID) ?? .fire
    }

    var currentLoadout: EquippedLoadout {
        EquippedLoadout(
            skin: equippedSkin,
            weapon: equippedWeapon,
            element: equippedElement
        )
    }

    // MARK: - XP Curve

    static func xpRequired(forLevel level: Int) -> Int {
        150 + (max(1, level) - 1) * 115
    }

    // MARK: - Unlock Checks

    func isUnlocked(_ skin: SkinType) -> Bool {
        profile.unlockedSkinIDs.contains(skin.rawValue)
    }

    func isUnlocked(_ weapon: WeaponType) -> Bool {
        profile.unlockedWeaponIDs.contains(weapon.rawValue)
    }

    func isUnlocked(_ element: ElementType) -> Bool {
        profile.unlockedElementIDs.contains(element.rawValue)
    }

    func canUnlock(_ skin: SkinType) -> Bool {
        !isUnlocked(skin) && profile.level >= skin.requiredLevel && profile.cash >= skin.unlockCost
    }

    func canUnlock(_ weapon: WeaponType) -> Bool {
        !isUnlocked(weapon) && profile.level >= weapon.requiredLevel && profile.cash >= weapon.unlockCost
    }

    func canUnlock(_ element: ElementType) -> Bool {
        !isUnlocked(element) && profile.level >= element.requiredLevel && profile.cash >= element.unlockCost
    }

    // MARK: - Unlock & Equip (Strict Single-Slot Enforcement)

    @discardableResult
    func unlockAndEquip(_ skin: SkinType) -> Bool {
        if isUnlocked(skin) {
            profile.equippedSkinID = skin.rawValue
            save()
            return true
        }
        guard canUnlock(skin) else { return false }
        profile.cash -= skin.unlockCost
        profile.unlockedSkinIDs.append(skin.rawValue)
        profile.equippedSkinID = skin.rawValue
        save()
        return true
    }

    @discardableResult
    func unlockAndEquip(_ weapon: WeaponType) -> Bool {
        if isUnlocked(weapon) {
            profile.equippedWeaponID = weapon.rawValue
            save()
            return true
        }
        guard canUnlock(weapon) else { return false }
        profile.cash -= weapon.unlockCost
        profile.unlockedWeaponIDs.append(weapon.rawValue)
        profile.equippedWeaponID = weapon.rawValue
        save()
        return true
    }

    @discardableResult
    func unlockAndEquip(_ element: ElementType) -> Bool {
        if isUnlocked(element) {
            profile.equippedElementID = element.rawValue
            save()
            return true
        }
        guard canUnlock(element) else { return false }
        profile.cash -= element.unlockCost
        profile.unlockedElementIDs.append(element.rawValue)
        profile.equippedElementID = element.rawValue
        save()
        return true
    }

    // MARK: - Post-Run Settlement

    func recordRunResult(
        victory: Bool,
        cashEarned: Int,
        xpEarned: Int,
        kos: Int,
        hacks: Int,
        ghostFloors: Int,
        maxCombo: Double
    ) -> (levelsGained: Int, newLevel: Int) {
        profile.cash += max(0, cashEarned)
        profile.totalKOs += max(0, kos)
        profile.totalHacks += max(0, hacks)
        profile.ghostFloorsCleared += max(0, ghostFloors)
        if maxCombo > profile.bestCombo {
            profile.bestCombo = maxCombo
        }
        if victory {
            profile.totalContractsCleared += 1
        }

        profile.xp += max(0, xpEarned)
        var gained = 0
        while profile.xp >= Self.xpRequired(forLevel: profile.level) {
            profile.xp -= Self.xpRequired(forLevel: profile.level)
            profile.level += 1
            gained += 1
            // Small level-up cash stipend
            profile.cash += 100
        }

        save()
        return (gained, profile.level)
    }

    private func enforceValidLoadout() {
        if !profile.unlockedSkinIDs.contains(SkinType.midnightClay.rawValue) {
            profile.unlockedSkinIDs.append(SkinType.midnightClay.rawValue)
        }
        if !profile.unlockedWeaponIDs.contains(WeaponType.katana.rawValue) {
            profile.unlockedWeaponIDs.append(WeaponType.katana.rawValue)
        }
        if !profile.unlockedElementIDs.contains(ElementType.fire.rawValue) {
            profile.unlockedElementIDs.append(ElementType.fire.rawValue)
        }
        if !profile.unlockedSkinIDs.contains(profile.equippedSkinID) {
            profile.equippedSkinID = SkinType.midnightClay.rawValue
        }
        if !profile.unlockedWeaponIDs.contains(profile.equippedWeaponID) {
            profile.equippedWeaponID = WeaponType.katana.rawValue
        }
        if !profile.unlockedElementIDs.contains(profile.equippedElementID) {
            profile.equippedElementID = ElementType.fire.rawValue
        }
        SoundEngine.shared.soundEnabled = profile.soundEnabled
        SoundEngine.shared.hapticsEnabled = profile.hapticsEnabled
        save()
    }

    private func save() {
        try? modelContext.save()
    }
}
