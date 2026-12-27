import SceneKit
import UIKit
import simd

// MARK: - Modular Floor Data Models

struct WallCollider {
    let minX: Float
    let maxX: Float
    let minZ: Float
    let maxZ: Float
    let blocksVision: Bool
    let isGlass: Bool

    func expanded(by radius: Float) -> WallCollider {
        WallCollider(
            minX: minX - radius,
            maxX: maxX + radius,
            minZ: minZ - radius,
            maxZ: maxZ + radius,
            blocksVision: blocksVision,
            isGlass: isGlass
        )
    }

    func contains(x: Float, z: Float) -> Bool {
        x >= minX && x <= maxX && z >= minZ && z <= maxZ
    }
}

struct FloorZoneRect {
    let minX: Float
    let maxX: Float
    let minZ: Float
    let maxZ: Float

    func contains(_ p: SIMD3<Float>) -> Bool {
        p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ
    }
}

final class EnemyEntity {
    let id = UUID()
    let archetype: EnemyArchetype
    let rig: ClayCharacterFactory.RigNodes
    var position: SIMD3<Float>
    var yaw: Float
    var waypoints: [SIMD3<Float>]
    var currentWaypointIndex: Int = 0
    var patrolSpeed: Float
    var visionRange: Float
    var visionHalfAngle: Float // Radians
    var isAlive: Bool = true
    var health: Int
    var maxHealth: Int

    var stunRemaining: TimeInterval = 0
    var chillRemaining: TimeInterval = 0
    var burnRemaining: TimeInterval = 0
    var burnTickAccumulator: TimeInterval = 0
    var suspicion: Float = 0.0
    var investigateTarget: SIMD3<Float>? = nil
    var investigateTimer: TimeInterval = 0.0
    var sweepBaseYaw: Float
    var sweepAngle: Float
    var sweepSpeed: Float
    var sweepPhase: Float = 0.0
    var sonarCooldown: TimeInterval = 3.2
    var walkPhase: Float = 0.0
    var bossPhaseTimer: TimeInterval = 4.5

    var visionConeNode: SCNNode?
    var visionConeMaterial: SCNMaterial?
    var laserBeamNode: SCNNode?

    init(
        archetype: EnemyArchetype,
        rig: ClayCharacterFactory.RigNodes,
        position: SIMD3<Float>,
        yaw: Float,
        waypoints: [SIMD3<Float>],
        patrolSpeed: Float,
        visionRange: Float,
        visionHalfAngle: Float,
        sweepAngle: Float = 0.0,
        sweepSpeed: Float = 0.85
    ) {
        self.archetype = archetype
        self.rig = rig
        self.position = position
        self.yaw = yaw
        self.waypoints = waypoints
        self.patrolSpeed = patrolSpeed
        self.visionRange = visionRange
        self.visionHalfAngle = visionHalfAngle
        self.sweepBaseYaw = yaw
        self.sweepAngle = sweepAngle
        self.sweepSpeed = sweepSpeed
        self.maxHealth = (archetype == .bossWarden) ? 4 : 1
        self.health = self.maxHealth
    }

    var isStunned: Bool { stunRemaining > 0.01 }
    var isChilled: Bool { chillRemaining > 0.01 }
    var hasFrontShield: Bool {
        (archetype == .shieldGuard || archetype == .bossWarden) && !isStunned
    }
}

final class FuseBoxProp {
    let position: SIMD3<Float>
    let node: SCNNode
    let indicatorNode: SCNNode
    var isTriggered: Bool = false
    var rechargeTimer: TimeInterval = 0.0
    let canRecharge: Bool

    init(position: SIMD3<Float>, node: SCNNode, indicatorNode: SCNNode, canRecharge: Bool = false) {
        self.position = position
        self.node = node
        self.indicatorNode = indicatorNode
        self.canRecharge = canRecharge
    }
}

final class AirVentProp {
    let id: Int
    let linkedID: Int
    let position: SIMD3<Float>
    let node: SCNNode

    init(id: Int, linkedID: Int, position: SIMD3<Float>, node: SCNNode) {
        self.id = id
        self.linkedID = linkedID
        self.position = position
        self.node = node
    }
}

final class TerminalProp {
    let position: SIMD3<Float>
    let node: SCNNode
    let screenNode: SCNNode
    let progressRingNode: SCNNode
    var progress: Float = 0.0
    var isHacked: Bool = false

    init(position: SIMD3<Float>, node: SCNNode, screenNode: SCNNode, progressRingNode: SCNNode) {
        self.position = position
        self.node = node
        self.screenNode = screenNode
        self.progressRingNode = progressRingNode
    }
}

final class LaserGridProp {
    let start: SIMD3<Float>
    let end: SIMD3<Float>
    let beamNode: SCNNode
    let cycleDuration: TimeInterval
    let activeFraction: Double
    var phaseOffset: TimeInterval
    var isActive: Bool = true

    init(
        start: SIMD3<Float>,
        end: SIMD3<Float>,
        beamNode: SCNNode,
        cycleDuration: TimeInterval,
        activeFraction: Double = 0.65,
        phaseOffset: TimeInterval = 0
    ) {
        self.start = start
        self.end = end
        self.beamNode = beamNode
        self.cycleDuration = cycleDuration
        self.activeFraction = activeFraction
        self.phaseOffset = phaseOffset
    }
}

final class CashOrbEntity {
    let node: SCNNode
    var position: SIMD3<Float>
    let value: Int
    var age: Float = 0
    var isCollected: Bool = false

    init(node: SCNNode, position: SIMD3<Float>, value: Int) {
        self.node = node
        self.position = position
        self.value = value
    }
}

struct GeneratedFloor {
    let floorIndex: Int
    let theme: ZoneTheme
    let objectiveType: FloorObjectiveType
    let rootNode: SCNNode
    let width: Float
    let depth: Float
    let playerSpawn: SIMD3<Float>
    let exitPosition: SIMD3<Float>
    let exitRingNode: SCNNode
    let exitBeaconNode: SCNNode
    let walls: [WallCollider]
    let metalGrates: [FloorZoneRect]
    let silentCarpets: [FloorZoneRect]
    let enemies: [EnemyEntity]
    let fuseBoxes: [FuseBoxProp]
    let airVents: [AirVentProp]
    let terminals: [TerminalProp]
    let laserGrids: [LaserGridProp]
}

// MARK: - Modular Architectural 3D Floor Generator

enum LevelGenerator {

    static func generateFloor(index: Int, contractSeed: Int) -> GeneratedFloor {
        switch index {
        case 1:
            return buildAtriumFloor(seed: contractSeed)
        case 2:
            return buildServerVaultFloor(seed: contractSeed)
        case 3:
            return buildGlassLabFloor(seed: contractSeed)
        case 4:
            return buildExecutiveWingFloor(seed: contractSeed)
        default:
            return buildPenthouseBossFloor(seed: contractSeed)
        }
    }

    // MARK: - Floor 1: ATRIUM (Elimination Intro)

    private static func buildAtriumFloor(seed: Int) -> GeneratedFloor {
        let b = FloorBuilder(floorIndex: 1, theme: .atrium, width: 20, depth: 26, objective: .elimination(targetKOs: 4))
        b.addPerimeterWalls()

        // Architectural polished concrete pillars & reception islands
        b.addSolidWall(center: SIMD3(-4.8, 0, 5.5), size: SIMD3(4.2, 2.5, 1.1))
        b.addSolidWall(center: SIMD3(4.8, 0, 5.5), size: SIMD3(4.2, 2.5, 1.1))
        b.addWalnutDesk(center: SIMD3(0, 0, 1.8), size: SIMD3(4.4, 1.25, 1.4))

        // Mid glass partitions creating crisp sightlines & flanking routes
        b.addGlassPartition(center: SIMD3(-4.6, 0, -2.6), size: SIMD3(5.2, 2.4, 0.25))
        b.addGlassPartition(center: SIMD3(4.6, 0, -2.6), size: SIMD3(5.2, 2.4, 0.25))

        // Upper concrete cover blocks
        b.addSolidWall(center: SIMD3(-3.4, 0, -7.8), size: SIMD3(2.4, 2.5, 2.2))
        b.addSolidWall(center: SIMD3(3.4, 0, -7.8), size: SIMD3(2.4, 2.5, 2.2))

        // Silent carpet center aisle & noisy side metal grates
        b.addSilentCarpet(center: SIMD3(0, 0, 6.2), width: 3.4, depth: 8.0)
        b.addMetalGrate(center: SIMD3(-7.6, 0, -2.5), width: 2.6, depth: 4.5)
        b.addMetalGrate(center: SIMD3(7.6, 0, -2.5), width: 2.6, depth: 4.5)

        // Interactive props
        b.addFuseBox(at: SIMD3(-8.4, 0, 4.2))
        b.addAirVentPair(a: SIMD3(-8.0, 0, 1.0), b: SIMD3(-8.0, 0, -6.2), idA: 1, idB: 2)

        // Enemies (4 Patrol Guards with distinct overlapping lanes)
        let phaseFlip: Float = (seed % 2 == 0) ? 1.0 : -1.0
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-6.0 * phaseFlip, 0, 3.0), SIMD3(6.0 * phaseFlip, 0, 3.0)],
            speed: 2.1,
            visionRange: 6.4,
            halfAngle: 0.44
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-6.2, 0, -0.5), SIMD3(-1.5, 0, -0.5), SIMD3(-1.5, 0, -5.5)],
            speed: 2.2,
            visionRange: 6.4,
            halfAngle: 0.44
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(6.2, 0, -5.5), SIMD3(1.8, 0, -5.5), SIMD3(1.8, 0, -0.5)],
            speed: 2.2,
            visionRange: 6.4,
            halfAngle: 0.44
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-5.0, 0, -10.0), SIMD3(5.0, 0, -10.0)],
            speed: 2.35,
            visionRange: 6.6,
            halfAngle: 0.46
        )

        return b.finish(playerSpawn: SIMD3(0, 0, 10.6), exitPosition: SIMD3(0, 0, -11.2))
    }

    // MARK: - Floor 2: SERVER VAULT (Data Heist — Ghost Bonus Friendly)

    private static func buildServerVaultFloor(seed: Int) -> GeneratedFloor {
        let b = FloorBuilder(floorIndex: 2, theme: .serverVault, width: 22, depth: 28, objective: .dataHeist(targetHacks: 2))
        b.addPerimeterWalls()

        // Rows of modern glowing server racks
        b.addServerRackCluster(center: SIMD3(-5.2, 0, 6.0), size: SIMD3(3.4, 2.4, 1.4))
        b.addServerRackCluster(center: SIMD3(5.2, 0, 6.0), size: SIMD3(3.4, 2.4, 1.4))
        b.addServerRackCluster(center: SIMD3(0.0, 0, 0.8), size: SIMD3(5.6, 2.4, 1.4))
        b.addServerRackCluster(center: SIMD3(-5.8, 0, -4.6), size: SIMD3(3.6, 2.4, 1.4))
        b.addServerRackCluster(center: SIMD3(5.8, 0, -4.6), size: SIMD3(3.6, 2.4, 1.4))
        b.addSolidWall(center: SIMD3(0, 0, -9.2), size: SIMD3(4.2, 2.5, 1.0))

        // Noisy metal cooling grates around server aisles + silent carpet flanks
        b.addMetalGrate(center: SIMD3(0, 0, 4.0), width: 5.5, depth: 3.0)
        b.addMetalGrate(center: SIMD3(0, 0, -3.5), width: 4.5, depth: 3.6)
        b.addSilentCarpet(center: SIMD3(-9.0, 0, 0.5), width: 2.2, depth: 11.0)
        b.addSilentCarpet(center: SIMD3(9.0, 0, 0.5), width: 2.2, depth: 11.0)

        // Interactive Props
        b.addTerminal(at: SIMD3(-5.8, 0, -2.5))
        b.addTerminal(at: SIMD3(5.8, 0, -2.5))
        b.addFuseBox(at: SIMD3(9.4, 0, 7.6))
        b.addAirVentPair(a: SIMD3(-9.2, 0, 8.2), b: SIMD3(-9.2, 0, -8.4), idA: 1, idB: 2)

        // Enemies: 2 Patrol Guards + 2 Detector Drones
        let dir: Float = (seed % 2 == 0) ? 1 : -1
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-8.0 * dir, 0, 3.2), SIMD3(8.0 * dir, 0, 3.2)],
            speed: 2.3,
            visionRange: 6.5,
            halfAngle: 0.44
        )
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(-6.0, 0, -1.2), SIMD3(-1.4, 0, -1.2), SIMD3(-1.4, 0, -7.2), SIMD3(-6.0, 0, -7.2)],
            speed: 2.2,
            visionRange: 5.2,
            halfAngle: 0.48
        )
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(6.0, 0, -7.2), SIMD3(1.4, 0, -7.2), SIMD3(1.4, 0, -1.2), SIMD3(6.0, 0, -1.2)],
            speed: 2.2,
            visionRange: 5.2,
            halfAngle: 0.48
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-7.0, 0, -11.2), SIMD3(7.0, 0, -11.2)],
            speed: 2.4,
            visionRange: 6.8,
            halfAngle: 0.45
        )

        return b.finish(playerSpawn: SIMD3(0, 0, 11.6), exitPosition: SIMD3(0, 0, -12.4))
    }

    // MARK: - Floor 3: GLASS LAB (Hybrid KO + Hack, Laser Snipers & Laser Grids)

    private static func buildGlassLabFloor(seed: Int) -> GeneratedFloor {
        let b = FloorBuilder(floorIndex: 3, theme: .glassLab, width: 22, depth: 30, objective: .hybrid(targetKOs: 3, targetHacks: 1))
        b.addPerimeterWalls()

        // Architectural glass chambers + solid concrete core pillars
        b.addSolidWall(center: SIMD3(-4.2, 0, 7.2), size: SIMD3(2.8, 2.5, 1.4))
        b.addSolidWall(center: SIMD3(4.2, 0, 7.2), size: SIMD3(2.8, 2.5, 1.4))

        b.addGlassPartition(center: SIMD3(-5.8, 0, 1.5), size: SIMD3(7.6, 2.5, 0.25))
        b.addGlassPartition(center: SIMD3(5.8, 0, 1.5), size: SIMD3(7.6, 2.5, 0.25))

        b.addSolidWall(center: SIMD3(0, 0, -3.4), size: SIMD3(3.4, 2.5, 3.0))
        b.addGlassPartition(center: SIMD3(-5.8, 0, -8.2), size: SIMD3(6.4, 2.5, 0.25))
        b.addGlassPartition(center: SIMD3(5.8, 0, -8.2), size: SIMD3(6.4, 2.5, 0.25))

        // Floors
        b.addSilentCarpet(center: SIMD3(0, 0, 10.0), width: 3.6, depth: 5.5)
        b.addMetalGrate(center: SIMD3(0, 0, 1.5), width: 4.0, depth: 2.8)
        b.addMetalGrate(center: SIMD3(0, 0, -8.2), width: 4.4, depth: 2.6)

        // Laser grids guarding central gaps
        b.addLaserGrid(start: SIMD3(-2.0, 0, 1.5), end: SIMD3(2.0, 0, 1.5), cycle: 4.2, phase: 0.0)
        b.addLaserGrid(start: SIMD3(-2.6, 0, -8.2), end: SIMD3(2.6, 0, -8.2), cycle: 4.6, phase: 1.8)

        // Props
        b.addTerminal(at: SIMD3(0, 0, -6.0))
        b.addFuseBox(at: SIMD3(-9.4, 0, 4.2))
        b.addAirVentPair(a: SIMD3(9.2, 0, 5.2), b: SIMD3(9.2, 0, -1.8), idA: 1, idB: 2)
        b.addAirVentPair(a: SIMD3(-9.2, 0, -4.4), b: SIMD3(-9.2, 0, -11.2), idA: 3, idB: 4)

        // Enemies: 2 Laser Snipers, 2 Patrol Guards, 1 Shield Guard
        let sniperYawA: Float = (seed % 2 == 0) ? 0.35 : -0.35
        b.addEnemy(
            .laserSniper,
            waypoints: [SIMD3(-6.4, 0, -1.2)],
            speed: 0.0,
            visionRange: 10.5,
            halfAngle: 0.14,
            initialYaw: Float.pi + sniperYawA,
            sweepAngle: 0.62,
            sweepSpeed: 0.72
        )
        b.addEnemy(
            .laserSniper,
            waypoints: [SIMD3(6.4, 0, -10.8)],
            speed: 0.0,
            visionRange: 10.5,
            halfAngle: 0.14,
            initialYaw: Float.pi - 0.3,
            sweepAngle: 0.58,
            sweepSpeed: 0.78
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-7.4, 0, 4.6), SIMD3(7.4, 0, 4.6)],
            speed: 2.35,
            visionRange: 6.4,
            halfAngle: 0.44
        )
        b.addEnemy(
            .shieldGuard,
            waypoints: [SIMD3(5.2, 0, -1.2), SIMD3(5.2, 0, -6.2)],
            speed: 1.85,
            visionRange: 6.0,
            halfAngle: 0.46
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-5.8, 0, -11.2), SIMD3(2.8, 0, -11.2)],
            speed: 2.4,
            visionRange: 6.5,
            halfAngle: 0.45
        )

        return b.finish(playerSpawn: SIMD3(0, 0, 12.8), exitPosition: SIMD3(0, 0, -13.4))
    }

    // MARK: - Floor 4: EXECUTIVE WING (High Security — Shield Guards, Snipers, Drones)

    private static func buildExecutiveWingFloor(seed: Int) -> GeneratedFloor {
        let b = FloorBuilder(floorIndex: 4, theme: .executiveWing, width: 24, depth: 32, objective: .hybrid(targetKOs: 4, targetHacks: 2))
        b.addPerimeterWalls()

        // Walnut desks, concrete partitions & server hubs
        b.addWalnutDesk(center: SIMD3(-5.5, 0, 8.2), size: SIMD3(4.2, 1.35, 1.5))
        b.addWalnutDesk(center: SIMD3(5.5, 0, 8.2), size: SIMD3(4.2, 1.35, 1.5))

        b.addSolidWall(center: SIMD3(-6.2, 0, 2.2), size: SIMD3(4.6, 2.6, 1.2))
        b.addSolidWall(center: SIMD3(6.2, 0, 2.2), size: SIMD3(4.6, 2.6, 1.2))
        b.addServerRackCluster(center: SIMD3(0, 0, -1.8), size: SIMD3(4.4, 2.5, 1.6))

        b.addGlassPartition(center: SIMD3(-6.8, 0, -6.8), size: SIMD3(6.2, 2.5, 0.25))
        b.addGlassPartition(center: SIMD3(6.8, 0, -6.8), size: SIMD3(6.2, 2.5, 0.25))
        b.addSolidWall(center: SIMD3(0, 0, -10.8), size: SIMD3(5.2, 2.6, 1.2))

        // Flooring
        b.addSilentCarpet(center: SIMD3(0, 0, 9.0), width: 4.0, depth: 9.0)
        b.addSilentCarpet(center: SIMD3(0, 0, -5.8), width: 4.2, depth: 6.4)
        b.addMetalGrate(center: SIMD3(-9.6, 0, 2.2), width: 2.6, depth: 5.5)
        b.addMetalGrate(center: SIMD3(9.6, 0, 2.2), width: 2.6, depth: 5.5)

        // Lasers
        b.addLaserGrid(start: SIMD3(-3.8, 0, 2.2), end: SIMD3(3.8, 0, 2.2), cycle: 4.0, phase: 0.4)
        b.addLaserGrid(start: SIMD3(-3.6, 0, -6.8), end: SIMD3(3.6, 0, -6.8), cycle: 4.4, phase: 2.1)

        // Interactive Props
        b.addTerminal(at: SIMD3(-8.2, 0, -2.0))
        b.addTerminal(at: SIMD3(8.2, 0, -2.0))
        b.addFuseBox(at: SIMD3(-10.4, 0, 7.0))
        b.addFuseBox(at: SIMD3(10.4, 0, -4.4))
        b.addAirVentPair(a: SIMD3(10.2, 0, 8.8), b: SIMD3(10.2, 0, -9.4), idA: 1, idB: 2)

        // Enemies (6 tough threats)
        let flip: Float = (seed % 2 == 0) ? 1.0 : -1.0
        b.addEnemy(
            .shieldGuard,
            waypoints: [SIMD3(-6.2 * flip, 0, 5.2), SIMD3(6.2 * flip, 0, 5.2)],
            speed: 1.9,
            visionRange: 6.2,
            halfAngle: 0.46
        )
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(-5.0, 0, -0.2), SIMD3(-5.0, 0, -5.0), SIMD3(-9.2, 0, -5.0), SIMD3(-9.2, 0, -0.2)],
            speed: 2.35,
            visionRange: 5.4,
            halfAngle: 0.50
        )
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(5.0, 0, -5.0), SIMD3(5.0, 0, -0.2), SIMD3(9.2, 0, -0.2), SIMD3(9.2, 0, -5.0)],
            speed: 2.35,
            visionRange: 5.4,
            halfAngle: 0.50
        )
        b.addEnemy(
            .laserSniper,
            waypoints: [SIMD3(-7.6, 0, -9.2)],
            speed: 0.0,
            visionRange: 11.0,
            halfAngle: 0.14,
            initialYaw: Float.pi + 0.45,
            sweepAngle: 0.65,
            sweepSpeed: 0.85
        )
        b.addEnemy(
            .shieldGuard,
            waypoints: [SIMD3(5.5, 0, -9.2), SIMD3(5.5, 0, -13.0), SIMD3(-5.5, 0, -13.0)],
            speed: 2.0,
            visionRange: 6.4,
            halfAngle: 0.46
        )
        b.addEnemy(
            .patrolGuard,
            waypoints: [SIMD3(-3.0, 0, -4.6), SIMD3(3.0, 0, -4.6)],
            speed: 2.4,
            visionRange: 6.6,
            halfAngle: 0.45
        )

        return b.finish(playerSpawn: SIMD3(0, 0, 13.6), exitPosition: SIMD3(0, 0, -14.2))
    }

    // MARK: - Floor 5: PENTHOUSE BOSS (Obsidian Warden Mini-Boss)

    private static func buildPenthouseBossFloor(seed: Int) -> GeneratedFloor {
        let b = FloorBuilder(floorIndex: 5, theme: .penthouse, width: 24, depth: 28, objective: .bossTakedown)
        b.addPerimeterWalls()

        // Symmetrical modern tactical cover pillars around boss arena
        b.addSolidWall(center: SIMD3(-5.8, 0, 4.6), size: SIMD3(2.4, 2.8, 2.4))
        b.addSolidWall(center: SIMD3(5.8, 0, 4.6), size: SIMD3(2.4, 2.8, 2.4))
        b.addSolidWall(center: SIMD3(-5.8, 0, -4.6), size: SIMD3(2.4, 2.8, 2.4))
        b.addSolidWall(center: SIMD3(5.8, 0, -4.6), size: SIMD3(2.4, 2.8, 2.4))

        // Glass railings along outer lounge flanks
        b.addGlassPartition(center: SIMD3(-9.6, 0, 0), size: SIMD3(0.25, 2.2, 8.6))
        b.addGlassPartition(center: SIMD3(9.6, 0, 0), size: SIMD3(0.25, 2.2, 8.6))

        // Carpet & grates
        b.addSilentCarpet(center: SIMD3(0, 0, 0), width: 6.4, depth: 6.4)
        b.addMetalGrate(center: SIMD3(0, 0, 7.2), width: 6.0, depth: 2.4)
        b.addMetalGrate(center: SIMD3(0, 0, -7.2), width: 6.0, depth: 2.4)

        // Tactical Boss Arena Tools: Rechargeable Fuse Box + Flanking Vents
        b.addFuseBox(at: SIMD3(-10.4, 0, 7.2), canRecharge: true)
        b.addFuseBox(at: SIMD3(10.4, 0, -7.2), canRecharge: true)
        b.addAirVentPair(a: SIMD3(-8.2, 0, 8.2), b: SIMD3(8.2, 0, -8.2), idA: 1, idB: 2)
        b.addAirVentPair(a: SIMD3(8.2, 0, 8.2), b: SIMD3(-8.2, 0, -8.2), idA: 3, idB: 4)

        // Boss: Obsidian Warden patrolling central penthouse diamond
        let startSide: Float = (seed % 2 == 0) ? 1.0 : -1.0
        b.addEnemy(
            .bossWarden,
            waypoints: [
                SIMD3(0, 0, -2.5),
                SIMD3(3.8 * startSide, 0, 0),
                SIMD3(0, 0, 2.5),
                SIMD3(-3.8 * startSide, 0, 0)
            ],
            speed: 2.15,
            visionRange: 8.2,
            halfAngle: 0.56
        )

        // 2 Support Detector Drones orbiting outer perimeter
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(-8.2, 0, -6.5), SIMD3(-8.2, 0, 6.5)],
            speed: 2.3,
            visionRange: 5.0,
            halfAngle: 0.48
        )
        b.addEnemy(
            .detectorDrone,
            waypoints: [SIMD3(8.2, 0, 6.5), SIMD3(8.2, 0, -6.5)],
            speed: 2.3,
            visionRange: 5.0,
            halfAngle: 0.48
        )

        return b.finish(playerSpawn: SIMD3(0, 0, 11.4), exitPosition: SIMD3(0, 0, -12.0))
    }

    // MARK: - Vision Cone 3D Fan Mesh Builder

    static func makeVisionConeNode(
        range: Float,
        halfAngle: Float,
        color: UIColor = UIColor(red: 1.0, green: 0.88, blue: 0.24, alpha: 0.34),
        segments: Int = 18
    ) -> (node: SCNNode, material: SCNMaterial) {
        var vertices: [SCNVector3] = [SCNVector3(0, 0.055, 0)]
        var indices: [Int32] = []

        for i in 0...segments {
            let t = Float(i) / Float(segments)
            let angle = -halfAngle + (2.0 * halfAngle) * t
            // Forward is -Z in character local space
            let x = sin(angle) * range
            let z = -cos(angle) * range
            vertices.append(SCNVector3(x, 0.055, z))
        }

        for i in 1...segments {
            indices.append(0)
            indices.append(Int32(i + 1))
            indices.append(Int32(i))
        }

        let source = SCNGeometrySource(vertices: vertices)
        let element = SCNGeometryElement(indices: indices, primitiveType: .triangles)
        let geometry = SCNGeometry(sources: [source], elements: [element])

        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = color
        mat.emission.contents = color
        mat.emission.intensity = 0.85
        mat.isDoubleSided = true
        mat.writesToDepthBuffer = false
        mat.blendMode = .add
        geometry.materials = [mat]

        let node = SCNNode(geometry: geometry)
        node.name = "vision_cone"
        return (node, mat)
    }
}

// MARK: - Internal Architectural Floor Builder

private final class FloorBuilder {
    let floorIndex: Int
    let theme: ZoneTheme
    let width: Float
    let depth: Float
    let objective: FloorObjectiveType
    let rootNode = SCNNode()

    var walls: [WallCollider] = []
    var metalGrates: [FloorZoneRect] = []
    var silentCarpets: [FloorZoneRect] = []
    var enemies: [EnemyEntity] = []
    var fuseBoxes: [FuseBoxProp] = []
    var airVents: [AirVentProp] = []
    var terminals: [TerminalProp] = []
    var laserGrids: [LaserGridProp] = []

    private let tex = ProceduralTextureFactory.shared

    init(floorIndex: Int, theme: ZoneTheme, width: Float, depth: Float, objective: FloorObjectiveType) {
        self.floorIndex = floorIndex
        self.theme = theme
        self.width = width
        self.depth = depth
        self.objective = objective
        buildBaseSlab()
    }

    private func buildBaseSlab() {
        // Dark slate architectural floor slab
        let floorGeo = SCNBox(width: CGFloat(width), height: 0.4, length: CGFloat(depth), chamferRadius: 0.0)
        floorGeo.materials = [tex.darkSlateFloorMaterial(tileRepeatX: width / 2.6, tileRepeatZ: depth / 2.6)]
        let floorNode = SCNNode(geometry: floorGeo)
        floorNode.position = SCNVector3(0, -0.2, 0)
        rootNode.addChildNode(floorNode)

        // Sleek glowing perimeter baseboard accent strip
        let stripMat = tex.glowingMaterial(color: theme.accentUIColor, intensity: 0.65, opacity: 0.85)
        let stripN = SCNNode(geometry: SCNBox(width: CGFloat(width - 0.8), height: 0.06, length: 0.08, chamferRadius: 0.02))
        stripN.geometry?.materials = [stripMat]
        stripN.position = SCNVector3(0, 0.06, -depth / 2 + 0.42)
        rootNode.addChildNode(stripN)

        let stripS = SCNNode(geometry: SCNBox(width: CGFloat(width - 0.8), height: 0.06, length: 0.08, chamferRadius: 0.02))
        stripS.geometry?.materials = [stripMat]
        stripS.position = SCNVector3(0, 0.06, depth / 2 - 0.42)
        rootNode.addChildNode(stripS)
    }

    func addPerimeterWalls() {
        let wallH: Float = 2.6
        let wallT: Float = 0.7
        // North
        addSolidWall(center: SIMD3(0, 0, -depth / 2 - wallT / 2 + 0.35), size: SIMD3(width + wallT * 2, wallH, wallT))
        // South (slightly lower so front-facing camera never clips walls!)
        addSolidWall(center: SIMD3(0, 0, depth / 2 + wallT / 2 - 0.35), size: SIMD3(width + wallT * 2, 0.95, wallT))
        // West
        addSolidWall(center: SIMD3(-width / 2 - wallT / 2 + 0.35, 0, 0), size: SIMD3(wallT, wallH, depth))
        // East
        addSolidWall(center: SIMD3(width / 2 + wallT / 2 - 0.35, 0, 0), size: SIMD3(wallT, wallH, depth))
    }

    func addSolidWall(center: SIMD3<Float>, size: SIMD3<Float>) {
        let geo = SCNBox(width: CGFloat(size.x), height: CGFloat(size.y), length: CGFloat(size.z), chamferRadius: 0.06)
        geo.materials = [tex.polishedConcreteWallMaterial(repeatX: max(1, size.x / 3.0), repeatY: max(1, size.y / 2.4))]
        let node = SCNNode(geometry: geo)
        node.position = SCNVector3(center.x, size.y / 2, center.z)
        rootNode.addChildNode(node)

        // Subtle dark metallic architectural top cap trim
        let cap = SCNNode(geometry: SCNBox(width: CGFloat(size.x + 0.04), height: 0.08, length: CGFloat(size.z + 0.04), chamferRadius: 0.02))
        cap.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.16, green: 0.18, blue: 0.22, alpha: 1.0), roughness: 0.4)]
        cap.position = SCNVector3(center.x, size.y + 0.03, center.z)
        rootNode.addChildNode(cap)

        walls.append(WallCollider(
            minX: center.x - size.x / 2,
            maxX: center.x + size.x / 2,
            minZ: center.z - size.z / 2,
            maxZ: center.z + size.z / 2,
            blocksVision: true,
            isGlass: false
        ))
    }

    func addGlassPartition(center: SIMD3<Float>, size: SIMD3<Float>) {
        let glassGeo = SCNBox(width: CGFloat(size.x), height: CGFloat(size.y), length: CGFloat(size.z), chamferRadius: 0.02)
        glassGeo.materials = [tex.glassPartitionMaterial()]
        let glassNode = SCNNode(geometry: glassGeo)
        glassNode.position = SCNVector3(center.x, size.y / 2, center.z)
        rootNode.addChildNode(glassNode)

        // Brushed aluminum architectural frame top/bottom & mullions
        let frameMat = tex.metalMaterial(color: UIColor(red: 0.34, green: 0.38, blue: 0.44, alpha: 1.0), roughness: 0.32)
        let topRail = SCNNode(geometry: SCNBox(width: CGFloat(size.x + 0.08), height: 0.10, length: CGFloat(size.z + 0.08), chamferRadius: 0.02))
        topRail.geometry?.materials = [frameMat]
        topRail.position = SCNVector3(center.x, size.y, center.z)
        rootNode.addChildNode(topRail)

        let botRail = SCNNode(geometry: SCNBox(width: CGFloat(size.x + 0.08), height: 0.14, length: CGFloat(size.z + 0.08), chamferRadius: 0.02))
        botRail.geometry?.materials = [frameMat]
        botRail.position = SCNVector3(center.x, 0.07, center.z)
        rootNode.addChildNode(botRail)

        // Glass blocks movement, guards CAN see through it!
        walls.append(WallCollider(
            minX: center.x - size.x / 2,
            maxX: center.x + size.x / 2,
            minZ: center.z - size.z / 2,
            maxZ: center.z + size.z / 2,
            blocksVision: false,
            isGlass: true
        ))
    }

    func addWalnutDesk(center: SIMD3<Float>, size: SIMD3<Float>) {
        let baseGeo = SCNBox(width: CGFloat(size.x), height: CGFloat(size.y), length: CGFloat(size.z), chamferRadius: 0.08)
        baseGeo.materials = [tex.walnutWoodMaterial()]
        let node = SCNNode(geometry: baseGeo)
        node.position = SCNVector3(center.x, size.y / 2, center.z)
        rootNode.addChildNode(node)

        // Sleek dark slate tabletop
        let top = SCNNode(geometry: SCNBox(width: CGFloat(size.x + 0.12), height: 0.10, length: CGFloat(size.z + 0.12), chamferRadius: 0.03))
        top.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.14, green: 0.16, blue: 0.20, alpha: 1.0), roughness: 0.26)]
        top.position = SCNVector3(center.x, size.y + 0.04, center.z)
        rootNode.addChildNode(top)

        // Low cover blocks vision when hiding behind it and blocks movement
        walls.append(WallCollider(
            minX: center.x - size.x / 2,
            maxX: center.x + size.x / 2,
            minZ: center.z - size.z / 2,
            maxZ: center.z + size.z / 2,
            blocksVision: true,
            isGlass: false
        ))
    }

    func addServerRackCluster(center: SIMD3<Float>, size: SIMD3<Float>) {
        let sideMat = tex.metalMaterial(color: UIColor(red: 0.12, green: 0.14, blue: 0.18, alpha: 1.0), roughness: 0.36)
        let frontMat = tex.serverRackFrontMaterial(ledColor: theme.accentUIColor)

        let geo = SCNBox(width: CGFloat(size.x), height: CGFloat(size.y), length: CGFloat(size.z), chamferRadius: 0.05)
        geo.materials = [frontMat, sideMat, frontMat, sideMat, sideMat, sideMat]
        let node = SCNNode(geometry: geo)
        node.position = SCNVector3(center.x, size.y / 2, center.z)
        rootNode.addChildNode(node)

        walls.append(WallCollider(
            minX: center.x - size.x / 2,
            maxX: center.x + size.x / 2,
            minZ: center.z - size.z / 2,
            maxZ: center.z + size.z / 2,
            blocksVision: true,
            isGlass: false
        ))
    }

    func addMetalGrate(center: SIMD3<Float>, width: Float, depth: Float) {
        let geo = SCNBox(width: CGFloat(width), height: 0.03, length: CGFloat(depth), chamferRadius: 0.01)
        geo.materials = [tex.metalGrateMaterial(repeatX: max(1, width / 1.4), repeatZ: max(1, depth / 1.4))]
        let node = SCNNode(geometry: geo)
        node.position = SCNVector3(center.x, 0.018, center.z)
        rootNode.addChildNode(node)

        metalGrates.append(FloorZoneRect(
            minX: center.x - width / 2,
            maxX: center.x + width / 2,
            minZ: center.z - depth / 2,
            maxZ: center.z + depth / 2
        ))
    }

    func addSilentCarpet(center: SIMD3<Float>, width: Float, depth: Float) {
        let geo = SCNBox(width: CGFloat(width), height: 0.028, length: CGFloat(depth), chamferRadius: 0.01)
        geo.materials = [tex.silentCarpetMaterial(accent: theme.accentUIColor)]
        let node = SCNNode(geometry: geo)
        node.position = SCNVector3(center.x, 0.016, center.z)
        rootNode.addChildNode(node)

        silentCarpets.append(FloorZoneRect(
            minX: center.x - width / 2,
            maxX: center.x + width / 2,
            minZ: center.z - depth / 2,
            maxZ: center.z + depth / 2
        ))
    }

    func addFuseBox(at position: SIMD3<Float>, canRecharge: Bool = false) {
        let container = SCNNode()
        container.position = SCNVector3(position.x, 0, position.z)

        let body = SCNNode(geometry: SCNBox(width: 0.85, height: 1.35, length: 0.55, chamferRadius: 0.06))
        body.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.24, green: 0.27, blue: 0.32, alpha: 1.0), roughness: 0.35)]
        body.position = SCNVector3(0, 0.68, 0)
        container.addChildNode(body)

        let stripe = SCNNode(geometry: SCNBox(width: 0.72, height: 0.14, length: 0.58, chamferRadius: 0.02))
        stripe.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.78, blue: 0.18, alpha: 1.0), intensity: 1.1)]
        stripe.position = SCNVector3(0, 1.04, 0)
        container.addChildNode(stripe)

        // Floor interaction ring
        let ring = SCNNode(geometry: SCNTorus(ringRadius: 0.95, pipeRadius: 0.035))
        ring.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.80, blue: 0.20, alpha: 1.0), intensity: 1.0, opacity: 0.72)]
        ring.position = SCNVector3(0, 0.04, 0)
        container.addChildNode(ring)

        rootNode.addChildNode(container)
        fuseBoxes.append(FuseBoxProp(position: position, node: container, indicatorNode: stripe, canRecharge: canRecharge))
    }

    func addAirVentPair(a: SIMD3<Float>, b: SIMD3<Float>, idA: Int, idB: Int) {
        func makeVent(at pos: SIMD3<Float>) -> SCNNode {
            let container = SCNNode()
            container.position = SCNVector3(pos.x, 0, pos.z)

            let frame = SCNNode(geometry: SCNBox(width: 1.35, height: 0.14, length: 1.35, chamferRadius: 0.05))
            frame.geometry?.materials = [tex.metalGrateMaterial(repeatX: 1, repeatZ: 1)]
            frame.position = SCNVector3(0, 0.07, 0)
            container.addChildNode(frame)

            let glow = SCNNode(geometry: SCNTorus(ringRadius: 0.78, pipeRadius: 0.032))
            glow.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.28, green: 0.88, blue: 1.0, alpha: 1.0), intensity: 1.2, opacity: 0.78)]
            glow.position = SCNVector3(0, 0.06, 0)
            container.addChildNode(glow)

            let pulse = SCNAction.sequence([
                SCNAction.scale(to: 1.08, duration: 0.9),
                SCNAction.scale(to: 0.95, duration: 0.9)
            ])
            glow.runAction(SCNAction.repeatForever(pulse))

            rootNode.addChildNode(container)
            return container
        }

        let nodeA = makeVent(at: a)
        let nodeB = makeVent(at: b)
        airVents.append(AirVentProp(id: idA, linkedID: idB, position: a, node: nodeA))
        airVents.append(AirVentProp(id: idB, linkedID: idA, position: b, node: nodeB))
    }

    func addTerminal(at position: SIMD3<Float>) {
        let container = SCNNode()
        container.position = SCNVector3(position.x, 0, position.z)

        let pedestal = SCNNode(geometry: SCNBox(width: 1.0, height: 1.15, length: 0.70, chamferRadius: 0.08))
        pedestal.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.16, green: 0.19, blue: 0.25, alpha: 1.0), roughness: 0.34)]
        pedestal.position = SCNVector3(0, 0.58, 0)
        container.addChildNode(pedestal)

        let screen = SCNNode(geometry: SCNBox(width: 0.82, height: 0.48, length: 0.08, chamferRadius: 0.03))
        screen.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.22, green: 0.88, blue: 1.0, alpha: 1.0), intensity: 1.35)]
        screen.position = SCNVector3(0, 1.32, 0)
        screen.eulerAngles = SCNVector3(-0.35, 0, 0)
        container.addChildNode(screen)

        let ring = SCNNode(geometry: SCNTorus(ringRadius: 1.35, pipeRadius: 0.04))
        ring.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.22, green: 0.88, blue: 1.0, alpha: 1.0), intensity: 1.0, opacity: 0.62)]
        ring.position = SCNVector3(0, 0.045, 0)
        container.addChildNode(ring)

        rootNode.addChildNode(container)
        terminals.append(TerminalProp(position: position, node: container, screenNode: screen, progressRingNode: ring))
    }

    func addLaserGrid(start: SIMD3<Float>, end: SIMD3<Float>, cycle: TimeInterval, phase: TimeInterval) {
        let postMat = tex.metalMaterial(color: UIColor(red: 0.22, green: 0.24, blue: 0.28, alpha: 1.0))
        for pt in [start, end] {
            let post = SCNNode(geometry: SCNCylinder(radius: 0.14, height: 1.45))
            post.geometry?.materials = [postMat]
            post.position = SCNVector3(pt.x, 0.72, pt.z)
            rootNode.addChildNode(post)
        }

        let delta = end - start
        let length = simd_length(delta)
        let mid = (start + end) * 0.5
        let angle = atan2(delta.x, delta.z)

        let beamGroup = SCNNode()
        beamGroup.position = SCNVector3(mid.x, 0, mid.z)
        beamGroup.eulerAngles = SCNVector3(0, angle, 0)

        let laserMat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.16, blue: 0.22, alpha: 1.0), intensity: 1.75, opacity: 0.88)
        for h in [0.42, 0.84, 1.24] as [Float] {
            let beam = SCNNode(geometry: SCNCylinder(radius: 0.032, height: CGFloat(length)))
            beam.geometry?.materials = [laserMat]
            beam.position = SCNVector3(0, h, 0)
            beam.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            beamGroup.addChildNode(beam)
        }
        rootNode.addChildNode(beamGroup)

        laserGrids.append(LaserGridProp(
            start: start,
            end: end,
            beamNode: beamGroup,
            cycleDuration: cycle,
            activeFraction: 0.62,
            phaseOffset: phase
        ))
    }

    func addEnemy(
        _ archetype: EnemyArchetype,
        waypoints: [SIMD3<Float>],
        speed: Float,
        visionRange: Float,
        halfAngle: Float,
        initialYaw: Float? = nil,
        sweepAngle: Float = 0.0,
        sweepSpeed: Float = 0.85
    ) {
        let start = waypoints.first ?? .zero
        let computedYaw: Float
        if let initialYaw {
            computedYaw = initialYaw
        } else if waypoints.count > 1 {
            let d = waypoints[1] - start
            computedYaw = atan2(-d.x, -d.z)
        } else {
            computedYaw = Float.pi
        }

        let rig = ClayCharacterFactory.makeEnemy(archetype: archetype)
        rig.root.position = SCNVector3(start.x, 0, start.z)
        rig.root.eulerAngles = SCNVector3(0, computedYaw, 0)
        rootNode.addChildNode(rig.root)

        let enemy = EnemyEntity(
            archetype: archetype,
            rig: rig,
            position: start,
            yaw: computedYaw,
            waypoints: waypoints,
            patrolSpeed: speed,
            visionRange: visionRange,
            visionHalfAngle: halfAngle,
            sweepAngle: sweepAngle,
            sweepSpeed: sweepSpeed
        )

        // Vision Cone or Laser Sniper Beam
        if archetype == .laserSniper {
            let beamGeo = SCNCylinder(radius: 0.036, height: CGFloat(visionRange))
            let beamMat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.18, blue: 0.24, alpha: 1.0), intensity: 1.9, opacity: 0.9)
            beamGeo.materials = [beamMat]
            let beamNode = SCNNode(geometry: beamGeo)
            beamNode.position = SCNVector3(0, 0.86, -visionRange * 0.5)
            beamNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            rig.root.addChildNode(beamNode)
            enemy.laserBeamNode = beamNode
            enemy.visionConeMaterial = beamMat
        } else {
            let coneColor: UIColor = (archetype == .bossWarden)
                ? UIColor(red: 1.0, green: 0.36, blue: 0.24, alpha: 0.36)
                : UIColor(red: 1.0, green: 0.88, blue: 0.24, alpha: 0.34)
            let (coneNode, coneMat) = LevelGenerator.makeVisionConeNode(
                range: visionRange,
                halfAngle: halfAngle,
                color: coneColor
            )
            rig.root.addChildNode(coneNode)
            enemy.visionConeNode = coneNode
            enemy.visionConeMaterial = coneMat
        }

        enemies.append(enemy)
    }

    func finish(playerSpawn: SIMD3<Float>, exitPosition: SIMD3<Float>) -> GeneratedFloor {
        // Build Extraction Portal / Elevator Pad at Exit
        let exitContainer = SCNNode()
        exitContainer.position = SCNVector3(exitPosition.x, 0, exitPosition.z)

        let pad = SCNNode(geometry: SCNCylinder(radius: 1.35, height: 0.08))
        pad.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.16, green: 0.19, blue: 0.24, alpha: 1.0))]
        pad.position = SCNVector3(0, 0.04, 0)
        exitContainer.addChildNode(pad)

        let ring = SCNNode(geometry: SCNTorus(ringRadius: 1.38, pipeRadius: 0.055))
        ring.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.95, green: 0.35, blue: 0.30, alpha: 1.0), intensity: 1.0, opacity: 0.72)]
        ring.position = SCNVector3(0, 0.09, 0)
        exitContainer.addChildNode(ring)

        let beacon = SCNNode(geometry: SCNCylinder(radius: 1.18, height: 3.6))
        beacon.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.22, green: 0.95, blue: 0.65, alpha: 1.0), intensity: 0.9, opacity: 0.20)]
        beacon.position = SCNVector3(0, 1.85, 0)
        beacon.isHidden = true
        exitContainer.addChildNode(beacon)

        rootNode.addChildNode(exitContainer)

        return GeneratedFloor(
            floorIndex: floorIndex,
            theme: theme,
            objectiveType: objective,
            rootNode: rootNode,
            width: width,
            depth: depth,
            playerSpawn: playerSpawn,
            exitPosition: exitPosition,
            exitRingNode: ring,
            exitBeaconNode: beacon,
            walls: walls,
            metalGrates: metalGrates,
            silentCarpets: silentCarpets,
            enemies: enemies,
            fuseBoxes: fuseBoxes,
            airVents: airVents,
            terminals: terminals,
            laserGrids: laserGrids
        )
    }
}
