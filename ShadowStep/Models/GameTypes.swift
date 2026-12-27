import SwiftUI
import UIKit

// MARK: - Elements (Unlockable & Infusable, 1 Equipped Per Run)

enum ElementType: String, CaseIterable, Identifiable, Codable, Hashable {
    case fire
    case water
    case ice
    case thunder

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .fire: return "Fire"
        case .water: return "Water"
        case .ice: return "Ice"
        case .thunder: return "Thunder"
        }
    }

    var skillName: String {
        switch self {
        case .fire: return "Fire Dash"
        case .water: return "Mist Veil"
        case .ice: return "Frost Kunai"
        case .thunder: return "Arc Blink"
        }
    }

    var shortSkillLabel: String {
        switch self {
        case .fire: return "DASH"
        case .water: return "VEIL"
        case .ice: return "KUNAI"
        case .thunder: return "BLINK"
        }
    }

    var systemIcon: String {
        switch self {
        case .fire: return "flame.fill"
        case .water: return "drop.fill"
        case .ice: return "snowflake"
        case .thunder: return "bolt.fill"
        }
    }

    var passiveDescription: String {
        switch self {
        case .fire: return "Ember trails & burn damage over time on strikes."
        case .water: return "Fluid trails & 55% quieter footsteps on metal grates."
        case .ice: return "Chills and slows nearby guards & drones."
        case .thunder: return "Strikes chain-stun nearby electronics, fuse boxes & drones."
        }
    }

    var activeDescription: String {
        switch self {
        case .fire: return "Explosive forward lunge that scorches & breaks guard stances."
        case .water: return "Vanish in a translucent mist cloak for 3.5s (invisible to cones & sonar)."
        case .ice: return "Throw a freezing kunai dart that stuns a target for 4.5s."
        case .thunder: return "Instant lightning gap-closer that chains a 3.0s stun to nearby foes & drones."
        }
    }

    var baseCooldown: TimeInterval {
        switch self {
        case .fire: return 7.5
        case .water: return 10.0
        case .ice: return 6.5
        case .thunder: return 8.5
        }
    }

    var requiredLevel: Int {
        switch self {
        case .fire: return 1
        case .water: return 2
        case .ice: return 3
        case .thunder: return 4
        }
    }

    var unlockCost: Int {
        switch self {
        case .fire: return 0
        case .water: return 450
        case .ice: return 850
        case .thunder: return 1300
        }
    }

    var accentColor: Color {
        switch self {
        case .fire: return Color(red: 1.0, green: 0.42, blue: 0.22)
        case .water: return Color(red: 0.24, green: 0.78, blue: 0.96)
        case .ice: return Color(red: 0.56, green: 0.90, blue: 1.0)
        case .thunder: return Color(red: 0.98, green: 0.84, blue: 0.24)
        }
    }

    var accentUIColor: UIColor {
        switch self {
        case .fire: return UIColor(red: 1.0, green: 0.42, blue: 0.22, alpha: 1.0)
        case .water: return UIColor(red: 0.24, green: 0.78, blue: 0.96, alpha: 1.0)
        case .ice: return UIColor(red: 0.56, green: 0.90, blue: 1.0, alpha: 1.0)
        case .thunder: return UIColor(red: 0.98, green: 0.84, blue: 0.24, alpha: 1.0)
        }
    }
}

// MARK: - Weapons (Cosmetic + Light Stat Tweaks, 1 Equipped Per Run)

enum WeaponType: String, CaseIterable, Identifiable, Codable, Hashable {
    case katana
    case dualDaggers
    case kunaiBlade
    case staff

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .katana: return "Katana"
        case .dualDaggers: return "Dual Daggers"
        case .kunaiBlade: return "Kunai Blade"
        case .staff: return "Bo Staff"
        }
    }

    var statSummary: String {
        switch self {
        case .katana: return "Balanced strike range & crisp takedown speed."
        case .dualDaggers: return "Fastest takedown (-35% dash time) & +8% move speed."
        case .kunaiBlade: return "Extended strike reach (+24% auto-strike radius)."
        case .staff: return "Wide sweep radius that briefly stuns nearby guards."
        }
    }

    var badgeText: String {
        switch self {
        case .katana: return "BALANCED"
        case .dualDaggers: return "FAST KO"
        case .kunaiBlade: return "LONG REACH"
        case .staff: return "WIDE SWEEP"
        }
    }

    var systemIcon: String {
        switch self {
        case .katana: return "wand.and.rays"
        case .dualDaggers: return "scissors"
        case .kunaiBlade: return "arrow.up.right"
        case .staff: return "line.diagonal"
        }
    }

    var strikeRange: Float {
        switch self {
        case .katana: return 2.35
        case .dualDaggers: return 2.10
        case .kunaiBlade: return 2.90
        case .staff: return 2.60
        }
    }

    var takedownDuration: TimeInterval {
        switch self {
        case .katana: return 0.18
        case .dualDaggers: return 0.11
        case .kunaiBlade: return 0.19
        case .staff: return 0.21
        }
    }

    var moveSpeedMultiplier: Float {
        switch self {
        case .katana: return 1.0
        case .dualDaggers: return 1.08
        case .kunaiBlade: return 1.02
        case .staff: return 0.98
        }
    }

    var sweepStunRadius: Float {
        switch self {
        case .staff: return 2.6
        default: return 0.0
        }
    }

    var requiredLevel: Int {
        switch self {
        case .katana: return 1
        case .dualDaggers: return 2
        case .kunaiBlade: return 3
        case .staff: return 4
        }
    }

    var unlockCost: Int {
        switch self {
        case .katana: return 0
        case .dualDaggers: return 400
        case .kunaiBlade: return 750
        case .staff: return 1100
        }
    }
}

// MARK: - Skins (1 Equipped Per Run, Distinct Clay Palettes)

enum SkinType: String, CaseIterable, Identifiable, Codable, Hashable {
    case midnightClay
    case slateGhost
    case emberRonin
    case glacierShinobi
    case voltPhantom

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .midnightClay: return "Midnight Clay"
        case .slateGhost: return "Slate Ghost"
        case .emberRonin: return "Ember Ronin"
        case .glacierShinobi: return "Glacier Shinobi"
        case .voltPhantom: return "Volt Phantom"
        }
    }

    var subtitle: String {
        switch self {
        case .midnightClay: return "Matte obsidian cowl & crimson sash"
        case .slateGhost: return "Concrete-silver stealth weave & cyan eyes"
        case .emberRonin: return "Charcoal ceramic plates & molten wrap"
        case .glacierShinobi: return "Arctic navy tunic & frost-white hood"
        case .voltPhantom: return "Graphite matte suit & neon volt trim"
        }
    }

    var requiredLevel: Int {
        switch self {
        case .midnightClay: return 1
        case .slateGhost: return 2
        case .emberRonin: return 3
        case .glacierShinobi: return 4
        case .voltPhantom: return 5
        }
    }

    var unlockCost: Int {
        switch self {
        case .midnightClay: return 0
        case .slateGhost: return 350
        case .emberRonin: return 650
        case .glacierShinobi: return 950
        case .voltPhantom: return 1450
        }
    }

    var primaryUIColor: UIColor {
        switch self {
        case .midnightClay: return UIColor(red: 0.14, green: 0.15, blue: 0.19, alpha: 1.0)
        case .slateGhost: return UIColor(red: 0.42, green: 0.46, blue: 0.52, alpha: 1.0)
        case .emberRonin: return UIColor(red: 0.22, green: 0.16, blue: 0.17, alpha: 1.0)
        case .glacierShinobi: return UIColor(red: 0.16, green: 0.25, blue: 0.36, alpha: 1.0)
        case .voltPhantom: return UIColor(red: 0.13, green: 0.15, blue: 0.14, alpha: 1.0)
        }
    }

    var secondaryUIColor: UIColor {
        switch self {
        case .midnightClay: return UIColor(red: 0.76, green: 0.20, blue: 0.24, alpha: 1.0)
        case .slateGhost: return UIColor(red: 0.82, green: 0.86, blue: 0.90, alpha: 1.0)
        case .emberRonin: return UIColor(red: 0.95, green: 0.42, blue: 0.18, alpha: 1.0)
        case .glacierShinobi: return UIColor(red: 0.84, green: 0.93, blue: 0.98, alpha: 1.0)
        case .voltPhantom: return UIColor(red: 0.86, green: 0.96, blue: 0.22, alpha: 1.0)
        }
    }

    var eyeUIColor: UIColor {
        switch self {
        case .midnightClay: return UIColor(red: 1.0, green: 0.86, blue: 0.45, alpha: 1.0)
        case .slateGhost: return UIColor(red: 0.35, green: 0.92, blue: 1.0, alpha: 1.0)
        case .emberRonin: return UIColor(red: 1.0, green: 0.55, blue: 0.22, alpha: 1.0)
        case .glacierShinobi: return UIColor(red: 0.62, green: 0.94, blue: 1.0, alpha: 1.0)
        case .voltPhantom: return UIColor(red: 0.90, green: 1.0, blue: 0.30, alpha: 1.0)
        }
    }

    var skinToneUIColor: UIColor {
        UIColor(red: 0.88, green: 0.74, blue: 0.62, alpha: 1.0)
    }

    var primaryColor: Color { Color(uiColor: primaryUIColor) }
    var secondaryColor: Color { Color(uiColor: secondaryUIColor) }
}

// MARK: - Between-Floor Roguelike Perks

enum RunPerk: String, CaseIterable, Identifiable, Codable, Hashable {
    case silentSpeed
    case smokeOnRelease
    case coinMagnet
    case quickCooldown
    case extendedReach
    case ghostStep
    case comboMaster
    case blackoutAmp

    var id: String { rawValue }

    var title: String {
        switch self {
        case .silentSpeed: return "+25% Silent Speed"
        case .smokeOnRelease: return "Smoke on Release"
        case .coinMagnet: return "Wider Coin Magnet"
        case .quickCooldown: return "Overclocked Skill"
        case .extendedReach: return "Shadow Reach"
        case .ghostStep: return "Ghost Step"
        case .comboMaster: return "Chain Momentum"
        case .blackoutAmp: return "Grid Saboteur"
        }
    }

    var description: String {
        switch self {
        case .silentSpeed: return "Move 25% faster while staying quiet."
        case .smokeOnRelease: return "Lifting your thumb drops a 2.5s stealth smoke puff (6s CD)."
        case .coinMagnet: return "Pull cash orbs from 2.5× range and earn +20% cash."
        case .quickCooldown: return "Active elemental skill recharges 25% faster."
        case .extendedReach: return "+20% auto-strike takedown range."
        case .ghostStep: return "Silent on metal grates & +25% faster cover hide."
        case .comboMaster: return "+3s combo decay window & bigger combo steps."
        case .blackoutAmp: return "Fuse box blackouts last +4s and stun nearby drones."
        }
    }

    var icon: String {
        switch self {
        case .silentSpeed: return "figure.run"
        case .smokeOnRelease: return "smoke.fill"
        case .coinMagnet: return "dollarsign.circle.fill"
        case .quickCooldown: return "timer"
        case .extendedReach: return "scope"
        case .ghostStep: return "shoeprints.fill"
        case .comboMaster: return "bolt.horizontal.circle.fill"
        case .blackoutAmp: return "lightbulb.slash.fill"
        }
    }

    var tint: Color {
        switch self {
        case .silentSpeed: return Color(red: 0.35, green: 0.88, blue: 0.72)
        case .smokeOnRelease: return Color(red: 0.68, green: 0.76, blue: 0.88)
        case .coinMagnet: return Color(red: 1.0, green: 0.80, blue: 0.25)
        case .quickCooldown: return Color(red: 0.45, green: 0.72, blue: 1.0)
        case .extendedReach: return Color(red: 1.0, green: 0.45, blue: 0.45)
        case .ghostStep: return Color(red: 0.62, green: 0.56, blue: 1.0)
        case .comboMaster: return Color(red: 1.0, green: 0.62, blue: 0.24)
        case .blackoutAmp: return Color(red: 0.96, green: 0.88, blue: 0.32)
        }
    }
}

// MARK: - Equipped Loadout Snapshot (Strict 1-1-1 Rule)

struct EquippedLoadout: Equatable, Codable {
    var skin: SkinType
    var weapon: WeaponType
    var element: ElementType

    static let starter = EquippedLoadout(
        skin: .midnightClay,
        weapon: .katana,
        element: .fire
    )
}

// MARK: - Enemies, Floors & Objectives

enum EnemyArchetype: String, Codable, Hashable {
    case patrolGuard
    case laserSniper
    case shieldGuard
    case detectorDrone
    case bossWarden

    var displayName: String {
        switch self {
        case .patrolGuard: return "Patrol Guard"
        case .laserSniper: return "Laser Sniper"
        case .shieldGuard: return "Shield Guard"
        case .detectorDrone: return "Detector Drone"
        case .bossWarden: return "Obsidian Warden"
        }
    }

    var cashReward: Int {
        switch self {
        case .patrolGuard: return 90
        case .laserSniper: return 120
        case .shieldGuard: return 145
        case .detectorDrone: return 110
        case .bossWarden: return 500
        }
    }

    var xpReward: Int {
        switch self {
        case .patrolGuard: return 22
        case .laserSniper: return 30
        case .shieldGuard: return 36
        case .detectorDrone: return 28
        case .bossWarden: return 140
        }
    }
}

enum FloorObjectiveType: Equatable {
    case elimination(targetKOs: Int)
    case dataHeist(targetHacks: Int)
    case hybrid(targetKOs: Int, targetHacks: Int)
    case bossTakedown
}

struct FloorObjectiveProgress: Equatable {
    var type: FloorObjectiveType
    var currentKOs: Int = 0
    var currentHacks: Int = 0
    var bossDefeated: Bool = false

    var isComplete: Bool {
        switch type {
        case .elimination(let targetKOs):
            return currentKOs >= targetKOs
        case .dataHeist(let targetHacks):
            return currentHacks >= targetHacks
        case .hybrid(let targetKOs, let targetHacks):
            return currentKOs >= targetKOs && currentHacks >= targetHacks
        case .bossTakedown:
            return bossDefeated
        }
    }

    var hudLabel: String {
        if isComplete {
            return "GOAL: REACH EXIT"
        }
        switch type {
        case .elimination(let targetKOs):
            return "GOAL: KO \(min(currentKOs, targetKOs))/\(targetKOs)"
        case .dataHeist(let targetHacks):
            return "GOAL: HACK \(min(currentHacks, targetHacks))/\(targetHacks)"
        case .hybrid(let targetKOs, let targetHacks):
            return "GOAL: KO \(min(currentKOs, targetKOs))/\(targetKOs) - HACK \(min(currentHacks, targetHacks))/\(targetHacks)"
        case .bossTakedown:
            return "GOAL: DEFEAT WARDEN"
        }
    }

    var isDataHeistEligibleForGhostBonus: Bool {
        switch type {
        case .dataHeist, .hybrid, .elimination:
            return true
        case .bossTakedown:
            return false
        }
    }
}

enum ZoneTheme: String, CaseIterable {
    case atrium = "ATRIUM"
    case serverVault = "SERVER VAULT"
    case glassLab = "GLASS LAB"
    case executiveWing = "EXEC WING"
    case penthouse = "PENTHOUSE"

    var accentUIColor: UIColor {
        switch self {
        case .atrium: return UIColor(red: 0.30, green: 0.72, blue: 0.96, alpha: 1.0)
        case .serverVault: return UIColor(red: 0.22, green: 0.88, blue: 0.72, alpha: 1.0)
        case .glassLab: return UIColor(red: 0.56, green: 0.78, blue: 1.0, alpha: 1.0)
        case .executiveWing: return UIColor(red: 0.94, green: 0.68, blue: 0.34, alpha: 1.0)
        case .penthouse: return UIColor(red: 0.96, green: 0.32, blue: 0.42, alpha: 1.0)
        }
    }

    var ambientLightColor: UIColor {
        switch self {
        case .atrium: return UIColor(red: 0.16, green: 0.20, blue: 0.28, alpha: 1.0)
        case .serverVault: return UIColor(red: 0.12, green: 0.20, blue: 0.24, alpha: 1.0)
        case .glassLab: return UIColor(red: 0.16, green: 0.22, blue: 0.30, alpha: 1.0)
        case .executiveWing: return UIColor(red: 0.20, green: 0.18, blue: 0.22, alpha: 1.0)
        case .penthouse: return UIColor(red: 0.22, green: 0.14, blue: 0.20, alpha: 1.0)
        }
    }
}

// MARK: - Run Summary Data

struct RunSummary {
    let victory: Bool
    let floorsCleared: Int
    let totalFloors: Int
    let cashEarned: Int
    let xpEarned: Int
    let kos: Int
    let hacks: Int
    let ghostFloors: Int
    let maxCombo: Double
    let levelsGained: Int
    let newLevel: Int
    let failureReason: String?
}
