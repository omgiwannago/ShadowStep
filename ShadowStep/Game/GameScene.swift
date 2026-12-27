import SceneKit
import UIKit
import simd

/// Core 3D SceneKit gameplay engine for Shadow Step:
/// - Nocturnal architectural lighting & blackout system
/// - Camera-relative 360° claymation ninja movement, wall sliding & hide-on-release
/// - Snappy auto-strike takedown dash, shield deflection, elemental passives & 4 active skills
/// - Guard vision cones with LOS occlusion, laser snipers, shield guards, drone sonar rings, boss phases
/// - Interactive fuse boxes, air vents, metal grates vs silent carpets, hackable terminals & cash orbs
@MainActor
final class GameSceneController: NSObject, SCNSceneRendererDelegate {

    // MARK: - Scene & Core Subsystems
    let scene = SCNScene()
    let cameraController = CameraController()
    let state: GameState

    // MARK: - Callbacks to SwiftUI / Progression
    var onRunFinished: (@MainActor (Bool, String?) -> Void)?

    // MARK: - Live World Entities
    private var floor: GeneratedFloor?
    private var floorContainer = SCNNode()
    private var vfxContainer = SCNNode()
    private var ambientLightNode = SCNNode()
    private var directionalLightNode = SCNNode()
    private var playerFillLightNode = SCNNode()

    private var ninjaRig: ClayCharacterFactory.RigNodes?
    private var playerPos: SIMD3<Float> = .zero
    private var playerYaw: Float = 0.0
    private var playerWalkPhase: Float = 0.0
    private var footstepTimer: TimeInterval = 0.0
    private var trailTimer: TimeInterval = 0.0
    private var contractSeed: Int = Int.random(in: 1...9999)

    // MARK: - Input State (Thread-safe bridge from UIKit touch overlay)
    private let inputLock = NSLock()
    private var rawJoystickVector: CGVector = .zero
    private var rawJoystickHeld: Bool = false
    private var wasJoystickHeldLastFrame: Bool = false

    // MARK: - Action & Status Timers
    private var lastUpdateTime: TimeInterval = 0
    private var elapsedFloorTime: TimeInterval = 0
    private var isDashing: Bool = false
    private var dashTimer: TimeInterval = 0
    private var dashDuration: TimeInterval = 0.18
    private var dashStartPos: SIMD3<Float> = .zero
    private var dashTargetPos: SIMD3<Float> = .zero
    private var pendingDashTarget: EnemyEntity? = nil
    private var autoStrikeCooldown: TimeInterval = 0
    private var ventCooldown: TimeInterval = 0
    private var smokeCooldown: TimeInterval = 0
    private var smokeCloudPos: SIMD3<Float>? = nil
    private var smokeCloudRemaining: TimeInterval = 0
    private var activeInvisibleRemaining: TimeInterval = 0
    private var blackoutRemaining: TimeInterval = 0
    private var hackSoundTimer: TimeInterval = 0
    private var exitUnlocked: Bool = false
    private var isTransitioning: Bool = false

    private var cashOrbs: [CashOrbEntity] = []
    private var hudSyncAccumulator: TimeInterval = 0

    // MARK: - Initialization

    init(state: GameState) {
        self.state = state
        super.init()
        setupSceneHierarchy()
    }

    private func setupSceneHierarchy() {
        scene.background.contents = UIColor(red: 0.045, green: 0.055, blue: 0.088, alpha: 1.0)
        scene.fogColor = UIColor(red: 0.045, green: 0.055, blue: 0.088, alpha: 1.0)
        scene.fogStartDistance = 28.0
        scene.fogEndDistance = 64.0
        scene.fogDensityExponent = 1.2

        scene.rootNode.addChildNode(floorContainer)
        scene.rootNode.addChildNode(vfxContainer)
        scene.rootNode.addChildNode(cameraController.pivotNode)

        // Nocturnal Ambient Light
        let ambient = SCNLight()
        ambient.type = .ambient
        ambient.color = UIColor(red: 0.17, green: 0.21, blue: 0.30, alpha: 1.0)
        ambient.intensity = 680
        ambientLightNode.light = ambient
        scene.rootNode.addChildNode(ambientLightNode)

        // Crisp Nocturnal Moonlight Directional with Soft Shadows
        let sun = SCNLight()
        sun.type = .directional
        sun.color = UIColor(red: 0.78, green: 0.86, blue: 1.0, alpha: 1.0)
        sun.intensity = 820
        sun.castsShadow = true
        sun.shadowColor = UIColor.black.withAlphaComponent(0.55)
        sun.shadowRadius = 3.5
        sun.shadowSampleCount = 8
        sun.orthographicScale = 22.0
        sun.zNear = 1.0
        sun.zFar = 60.0
        directionalLightNode.light = sun
        directionalLightNode.eulerAngles = SCNVector3(-Float.pi / 2.6, Float.pi / 6, 0)
        directionalLightNode.position = SCNVector3(8, 22, 10)
        scene.rootNode.addChildNode(directionalLightNode)

        // Subtle Rim / Tactical Accent Light Tracking Player
        let fill = SCNLight()
        fill.type = .omni
        fill.color = UIColor(red: 0.58, green: 0.76, blue: 1.0, alpha: 1.0)
        fill.intensity = 280
        fill.attenuationStartDistance = 2.0
        fill.attenuationEndDistance = 12.0
        playerFillLightNode.light = fill
        playerFillLightNode.position = SCNVector3(0, 4.5, 0)
        scene.rootNode.addChildNode(playerFillLightNode)
    }

    // MARK: - Run & Floor Lifecycle

    @MainActor
    func startNewContract(loadout: EquippedLoadout) {
        contractSeed = Int.random(in: 1...99_999)
        state.resetForNewRun(loadout: loadout)
        loadFloor(index: 1)
    }

    @MainActor
    func advanceToNextFloor(selectedPerk: RunPerk) {
        state.activePerks.append(selectedPerk)
        if selectedPerk == .comboMaster {
            state.comboMaxDuration = 9.0
        }
        if selectedPerk == .quickCooldown {
            state.skillCooldownTotal = state.loadout.element.baseCooldown * 0.75
        }
        let next = state.floorIndex + 1
        state.floorIndex = next
        state.phase = .playing
        loadFloor(index: next)
        state.showBanner("PERK EQUIPPED: \(selectedPerk.title.uppercased())")
    }

    @MainActor
    func loadFloor(index: Int) {
        isTransitioning = false
        floorContainer.childNodes.forEach { $0.removeFromParentNode() }
        vfxContainer.childNodes.forEach { $0.removeFromParentNode() }
        cashOrbs.removeAll()

        let generated = LevelGenerator.generateFloor(index: index, contractSeed: contractSeed + index * 31)
        self.floor = generated
        floorContainer.addChildNode(generated.rootNode)

        // Build Player Ninja Rig with Strictly Equipped 1 Skin, 1 Weapon, 1 Element
        let rig = ClayCharacterFactory.makeNinja(loadout: state.loadout)
        self.ninjaRig = rig
        self.playerPos = generated.playerSpawn
        self.playerYaw = 0.0
        rig.root.position = SCNVector3(playerPos.x, 0, playerPos.z)
        floorContainer.addChildNode(rig.root)

        // Configure lighting mood for zone
        ambientLightNode.light?.color = generated.theme.ambientLightColor
        ambientLightNode.light?.intensity = 680
        directionalLightNode.light?.intensity = 820

        // Configure 3D Camera bounds & spawn focus
        let halfW = generated.width * 0.5
        let halfD = generated.depth * 0.5
        cameraController.configureForFloor(
            playerStart: generated.playerSpawn,
            boundsX: -halfW...halfW,
            boundsZ: -halfD...halfD
        )

        // Reset floor timers & state
        elapsedFloorTime = 0
        lastUpdateTime = 0
        isDashing = false
        pendingDashTarget = nil
        autoStrikeCooldown = 0
        ventCooldown = 0
        smokeCooldown = 0
        smokeCloudPos = nil
        smokeCloudRemaining = 0
        activeInvisibleRemaining = 0
        blackoutRemaining = 0
        exitUnlocked = false
        wasJoystickHeldLastFrame = false

        state.zoneTheme = generated.theme
        state.objective = FloorObjectiveProgress(type: generated.objectiveType)
        state.alertCountThisFloor = 0
        state.suspicionLevel = 0
        state.hackProgress = 0
        state.isHacking = false
        state.isHiding = true
        state.isInvisible = false
        state.isBlackoutActive = false
        state.blackoutRemaining = 0
        state.skillCooldownTotal = state.loadout.element.baseCooldown * (state.hasPerk(.quickCooldown) ? 0.75 : 1.0)
        state.skillCooldownRemaining = 0
        state.skillActiveTimeRemaining = 0

        if let boss = generated.enemies.first(where: { $0.archetype == .bossWarden }) {
            state.bossHealth = boss.health
            state.bossMaxHealth = boss.maxHealth
        } else {
            state.bossHealth = 0
            state.bossMaxHealth = 0
        }

        state.showBanner("FLOOR \(index)/\(state.totalFloors) · \(generated.theme.rawValue)", duration: 1.8)
    }

    // MARK: - Input Bridge

    func updateJoystickInput(vector: CGVector, isHeld: Bool) {
        inputLock.lock()
        rawJoystickVector = vector
        rawJoystickHeld = isHeld
        inputLock.unlock()
    }

    private func readJoystickInput() -> (vector: CGVector, isHeld: Bool) {
        inputLock.lock()
        let v = rawJoystickVector
        let h = rawJoystickHeld
        inputLock.unlock()
        return (v, h)
    }

    // MARK: - Active Elemental Skill (Strictly 1 Equipped Skill)

    @MainActor
    func triggerActiveSkill() {
        guard state.phase == .playing, !isTransitioning, state.skillCooldownRemaining <= 0.01 else { return }
        guard let floor else { return }

        let element = state.loadout.element
        let cd = element.baseCooldown * (state.hasPerk(.quickCooldown) ? 0.75 : 1.0)
        state.skillCooldownTotal = cd
        state.skillCooldownRemaining = cd

        switch element {
        case .fire:
            performFireDash(in: floor)
        case .water:
            performMistVeil()
        case .ice:
            performFrostKunai(in: floor)
        case .thunder:
            performArcBlink(in: floor)
        }
    }

    @MainActor
    private func performFireDash(in floor: GeneratedFloor) {
        SoundEngine.shared.play(.fireDash)
        SoundEngine.shared.hapticHeavy()
        cameraController.triggerImpactShake(intensity: 0.25)

        let forward = SIMD3<Float>(-sin(playerYaw), 0, -cos(playerYaw))
        var destination = playerPos
        let stepCount = 12
        let maxDist: Float = 5.6
        for i in 1...stepCount {
            let candidate = playerPos + forward * (maxDist * Float(i) / Float(stepCount))
            if isBlockedByWall(candidate, walls: floor.walls, radius: 0.42) {
                break
            }
            destination = candidate
            spawnElementalBurst(at: candidate, color: ElementType.fire.accentUIColor, radius: 0.42, duration: 0.35)
        }

        // Scorch and break shields / KO enemies along dash path
        for enemy in floor.enemies where enemy.isAlive {
            let d = distancePointToSegmentXZ(point: enemy.position, a: playerPos, b: destination)
            if d < 1.65 {
                if enemy.archetype == .bossWarden {
                    enemy.stunRemaining = max(enemy.stunRemaining, 2.0)
                    enemy.burnRemaining = 4.0
                    damageOrEliminateEnemy(enemy, viaSkill: true)
                } else {
                    damageOrEliminateEnemy(enemy, viaSkill: true)
                }
            }
        }

        dashStartPos = playerPos
        dashTargetPos = destination
        dashDuration = 0.16
        dashTimer = 0
        isDashing = true
        pendingDashTarget = nil
        state.showBanner("FIRE DASH!", duration: 1.0)
    }

    @MainActor
    private func performMistVeil() {
        SoundEngine.shared.play(.mistVeil)
        SoundEngine.shared.hapticMedium()
        activeInvisibleRemaining = 3.5
        state.skillActiveTimeRemaining = 3.5
        state.isInvisible = true
        ninjaRig?.root.opacity = 0.30
        spawnElementalBurst(at: playerPos, color: ElementType.water.accentUIColor, radius: 1.3, duration: 0.45)
        state.showBanner("MIST VEIL · 3.5s", duration: 1.1)
    }

    @MainActor
    private func performFrostKunai(in floor: GeneratedFloor) {
        SoundEngine.shared.play(.frostKunai)
        SoundEngine.shared.hapticRigid()

        let forward = SIMD3<Float>(-sin(playerYaw), 0, -cos(playerYaw))
        // Auto-aim toward nearest visible enemy in front hemisphere within 12.5m
        var bestTarget: EnemyEntity?
        var bestScore: Float = Float.greatestFiniteMagnitude
        for enemy in floor.enemies where enemy.isAlive {
            let delta = enemy.position - playerPos
            let dist = simd_length(SIMD2<Float>(delta.x, delta.z))
            guard dist < 12.5, hasLineOfSight(from: playerPos, to: enemy.position, walls: floor.walls) else { continue }
            let dir = simd_normalize(SIMD3<Float>(delta.x, 0, delta.z))
            let alignment = simd_dot(dir, forward)
            if alignment > -0.15 {
                let score = dist - alignment * 3.5
                if score < bestScore {
                    bestScore = score
                    bestTarget = enemy
                }
            }
        }

        let endPos: SIMD3<Float>
        if let target = bestTarget {
            endPos = target.position
            target.stunRemaining = max(target.stunRemaining, 4.5)
            target.chillRemaining = 6.0
            ClayCharacterFactory.updateAlertBadge(target.rig.alertBadge, state: "stunned")
            spawnElementalBurst(at: target.position, color: ElementType.ice.accentUIColor, radius: 1.15, duration: 0.55)
            state.showBanner("FROST STUN!", duration: 1.0)
        } else {
            endPos = playerPos + forward * 9.5
        }

        spawnProjectileStreak(from: playerPos + SIMD3(0, 0.9, 0), to: endPos + SIMD3(0, 0.9, 0), color: ElementType.ice.accentUIColor)
    }

    @MainActor
    private func performArcBlink(in floor: GeneratedFloor) {
        SoundEngine.shared.play(.arcBlink)
        SoundEngine.shared.hapticHeavy()
        cameraController.triggerImpactShake(intensity: 0.24)

        let forward = SIMD3<Float>(-sin(playerYaw), 0, -cos(playerYaw))
        // Pick nearest enemy within 7.2m in front or blink cleanly forward across lasers
        var blinkDestination = playerPos
        var snappedEnemy: EnemyEntity?

        var bestDist: Float = 7.4
        for enemy in floor.enemies where enemy.isAlive {
            let dist = simd_length(SIMD2<Float>(enemy.position.x - playerPos.x, enemy.position.z - playerPos.z))
            if dist < bestDist && dist > 1.2 {
                // Aim right behind the enemy!
                let enemyBack = SIMD3<Float>(sin(enemy.yaw), 0, cos(enemy.yaw))
                let behindPos = enemy.position + enemyBack * 1.15
                if !isBlockedByWall(behindPos, walls: floor.walls, radius: 0.42) {
                    bestDist = dist
                    blinkDestination = behindPos
                    snappedEnemy = enemy
                }
            }
        }

        if snappedEnemy == nil {
            for i in stride(from: 10, through: 1, by: -1) {
                let candidate = playerPos + forward * (6.6 * Float(i) / 10.0)
                if !isBlockedByWall(candidate, walls: floor.walls, radius: 0.42) {
                    blinkDestination = candidate
                    break
                }
            }
        }

        spawnProjectileStreak(from: playerPos + SIMD3(0, 0.85, 0), to: blinkDestination + SIMD3(0, 0.85, 0), color: ElementType.thunder.accentUIColor)
        playerPos = blinkDestination
        ninjaRig?.root.position = SCNVector3(playerPos.x, 0, playerPos.z)
        spawnElementalBurst(at: blinkDestination, color: ElementType.thunder.accentUIColor, radius: 1.6, duration: 0.4)

        // Chain-stun nearby enemies, drones & trigger nearby fuse boxes
        triggerThunderChain(around: blinkDestination, radius: 4.8, in: floor)
        state.showBanner("ARC BLINK!", duration: 1.0)
    }

    @MainActor
    private func triggerThunderChain(around origin: SIMD3<Float>, radius: Float, in floor: GeneratedFloor) {
        for enemy in floor.enemies where enemy.isAlive {
            let d = simd_length(SIMD2<Float>(enemy.position.x - origin.x, enemy.position.z - origin.z))
            if d <= radius {
                enemy.stunRemaining = max(enemy.stunRemaining, 3.0)
                ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "stunned")
                spawnProjectileStreak(from: origin + SIMD3(0, 0.9, 0), to: enemy.position + SIMD3(0, 0.9, 0), color: ElementType.thunder.accentUIColor)
            }
        }
        for fuse in floor.fuseBoxes where !fuse.isTriggered {
            let d = simd_length(SIMD2<Float>(fuse.position.x - origin.x, fuse.position.z - origin.z))
            if d <= radius + 1.2 {
                activateFuseBox(fuse, in: floor)
            }
        }
    }

    // MARK: - SceneKit Main Loop (60fps)

    nonisolated func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
        Task { @MainActor [weak self] in
            self?.handleFrameTick(time: time)
        }
    }

    private func handleFrameTick(time: TimeInterval) {
        let dt: TimeInterval
        if lastUpdateTime == 0 {
            dt = 1.0 / 60.0
        } else {
            dt = min(0.05, max(0.001, time - lastUpdateTime))
        }
        lastUpdateTime = time
        stepSimulation(dt: dt)
    }

    @MainActor
    private func stepSimulation(dt: TimeInterval) {
        guard state.phase == .playing, !isTransitioning, let floor, let ninjaRig else { return }

        let fdt = Float(dt)
        elapsedFloorTime += dt

        // Timers
        if autoStrikeCooldown > 0 { autoStrikeCooldown = max(0, autoStrikeCooldown - dt) }
        if ventCooldown > 0 { ventCooldown = max(0, ventCooldown - dt) }
        if smokeCooldown > 0 { smokeCooldown = max(0, smokeCooldown - dt) }
        if state.skillCooldownRemaining > 0 {
            state.skillCooldownRemaining = max(0, state.skillCooldownRemaining - dt)
        }
        if activeInvisibleRemaining > 0 {
            activeInvisibleRemaining = max(0, activeInvisibleRemaining - dt)
            state.skillActiveTimeRemaining = activeInvisibleRemaining
            if activeInvisibleRemaining <= 0.01 {
                state.isInvisible = false
                ninjaRig.root.opacity = 1.0
            }
        }
        if smokeCloudRemaining > 0 {
            smokeCloudRemaining = max(0, smokeCloudRemaining - dt)
            if smokeCloudRemaining <= 0.01 {
                smokeCloudPos = nil
            }
        }
        if blackoutRemaining > 0 {
            blackoutRemaining = max(0, blackoutRemaining - dt)
            state.blackoutRemaining = blackoutRemaining
            if blackoutRemaining <= 0.01 {
                endBlackout(in: floor)
            }
        }

        // Combo decay
        if state.comboTimeRemaining > 0 {
            state.comboTimeRemaining = max(0, state.comboTimeRemaining - dt)
            if state.comboTimeRemaining <= 0.01 {
                state.comboMultiplier = 1.0
            }
        }

        // 1. Player Input & Movement / Dash
        let input = readJoystickInput()
        let isMoving = updatePlayerMovement(dt: dt, fdt: fdt, input: input, floor: floor, rig: ninjaRig)

        // 2. Update 3D Tactical Camera (with soft spring-back while moving)
        cameraController.update(dt: fdt, playerPosition: playerPos, isPlayerMoving: isMoving)
        playerFillLightNode.position = SCNVector3(playerPos.x, 4.5, playerPos.z + 1.2)

        // 3. Auto-Strike Takedown Check
        if !isDashing && autoStrikeCooldown <= 0 {
            checkAutoStrike(in: floor)
        }

        // 4. Interactive Props (Fuse Boxes, Air Vents, Terminals, Laser Grids, Exit)
        updateLaserGrids(in: floor)
        updateFuseBoxes(dt: dt, in: floor)
        updateAirVents(in: floor)
        updateTerminals(dt: dt, in: floor)
        updateCashOrbs(dt: fdt)
        updateExitPortal(in: floor)

        // 5. Enemies AI, Vision Cones, Sonar & Detection
        updateEnemies(dt: dt, fdt: fdt, in: floor)

        // 6. Periodic subtle state sync
        hudSyncAccumulator += dt
        if hudSyncAccumulator >= 0.08 {
            hudSyncAccumulator = 0
            if let boss = floor.enemies.first(where: { $0.archetype == .bossWarden }) {
                state.bossHealth = max(0, boss.health)
            }
        }
    }

    // MARK: - Player Movement & Hide-on-Release

    @MainActor
    private func updatePlayerMovement(
        dt: TimeInterval,
        fdt: Float,
        input: (vector: CGVector, isHeld: Bool),
        floor: GeneratedFloor,
        rig: ClayCharacterFactory.RigNodes
    ) -> Bool {
        if isDashing {
            dashTimer += dt
            let t = min(1.0, Float(dashTimer / max(0.01, dashDuration)))
            let eased = 1.0 - pow(1.0 - t, 3.0)
            playerPos = simd_mix(dashStartPos, dashTargetPos, SIMD3<Float>(repeating: eased))
            rig.root.position = SCNVector3(playerPos.x, 0, playerPos.z)
            rig.bodyPivot.scale = SCNVector3(0.86, 1.18, 1.15) // Snappy clay stretch!

            if t >= 1.0 {
                isDashing = false
                rig.bodyPivot.scale = SCNVector3(1, 1, 1)
                if let target = pendingDashTarget {
                    pendingDashTarget = nil
                    completeAutoStrike(on: target, in: floor)
                }
            }
            return true
        }

        // Detect release-to-hide transition
        if wasJoystickHeldLastFrame && !input.isHeld {
            SoundEngine.shared.play(.hideDuck, volume: 0.7)
            if state.hasPerk(.smokeOnRelease) && smokeCooldown <= 0 {
                smokeCooldown = 6.0
                smokeCloudPos = playerPos
                smokeCloudRemaining = 2.5
                spawnElementalBurst(at: playerPos, color: UIColor(white: 0.76, alpha: 0.75), radius: 1.55, duration: 2.5)
                state.showBanner("SMOKE COVER", duration: 0.9)
            }
        }
        wasJoystickHeldLastFrame = input.isHeld

        let worldDir = cameraController.worldMovementDirection(fromJoystick: input.vector)
        let speedMag = simd_length(worldDir)
        let isMoving = input.isHeld && speedMag > 0.07

        if isMoving {
            state.isHiding = false
            let baseSpeed: Float = 5.4
            let weaponMul = state.loadout.weapon.moveSpeedMultiplier
            let perkMul: Float = state.hasPerk(.silentSpeed) ? 1.25 : 1.0
            let moveSpeed = baseSpeed * weaponMul * perkMul

            let step = worldDir * (moveSpeed * fdt)
            playerPos = resolveWallCollision(from: playerPos, delta: step, walls: floor.walls, radius: 0.42)
            rig.root.position = SCNVector3(playerPos.x, 0, playerPos.z)

            // Smooth yaw toward movement vector (characters face local -Z)
            let desiredYaw = atan2(-worldDir.x, -worldDir.z)
            playerYaw = lerpAngle(from: playerYaw, to: desiredYaw, t: min(1.0, fdt * 15.0))
            rig.root.eulerAngles = SCNVector3(0, playerYaw, 0)

            // Playful claymation stop-motion walk bob & limb swing
            playerWalkPhase += fdt * 14.0 * speedMag
            let swing = sin(playerWalkPhase) * 0.55
            rig.leftLeg.eulerAngles = SCNVector3(swing, 0, 0)
            rig.rightLeg.eulerAngles = SCNVector3(-swing, 0, 0)
            rig.leftArm.eulerAngles = SCNVector3(-swing * 0.65, 0, 0)
            rig.rightArm.eulerAngles = SCNVector3(swing * 0.45, 0, 0)
            rig.bodyPivot.position = SCNVector3(0, abs(sin(playerWalkPhase)) * 0.09, 0)
            rig.bodyPivot.scale = SCNVector3(1.0, 1.0, 1.0)

            // Footstep SFX & Grate Noise Check
            footstepTimer -= dt
            if footstepTimer <= 0 {
                footstepTimer = 0.27
                handleFootstepSurface(in: floor)
            }

            // Subtle elemental footstep trail
            trailTimer -= dt
            if trailTimer <= 0 {
                trailTimer = 0.14
                spawnElementalTrailDot(at: playerPos, element: state.loadout.element)
            }
        } else {
            // Freeze in place & duck into shadow cover
            state.isHiding = true
            let crouchRate = min(1.0, fdt * (state.hasPerk(.ghostStep) ? 14.0 : 10.0))
            let curScale = rig.bodyPivot.scale
            rig.bodyPivot.scale = SCNVector3(
                curScale.x + (1.10 - curScale.x) * crouchRate,
                curScale.y + (0.72 - curScale.y) * crouchRate,
                curScale.z + (1.10 - curScale.z) * crouchRate
            )
            rig.bodyPivot.position = SCNVector3(0, 0, 0)
            rig.leftLeg.eulerAngles = SCNVector3(0, 0, 0)
            rig.rightLeg.eulerAngles = SCNVector3(0, 0, 0)
        }

        // Subtle aura pulse
        if let aura = rig.auraRing {
            let pulse: Float = 1.0 + sin(Float(elapsedFloorTime) * 4.0) * 0.05
            aura.scale = SCNVector3(pulse, 1.0, pulse)
        }

        return isMoving
    }

    @MainActor
    private func handleFootstepSurface(in floor: GeneratedFloor) {
        let onCarpet = floor.silentCarpets.contains { $0.contains(playerPos) }
        if onCarpet {
            SoundEngine.shared.play(.footstepCarpet, volume: 0.45)
            return
        }

        let onGrate = floor.metalGrates.contains { $0.contains(playerPos) }
        if onGrate {
            let waterSilent = (state.loadout.element == .water)
            let ghostSilent = state.hasPerk(.ghostStep)
            SoundEngine.shared.play(.footstepGrate, volume: (ghostSilent ? 0.2 : (waterSilent ? 0.45 : 0.9)))

            if !ghostSilent {
                let noiseRadius: Float = waterSilent ? 2.8 : 6.2
                spawnAcousticRipple(at: playerPos, maxRadius: noiseRadius * 0.55, color: UIColor(red: 0.98, green: 0.78, blue: 0.28, alpha: 0.75))
                alertNearbyEnemiesToNoise(at: playerPos, radius: noiseRadius, in: floor)
            }
        } else {
            SoundEngine.shared.play(.footstepTile, volume: 0.55)
        }
    }

    private func alertNearbyEnemiesToNoise(at noisePos: SIMD3<Float>, radius: Float, in floor: GeneratedFloor) {
        for enemy in floor.enemies where enemy.isAlive && !enemy.isStunned && enemy.archetype != .detectorDrone {
            let dist = simd_length(SIMD2<Float>(enemy.position.x - noisePos.x, enemy.position.z - noisePos.z))
            if dist <= radius {
                enemy.investigateTarget = noisePos
                enemy.investigateTimer = 2.6
                ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "suspicious")
                SoundEngine.shared.play(.suspicionPing, volume: 0.5)
            }
        }
    }

    // MARK: - Auto-Strike Takedown Dash

    @MainActor
    private func checkAutoStrike(in floor: GeneratedFloor) {
        let baseRange = state.loadout.weapon.strikeRange
        let strikeRange = baseRange * (state.hasPerk(.extendedReach) ? 1.20 : 1.0)

        for enemy in floor.enemies where enemy.isAlive {
            let delta = enemy.position - playerPos
            let dist = simd_length(SIMD2<Float>(delta.x, delta.z))
            guard dist <= strikeRange else { continue }
            guard hasLineOfSight(from: playerPos, to: enemy.position, walls: floor.walls) else { continue }

            // Compute angle relative to enemy's facing direction (-Z rotated by enemy.yaw)
            let enemyForward = SIMD3<Float>(-sin(enemy.yaw), 0, -cos(enemy.yaw))
            let enemyToPlayer = simd_normalize(SIMD3<Float>(playerPos.x - enemy.position.x, 0, playerPos.z - enemy.position.z))
            let frontAlignment = simd_dot(enemyForward, enemyToPlayer)

            // Shield Guard & Boss Warden deflect frontal strikes unless stunned or cloaked
            if enemy.hasFrontShield && frontAlignment > 0.25 && !isPlayerStealthed {
                autoStrikeCooldown = 0.55
                SoundEngine.shared.play(.shieldBlock)
                SoundEngine.shared.hapticRigid()
                spawnElementalBurst(at: (playerPos + enemy.position) * 0.5, color: UIColor(red: 1.0, green: 0.78, blue: 0.22, alpha: 1.0), radius: 0.75, duration: 0.28)
                // Gentle pushback
                let pushDir = enemyToPlayer * 0.75
                playerPos = resolveWallCollision(from: playerPos, delta: pushDir, walls: floor.walls, radius: 0.42)
                ninjaRig?.root.position = SCNVector3(playerPos.x, 0, playerPos.z)
                state.showBanner("SHIELDED! FLANK FROM BEHIND", duration: 1.2)
                return
            }

            // Can auto-strike if outside enemy's strict frontal sight OR enemy is stunned OR player is invisible/in smoke!
            let inBlindSpot = frontAlignment < cos(enemy.visionHalfAngle * 0.85) || enemy.isStunned || isPlayerStealthed
            guard inBlindSpot else { continue }

            // Launch snappy Auto-Strike Dash!
            let dir = simd_normalize(SIMD3<Float>(delta.x, 0, delta.z))
            playerYaw = atan2(-dir.x, -dir.z)
            ninjaRig?.root.eulerAngles = SCNVector3(0, playerYaw, 0)

            dashStartPos = playerPos
            dashTargetPos = enemy.position - dir * 0.55
            dashDuration = state.loadout.weapon.takedownDuration
            dashTimer = 0
            isDashing = true
            pendingDashTarget = enemy
            autoStrikeCooldown = 0.30

            SoundEngine.shared.play(.bladeSlash)
            spawnSlashArc(at: enemy.position, yaw: playerYaw, color: state.loadout.element.accentUIColor)
            return
        }
    }

    @MainActor
    private func completeAutoStrike(on enemy: EnemyEntity, in floor: GeneratedFloor) {
        guard enemy.isAlive else { return }

        // Weapon passive: Staff wide sweep stuns nearby guards
        let sweepRadius = state.loadout.weapon.sweepStunRadius
        if sweepRadius > 0.1 {
            for other in floor.enemies where other.isAlive && other.id != enemy.id {
                let d = simd_length(SIMD2<Float>(other.position.x - enemy.position.x, other.position.z - enemy.position.z))
                if d <= sweepRadius {
                    other.stunRemaining = max(other.stunRemaining, 2.2)
                    ClayCharacterFactory.updateAlertBadge(other.rig.alertBadge, state: "stunned")
                }
            }
            spawnAcousticRipple(at: enemy.position, maxRadius: sweepRadius, color: state.loadout.element.accentUIColor)
        }

        // Elemental strike passives
        switch state.loadout.element {
        case .fire:
            enemy.burnRemaining = 3.5
            spawnElementalBurst(at: enemy.position, color: ElementType.fire.accentUIColor, radius: 1.1, duration: 0.4)
        case .thunder:
            triggerThunderChain(around: enemy.position, radius: 4.5, in: floor)
        case .ice:
            enemy.chillRemaining = 4.0
        case .water:
            spawnElementalBurst(at: enemy.position, color: ElementType.water.accentUIColor, radius: 0.9, duration: 0.35)
        }

        damageOrEliminateEnemy(enemy, viaSkill: false)
    }

    @MainActor
    private func damageOrEliminateEnemy(_ enemy: EnemyEntity, viaSkill: Bool) {
        guard enemy.isAlive else { return }
        enemy.health -= 1

        SoundEngine.shared.play(.takedownImpact)
        SoundEngine.shared.hapticHeavy()
        cameraController.triggerImpactShake(intensity: enemy.archetype == .bossWarden ? 0.38 : 0.22)

        if enemy.health > 0 {
            // Boss survives hit: brief stun + recoil + bonus orbs
            enemy.stunRemaining = max(enemy.stunRemaining, 1.3)
            state.bossHealth = enemy.health
            spawnCashOrbs(at: enemy.position, totalCash: 100, count: 3)
            // Brief boss squash animation
            let squash = SCNAction.sequence([
                SCNAction.scale(to: 0.82, duration: 0.08),
                SCNAction.scale(to: 1.0, duration: 0.14)
            ])
            enemy.rig.root.runAction(squash)
            state.showBanner("WARDEN HIT! (\(enemy.health)/\(enemy.maxHealth) HP)", duration: 1.2)
            return
        }

        // Eliminate Enemy!
        enemy.isAlive = false
        enemy.visionConeNode?.isHidden = true
        enemy.laserBeamNode?.isHidden = true
        ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "none")

        // Playful clay pop-and-vanish animation
        let popOut = SCNAction.sequence([
            SCNAction.group([
                SCNAction.scale(to: 1.25, duration: 0.08),
                SCNAction.moveBy(x: 0, y: 0.35, z: 0, duration: 0.08)
            ]),
            SCNAction.group([
                SCNAction.scale(to: 0.01, duration: 0.18),
                SCNAction.rotateBy(x: 0, y: CGFloat.pi * 1.4, z: 0, duration: 0.18),
                SCNAction.fadeOut(duration: 0.18)
            ]),
            SCNAction.removeFromParentNode()
        ])
        enemy.rig.root.runAction(popOut)

        // Increment Combo & Award Cash/XP
        let comboStep = state.hasPerk(.comboMaster) ? 0.5 : 0.25
        state.comboMultiplier = min(4.0, state.comboMultiplier + comboStep)
        state.comboTimeRemaining = state.comboMaxDuration
        if state.comboMultiplier > state.maxComboReached {
            state.maxComboReached = state.comboMultiplier
        }

        state.totalKOs += 1
        state.runXP += enemy.archetype.xpReward
        state.objective.currentKOs += 1
        if enemy.archetype == .bossWarden {
            state.objective.bossDefeated = true
            state.bossHealth = 0
            state.showBanner("OBSIDIAN WARDEN DEFEATED!", duration: 2.0)
        }

        let cashAmount = Int(Double(enemy.archetype.cashReward) * state.comboMultiplier)
        spawnCashOrbs(at: enemy.position, totalCash: cashAmount, count: enemy.archetype == .bossWarden ? 8 : 4)
    }

    // MARK: - Enemy AI, Vision Cones & Sonar

    @MainActor
    private func updateEnemies(dt: TimeInterval, fdt: Float, in floor: GeneratedFloor) {
        var maxSuspicion: Float = 0.0

        for enemy in floor.enemies where enemy.isAlive {
            // Status effects
            if enemy.stunRemaining > 0 {
                enemy.stunRemaining = max(0, enemy.stunRemaining - dt)
                enemy.visionConeNode?.isHidden = true
                enemy.laserBeamNode?.isHidden = true
                if enemy.stunRemaining <= 0.01 {
                    enemy.visionConeNode?.isHidden = false
                    enemy.laserBeamNode?.isHidden = false
                    ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "none")
                }
                continue
            }

            // Ice element passive proximity chill
            let distToPlayer = simd_length(SIMD2<Float>(playerPos.x - enemy.position.x, playerPos.z - enemy.position.z))
            if state.loadout.element == .ice && distToPlayer < 4.4 {
                enemy.chillRemaining = max(enemy.chillRemaining, 0.35)
            }
            if enemy.chillRemaining > 0 {
                enemy.chillRemaining = max(0, enemy.chillRemaining - dt)
            }

            // Fire burn DOT (especially impactful on Boss)
            if enemy.burnRemaining > 0 {
                enemy.burnRemaining = max(0, enemy.burnRemaining - dt)
                enemy.burnTickAccumulator += dt
                if enemy.burnTickAccumulator >= 1.8 {
                    enemy.burnTickAccumulator = 0
                    spawnElementalBurst(at: enemy.position, color: ElementType.fire.accentUIColor, radius: 0.65, duration: 0.25)
                    if enemy.archetype == .bossWarden && enemy.health > 1 {
                        damageOrEliminateEnemy(enemy, viaSkill: true)
                    }
                }
            }

            let speedScale: Float = enemy.isChilled ? 0.60 : 1.0

            // Movement / Rotation Behavior
            if enemy.investigateTarget != nil && enemy.investigateTimer > 0 {
                enemy.investigateTimer -= dt
                if let target = enemy.investigateTarget {
                    let lookDir = target - enemy.position
                    let targetYaw = atan2(-lookDir.x, -lookDir.z)
                    enemy.yaw = lerpAngle(from: enemy.yaw, to: targetYaw, t: min(1.0, fdt * 5.0))
                }
                if enemy.investigateTimer <= 0 {
                    enemy.investigateTarget = nil
                    ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "none")
                }
            } else if enemy.archetype == .laserSniper {
                enemy.sweepPhase += fdt * enemy.sweepSpeed * speedScale
                enemy.yaw = enemy.sweepBaseYaw + sin(enemy.sweepPhase) * enemy.sweepAngle
            } else if enemy.waypoints.count >= 2 {
                let targetWP = enemy.waypoints[enemy.currentWaypointIndex]
                let toWP = targetWP - enemy.position
                let dist = simd_length(SIMD2<Float>(toWP.x, toWP.z))
                if dist < 0.22 {
                    enemy.currentWaypointIndex = (enemy.currentWaypointIndex + 1) % enemy.waypoints.count
                } else {
                    let dir = SIMD3<Float>(toWP.x / dist, 0, toWP.z / dist)
                    enemy.position += dir * (enemy.patrolSpeed * speedScale * fdt)
                    let desiredYaw = atan2(-dir.x, -dir.z)
                    enemy.yaw = lerpAngle(from: enemy.yaw, to: desiredYaw, t: min(1.0, fdt * 6.5))

                    // Subtle clay walk wobble
                    if enemy.archetype != .detectorDrone {
                        enemy.walkPhase += fdt * 8.5 * speedScale
                        let sw = sin(enemy.walkPhase) * 0.40
                        enemy.rig.leftLeg.eulerAngles = SCNVector3(sw, 0, 0)
                        enemy.rig.rightLeg.eulerAngles = SCNVector3(-sw, 0, 0)
                    }
                }
            }

            enemy.rig.root.position = SCNVector3(enemy.position.x, 0, enemy.position.z)
            enemy.rig.root.eulerAngles = SCNVector3(0, enemy.yaw, 0)

            // Detector Drone & Boss Periodic 360° Sonar Ring
            if enemy.archetype == .detectorDrone || enemy.archetype == .bossWarden {
                enemy.sonarCooldown -= dt * Double(speedScale)
                if enemy.sonarCooldown <= 0 {
                    enemy.sonarCooldown = (enemy.archetype == .bossWarden) ? 4.4 : 3.4
                    let sonarRadius: Float = (enemy.archetype == .bossWarden) ? 6.2 : 5.0
                    let activeRadius = state.isBlackoutActive ? sonarRadius * 0.55 : sonarRadius
                    spawnAcousticRipple(at: enemy.position, maxRadius: activeRadius, color: UIColor(red: 1.0, green: 0.42, blue: 0.24, alpha: 0.85))
                    SoundEngine.shared.play(.sonarPing, volume: 0.48)

                    if !isPlayerStealthed && distToPlayer <= activeRadius && hasLineOfSight(from: enemy.position, to: playerPos, walls: floor.walls) {
                        enemy.suspicion = min(1.0, enemy.suspicion + 0.62)
                        ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "suspicious")
                        SoundEngine.shared.play(.suspicionPing)
                    }
                }
            }

            // Vision Cone / Sniper Beam Detection Check
            let blackoutScale: Float = state.isBlackoutActive ? 0.45 : 1.0
            let effectiveRange = enemy.visionRange * blackoutScale
            if let cone = enemy.visionConeNode {
                cone.scale = SCNVector3(blackoutScale, 1.0, blackoutScale)
            }
            if let beam = enemy.laserBeamNode {
                beam.scale = SCNVector3(1.0, blackoutScale, 1.0)
                beam.position = SCNVector3(0, 0.86, -effectiveRange * 0.5)
            }

            let seesPlayer = checkEnemyVision(enemy: enemy, effectiveRange: effectiveRange, in: floor)
            if seesPlayer {
                let fillRate: Float
                if enemy.archetype == .laserSniper {
                    fillRate = 2.6
                } else if state.isHiding {
                    fillRate = 1.45
                } else {
                    fillRate = 2.1
                }
                let prevSuspicion = enemy.suspicion
                enemy.suspicion = min(1.0, enemy.suspicion + fillRate * fdt)
                if prevSuspicion < 0.20 && enemy.suspicion >= 0.20 {
                    SoundEngine.shared.play(.suspicionPing, volume: 0.7)
                    ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "suspicious")
                }

                // Turn cone orange -> red as suspicion spikes
                updateVisionConeColor(enemy: enemy)

                if enemy.suspicion >= 1.0 {
                    triggerPlayerCaught(by: enemy.archetype.displayName)
                    return
                }
            } else {
                if enemy.suspicion > 0 {
                    enemy.suspicion = max(0, enemy.suspicion - 1.1 * fdt)
                    updateVisionConeColor(enemy: enemy)
                    if enemy.suspicion <= 0.01 && enemy.investigateTarget == nil {
                        ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "none")
                    }
                }
            }
            maxSuspicion = max(maxSuspicion, enemy.suspicion)
        }

        state.suspicionLevel = maxSuspicion
    }

    private var isPlayerStealthed: Bool {
        if state.isInvisible { return true }
        if let smokePos = smokeCloudPos, smokeCloudRemaining > 0 {
            let d = simd_length(SIMD2<Float>(playerPos.x - smokePos.x, playerPos.z - smokePos.z))
            if d <= 1.85 { return true }
        }
        return false
    }

    private func checkEnemyVision(enemy: EnemyEntity, effectiveRange: Float, in floor: GeneratedFloor) -> Bool {
        guard !isPlayerStealthed, !isDashing else { return false }

        let delta = playerPos - enemy.position
        let dist = simd_length(SIMD2<Float>(delta.x, delta.z))
        guard dist <= effectiveRange, dist > 0.01 else { return false }

        let forward = SIMD3<Float>(-sin(enemy.yaw), 0, -cos(enemy.yaw))
        let toPlayer = SIMD3<Float>(delta.x / dist, 0, delta.z / dist)
        let dotVal = simd_dot(forward, toPlayer)

        let angleLimit = cos(enemy.visionHalfAngle)
        guard dotVal >= angleLimit else { return false }

        return hasLineOfSight(from: enemy.position, to: playerPos, walls: floor.walls)
    }

    private func updateVisionConeColor(enemy: EnemyEntity) {
        guard let mat = enemy.visionConeMaterial else { return }
        if enemy.archetype == .laserSniper {
            let col = enemy.suspicion > 0.35
                ? UIColor(red: 1.0, green: 0.92, blue: 0.92, alpha: 1.0)
                : UIColor(red: 1.0, green: 0.18, blue: 0.24, alpha: 0.92)
            mat.diffuse.contents = col
            mat.emission.contents = col
            return
        }

        let col: UIColor
        if enemy.suspicion > 0.65 {
            col = UIColor(red: 1.0, green: 0.20, blue: 0.24, alpha: 0.46)
        } else if enemy.suspicion > 0.15 {
            col = UIColor(red: 1.0, green: 0.56, blue: 0.16, alpha: 0.40)
        } else if enemy.archetype == .bossWarden {
            col = UIColor(red: 1.0, green: 0.36, blue: 0.24, alpha: 0.36)
        } else {
            col = UIColor(red: 1.0, green: 0.88, blue: 0.24, alpha: 0.34)
        }
        mat.diffuse.contents = col
        mat.emission.contents = col
    }

    // MARK: - Interactive Props

    @MainActor
    private func updateLaserGrids(in floor: GeneratedFloor) {
        for grid in floor.laserGrids {
            if state.isBlackoutActive {
                grid.isActive = false
                grid.beamNode.isHidden = true
                continue
            }
            let cyclePos = (elapsedFloorTime + grid.phaseOffset).truncatingRemainder(dividingBy: grid.cycleDuration)
            let on = (cyclePos / grid.cycleDuration) < grid.activeFraction
            grid.isActive = on
            grid.beamNode.isHidden = !on

            if on && !isDashing && !state.isInvisible {
                let dist = distancePointToSegmentXZ(point: playerPos, a: grid.start, b: grid.end)
                if dist < 0.42 {
                    triggerPlayerCaught(by: "Laser Security Grid")
                    return
                }
            }
        }
    }

    @MainActor
    private func updateFuseBoxes(dt: TimeInterval, in floor: GeneratedFloor) {
        for fuse in floor.fuseBoxes {
            if fuse.isTriggered {
                if fuse.canRecharge {
                    fuse.rechargeTimer -= dt
                    if fuse.rechargeTimer <= 0 {
                        fuse.isTriggered = false
                        fuse.indicatorNode.geometry?.materials = [
                            ProceduralTextureFactory.shared.glowingMaterial(color: UIColor(red: 1.0, green: 0.78, blue: 0.18, alpha: 1.0), intensity: 1.1)
                        ]
                    }
                }
                continue
            }

            let dist = simd_length(SIMD2<Float>(playerPos.x - fuse.position.x, playerPos.z - fuse.position.z))
            if dist <= 1.38 {
                activateFuseBox(fuse, in: floor)
            }
        }
    }

    @MainActor
    private func activateFuseBox(_ fuse: FuseBoxProp, in floor: GeneratedFloor) {
        guard !fuse.isTriggered else { return }
        fuse.isTriggered = true
        fuse.rechargeTimer = 14.0
        fuse.indicatorNode.geometry?.materials = [
            ProceduralTextureFactory.shared.metalMaterial(color: .darkGray)
        ]

        let duration: TimeInterval = 6.0 + (state.hasPerk(.blackoutAmp) ? 4.0 : 0.0)
        blackoutRemaining = max(blackoutRemaining, duration)
        state.isBlackoutActive = true
        state.blackoutRemaining = blackoutRemaining

        // Dim nocturnal room lighting dramatically
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0.25
        ambientLightNode.light?.intensity = 220
        directionalLightNode.light?.intensity = 290
        SCNTransaction.commit()

        if state.hasPerk(.blackoutAmp) {
            for enemy in floor.enemies where enemy.isAlive && enemy.archetype == .detectorDrone {
                enemy.stunRemaining = max(enemy.stunRemaining, 4.5)
                ClayCharacterFactory.updateAlertBadge(enemy.rig.alertBadge, state: "stunned")
            }
        }

        spawnElementalBurst(at: fuse.position + SIMD3(0, 0.9, 0), color: UIColor(red: 1.0, green: 0.88, blue: 0.25, alpha: 1.0), radius: 1.4, duration: 0.45)
        SoundEngine.shared.play(.fuseCut)
        SoundEngine.shared.hapticMedium()
        state.showBanner("BLACKOUT · VISION SHRUNK (\(Int(duration))s)", duration: 1.8)
    }

    @MainActor
    private func endBlackout(in floor: GeneratedFloor) {
        state.isBlackoutActive = false
        state.blackoutRemaining = 0
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0.45
        ambientLightNode.light?.intensity = 680
        directionalLightNode.light?.intensity = 820
        SCNTransaction.commit()
    }

    @MainActor
    private func updateAirVents(in floor: GeneratedFloor) {
        guard ventCooldown <= 0, !isDashing else { return }
        for vent in floor.airVents {
            let dist = simd_length(SIMD2<Float>(playerPos.x - vent.position.x, playerPos.z - vent.position.z))
            if dist <= 0.88, let dest = floor.airVents.first(where: { $0.id == vent.linkedID }) {
                ventCooldown = 2.4
                SoundEngine.shared.play(.ventWarp)
                SoundEngine.shared.hapticMedium()
                spawnElementalBurst(at: playerPos, color: UIColor(red: 0.28, green: 0.88, blue: 1.0, alpha: 0.9), radius: 0.9, duration: 0.35)
                playerPos = dest.position
                ninjaRig?.root.position = SCNVector3(playerPos.x, 0, playerPos.z)
                spawnElementalBurst(at: dest.position, color: UIColor(red: 0.28, green: 0.88, blue: 1.0, alpha: 0.9), radius: 1.1, duration: 0.4)
                state.showBanner("VENT WARP", duration: 0.85)
                return
            }
        }
    }

    @MainActor
    private func updateTerminals(dt: TimeInterval, in floor: GeneratedFloor) {
        var activelyHacking = false
        var bestProgress: Float = 0

        for terminal in floor.terminals where !terminal.isHacked {
            let dist = simd_length(SIMD2<Float>(playerPos.x - terminal.position.x, playerPos.z - terminal.position.z))
            if dist <= 1.65 {
                activelyHacking = true
                terminal.progress = min(1.0, terminal.progress + Float(dt / 2.0))
                bestProgress = max(bestProgress, terminal.progress)

                // Visual scale feedback on floor ring
                let pulse = 1.0 - terminal.progress * 0.25
                terminal.progressRingNode.scale = SCNVector3(pulse, 1.0, pulse)

                hackSoundTimer -= dt
                if hackSoundTimer <= 0 {
                    hackSoundTimer = 0.34
                    SoundEngine.shared.play(.hackTick, volume: 0.75)
                    SoundEngine.shared.hapticLight()
                }

                if terminal.progress >= 1.0 {
                    terminal.isHacked = true
                    let greenMat = ProceduralTextureFactory.shared.glowingMaterial(color: UIColor(red: 0.22, green: 0.96, blue: 0.56, alpha: 1.0), intensity: 1.4)
                    terminal.screenNode.geometry?.materials = [greenMat]
                    terminal.progressRingNode.geometry?.materials = [greenMat]

                    SoundEngine.shared.play(.hackComplete)
                    SoundEngine.shared.hapticSuccess()

                    state.totalHacks += 1
                    state.objective.currentHacks += 1
                    state.runXP += 45
                    spawnCashOrbs(at: terminal.position, totalCash: 160, count: 5)
                    state.showBanner("TERMINAL HACKED!", duration: 1.2)
                }
            } else if terminal.progress > 0 {
                terminal.progress = max(0, terminal.progress - Float(dt * 0.35))
            }
        }

        state.isHacking = activelyHacking
        state.hackProgress = bestProgress
    }

    @MainActor
    private func updateCashOrbs(dt: Float) {
        let magnetRadius: Float = state.hasPerk(.coinMagnet) ? 6.2 : 2.5
        let cashBonusMul: Double = state.hasPerk(.coinMagnet) ? 1.20 : 1.0

        for orb in cashOrbs where !orb.isCollected {
            orb.age += dt
            orb.node.eulerAngles.y += dt * 3.2

            let delta = playerPos - orb.position
            let dist = simd_length(SIMD2<Float>(delta.x, delta.z))
            if dist < magnetRadius {
                let pullSpeed: Float = 11.5
                let dir = SIMD3<Float>(delta.x / max(0.01, dist), 0, delta.z / max(0.01, dist))
                orb.position += dir * (pullSpeed * dt)
                orb.node.position = SCNVector3(orb.position.x, 0.55 + sin(orb.age * 6) * 0.08, orb.position.z)
            }
            if dist < 0.72 {
                orb.isCollected = true
                orb.node.removeFromParentNode()
                state.runCash += Int(Double(orb.value) * cashBonusMul)
                SoundEngine.shared.play(.coinPickup, volume: 0.7)
            }
        }
        cashOrbs.removeAll { $0.isCollected }
    }

    @MainActor
    private func updateExitPortal(in floor: GeneratedFloor) {
        if !exitUnlocked && state.objective.isComplete {
            exitUnlocked = true
            let greenMat = ProceduralTextureFactory.shared.glowingMaterial(color: UIColor(red: 0.22, green: 0.96, blue: 0.62, alpha: 1.0), intensity: 1.5)
            floor.exitRingNode.geometry?.materials = [greenMat]
            floor.exitBeaconNode.isHidden = false
            SoundEngine.shared.play(.floorClear, volume: 0.75)
            SoundEngine.shared.hapticSuccess()
            state.showBanner("OBJECTIVE COMPLETE · REACH EXIT!", duration: 2.2)
        }

        guard exitUnlocked else { return }
        let dist = simd_length(SIMD2<Float>(playerPos.x - floor.exitPosition.x, playerPos.z - floor.exitPosition.z))
        if dist <= 1.35 {
            completeCurrentFloor()
        }
    }

    // MARK: - Floor Completion & Caught Handling

    @MainActor
    private func completeCurrentFloor() {
        guard !isTransitioning else { return }
        isTransitioning = true

        SoundEngine.shared.play(.floorClear)
        SoundEngine.shared.hapticSuccess()

        state.floorsCleared += 1
        state.runCash += 120 + state.floorIndex * 35
        state.runXP += 55 + state.floorIndex * 18

        // Award Ghost Bonus if zero alarms on eligible floor!
        if state.alertCountThisFloor == 0 && state.objective.isDataHeistEligibleForGhostBonus {
            state.ghostFloorsCleared += 1
            state.runCash += 220
            state.runXP += 55
            state.showBanner("GHOST BONUS! +$220", duration: 1.8)
        }

        if state.floorIndex >= state.totalFloors {
            // Contract Victory!
            state.phase = .finished
            onRunFinished?(true, nil)
        } else {
            // Offer 1 of 3 Roguelike Perks
            let available = RunPerk.allCases.filter { !state.activePerks.contains($0) }.shuffled()
            state.offeredPerks = Array(available.prefix(3))
            state.phase = .selectingPerk
        }
    }

    @MainActor
    private func triggerPlayerCaught(by source: String) {
        guard !isTransitioning else { return }
        isTransitioning = true
        state.alertCountThisFloor += 1

        SoundEngine.shared.play(.alertAlarm)
        SoundEngine.shared.play(.busted)
        SoundEngine.shared.hapticError()
        cameraController.triggerImpactShake(intensity: 0.45)

        state.showBanner("SPOTTED BY \(source.uppercased())!", duration: 1.4)

        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .milliseconds(650))
            guard let self else { return }
            self.state.phase = .finished
            self.onRunFinished?(false, "Spotted by \(source)")
        }
    }

    // MARK: - 3D VFX Spawners

    private func spawnCashOrbs(at center: SIMD3<Float>, totalCash: Int, count: Int) {
        let each = max(15, totalCash / max(1, count))
        let goldMat = ProceduralTextureFactory.shared.glowingMaterial(color: UIColor(red: 1.0, green: 0.84, blue: 0.22, alpha: 1.0), intensity: 1.3)
        for i in 0..<count {
            let angle = (Float(i) / Float(max(1, count))) * Float.pi * 2 + Float.random(in: -0.3...0.3)
            let dist = Float.random(in: 0.7...1.5)
            let pos = SIMD3<Float>(center.x + cos(angle) * dist, 0, center.z + sin(angle) * dist)

            let coin = SCNNode(geometry: SCNCylinder(radius: 0.17, height: 0.06))
            coin.geometry?.materials = [goldMat]
            coin.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            coin.position = SCNVector3(pos.x, 0.55, pos.z)
            vfxContainer.addChildNode(coin)
            cashOrbs.append(CashOrbEntity(node: coin, position: pos, value: each))
        }
    }

    private func spawnSlashArc(at center: SIMD3<Float>, yaw: Float, color: UIColor) {
        let arc = SCNNode(geometry: SCNTorus(ringRadius: 1.05, pipeRadius: 0.07))
        arc.geometry?.materials = [ProceduralTextureFactory.shared.glowingMaterial(color: color, intensity: 1.8, opacity: 0.92)]
        arc.position = SCNVector3(center.x, 0.9, center.z)
        arc.eulerAngles = SCNVector3(0.25, yaw, 0.2)
        arc.scale = SCNVector3(0.5, 0.5, 0.5)
        vfxContainer.addChildNode(arc)

        let anim = SCNAction.sequence([
            SCNAction.group([
                SCNAction.scale(to: 1.55, duration: 0.18),
                SCNAction.rotateBy(x: 0, y: CGFloat.pi * 0.9, z: 0, duration: 0.18),
                SCNAction.fadeOut(duration: 0.20)
            ]),
            SCNAction.removeFromParentNode()
        ])
        arc.runAction(anim)
    }

    private func spawnElementalBurst(at center: SIMD3<Float>, color: UIColor, radius: Float, duration: TimeInterval) {
        let sphere = SCNNode(geometry: SCNSphere(radius: CGFloat(radius * 0.45)))
        sphere.geometry?.materials = [ProceduralTextureFactory.shared.glowingMaterial(color: color, intensity: 1.35, opacity: 0.52)]
        sphere.position = SCNVector3(center.x, 0.72, center.z)
        vfxContainer.addChildNode(sphere)

        let anim = SCNAction.sequence([
            SCNAction.group([
                SCNAction.scale(to: 2.1, duration: duration),
                SCNAction.fadeOut(duration: duration)
            ]),
            SCNAction.removeFromParentNode()
        ])
        sphere.runAction(anim)
    }

    private func spawnElementalTrailDot(at pos: SIMD3<Float>, element: ElementType) {
        let dot = SCNNode(geometry: SCNSphere(radius: 0.11))
        dot.geometry?.materials = [ProceduralTextureFactory.shared.glowingMaterial(color: element.accentUIColor, intensity: 1.1, opacity: 0.45)]
        dot.position = SCNVector3(pos.x, 0.14, pos.z)
        vfxContainer.addChildNode(dot)

        let anim = SCNAction.sequence([
            SCNAction.group([
                SCNAction.scale(to: 0.1, duration: 0.35),
                SCNAction.fadeOut(duration: 0.35)
            ]),
            SCNAction.removeFromParentNode()
        ])
        dot.runAction(anim)
    }

    private func spawnAcousticRipple(at center: SIMD3<Float>, maxRadius: Float, color: UIColor) {
        let ring = SCNNode(geometry: SCNTorus(ringRadius: 0.5, pipeRadius: 0.03))
        ring.geometry?.materials = [ProceduralTextureFactory.shared.glowingMaterial(color: color, intensity: 1.4, opacity: 0.85)]
        ring.position = SCNVector3(center.x, 0.08, center.z)
        vfxContainer.addChildNode(ring)

        let targetScale = CGFloat(max(1.0, maxRadius * 2.0))
        let anim = SCNAction.sequence([
            SCNAction.group([
                SCNAction.scale(to: targetScale, duration: 0.55),
                SCNAction.fadeOut(duration: 0.55)
            ]),
            SCNAction.removeFromParentNode()
        ])
        ring.runAction(anim)
    }

    private func spawnProjectileStreak(from a: SIMD3<Float>, to b: SIMD3<Float>, color: UIColor) {
        let delta = b - a
        let length = max(0.1, simd_length(delta))
        let mid = (a + b) * 0.5
        let beam = SCNNode(geometry: SCNCylinder(radius: 0.06, height: CGFloat(length)))
        beam.geometry?.materials = [ProceduralTextureFactory.shared.glowingMaterial(color: color, intensity: 1.9, opacity: 0.92)]
        beam.position = SCNVector3(mid.x, mid.y, mid.z)
        beam.look(at: SCNVector3(b.x, b.y, b.z), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 1, 0))
        vfxContainer.addChildNode(beam)

        beam.runAction(SCNAction.sequence([
            SCNAction.fadeOut(duration: 0.24),
            SCNAction.removeFromParentNode()
        ]))
    }

    // MARK: - Collision & Line-of-Sight Math

    private func resolveWallCollision(
        from pos: SIMD3<Float>,
        delta: SIMD3<Float>,
        walls: [WallCollider],
        radius: Float
    ) -> SIMD3<Float> {
        var result = pos
        let tryX = SIMD3<Float>(pos.x + delta.x, 0, pos.z)
        if !isBlockedByWall(tryX, walls: walls, radius: radius) {
            result.x = tryX.x
        }
        let tryZ = SIMD3<Float>(result.x, 0, pos.z + delta.z)
        if !isBlockedByWall(tryZ, walls: walls, radius: radius) {
            result.z = tryZ.z
        }
        return result
    }

    private func isBlockedByWall(_ point: SIMD3<Float>, walls: [WallCollider], radius: Float) -> Bool {
        for wall in walls {
            if wall.expanded(by: radius).contains(x: point.x, z: point.z) {
                return true
            }
        }
        return false
    }

    private func hasLineOfSight(from a: SIMD3<Float>, to b: SIMD3<Float>, walls: [WallCollider]) -> Bool {
        let steps = 12
        for i in 1..<steps {
            let t = Float(i) / Float(steps)
            let p = simd_mix(a, b, SIMD3<Float>(repeating: t))
            for wall in walls where wall.blocksVision {
                if wall.contains(x: p.x, z: p.z) {
                    return false
                }
            }
        }
        return true
    }

    private func distancePointToSegmentXZ(point: SIMD3<Float>, a: SIMD3<Float>, b: SIMD3<Float>) -> Float {
        let p = SIMD2<Float>(point.x, point.z)
        let v = SIMD2<Float>(a.x, a.z)
        let w = SIMD2<Float>(b.x, b.z)
        let l2 = simd_length_squared(w - v)
        if l2 < 0.0001 { return simd_length(p - v) }
        let t = max(0, min(1, simd_dot(p - v, w - v) / l2))
        let proj = v + t * (w - v)
        return simd_length(p - proj)
    }

    private func lerpAngle(from a: Float, to b: Float, t: Float) -> Float {
        let diff = atan2(sin(b - a), cos(b - a))
        return a + diff * t
    }
}
