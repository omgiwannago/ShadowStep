import SceneKit
import UIKit

/// Constructs handcrafted 3D claymation / matte stop-motion character rigs (zero 2D black ink outlines)
/// for the Ninja, Patrol Guard, Laser Sniper, Shield Guard, Detector Drone, and Obsidian Warden Boss.
enum ClayCharacterFactory {

    struct RigNodes {
        let root: SCNNode
        let bodyPivot: SCNNode
        let head: SCNNode
        let leftArm: SCNNode
        let rightArm: SCNNode
        let leftLeg: SCNNode
        let rightLeg: SCNNode
        let weaponMount: SCNNode
        let alertBadge: SCNNode
        let auraRing: SCNNode?
    }

    // MARK: - Player Ninja Rig

    static func makeNinja(loadout: EquippedLoadout) -> RigNodes {
        let tex = ProceduralTextureFactory.shared
        let skin = loadout.skin
        let element = loadout.element

        let primaryMat = tex.clayMaterial(color: skin.primaryUIColor, roughness: 0.78)
        let secondaryMat = tex.clayMaterial(color: skin.secondaryUIColor, roughness: 0.74)
        let faceMat = tex.clayMaterial(color: skin.skinToneUIColor, roughness: 0.72)
        let eyeMat = tex.glowingMaterial(color: skin.eyeUIColor, intensity: 1.25)
        let elemGlowMat = tex.glowingMaterial(color: element.accentUIColor, intensity: 1.1)

        let root = SCNNode()
        root.name = "ninja_root"

        // Soft contact shadow disc
        let shadowDisc = SCNCylinder(radius: 0.44, height: 0.01)
        let shadowMat = SCNMaterial()
        shadowMat.lightingModel = .constant
        shadowMat.diffuse.contents = UIColor.black.withAlphaComponent(0.42)
        shadowMat.writesToDepthBuffer = false
        shadowDisc.materials = [shadowMat]
        let shadowNode = SCNNode(geometry: shadowDisc)
        shadowNode.position = SCNVector3(0, 0.015, 0)
        root.addChildNode(shadowNode)

        // Subtle elemental ground aura ring
        let auraGeo = SCNTorus(ringRadius: 0.50, pipeRadius: 0.025)
        let auraMat = tex.glowingMaterial(color: element.accentUIColor, intensity: 0.9, opacity: 0.52)
        auraGeo.materials = [auraMat]
        let auraRing = SCNNode(geometry: auraGeo)
        auraRing.position = SCNVector3(0, 0.05, 0)
        root.addChildNode(auraRing)

        let bodyPivot = SCNNode()
        bodyPivot.name = "bodyPivot"
        root.addChildNode(bodyPivot)

        // Legs (stubby clay boots)
        let legGeo = SCNCapsule(capRadius: 0.135, height: 0.42)
        legGeo.materials = [primaryMat]
        let leftLeg = SCNNode(geometry: legGeo)
        leftLeg.position = SCNVector3(-0.16, 0.22, 0)
        bodyPivot.addChildNode(leftLeg)

        let rightLeg = SCNNode(geometry: legGeo)
        rightLeg.position = SCNVector3(0.16, 0.22, 0)
        bodyPivot.addChildNode(rightLeg)

        // Torso (plump rounded clay capsule)
        let torsoGeo = SCNCapsule(capRadius: 0.30, height: 0.72)
        torsoGeo.materials = [primaryMat]
        let torso = SCNNode(geometry: torsoGeo)
        torso.position = SCNVector3(0, 0.66, 0)
        torso.scale = SCNVector3(1.02, 0.96, 0.90)
        bodyPivot.addChildNode(torso)

        // Sash / Belt with elemental clasp
        let beltGeo = SCNTorus(ringRadius: 0.285, pipeRadius: 0.065)
        beltGeo.materials = [secondaryMat]
        let belt = SCNNode(geometry: beltGeo)
        belt.position = SCNVector3(0, 0.54, 0)
        bodyPivot.addChildNode(belt)

        let claspGeo = SCNSphere(radius: 0.065)
        claspGeo.materials = [elemGlowMat]
        let clasp = SCNNode(geometry: claspGeo)
        clasp.position = SCNVector3(0, 0.54, -0.31)
        bodyPivot.addChildNode(clasp)

        // Scarf Collar + Flowing Clay Tails
        let collarGeo = SCNTorus(ringRadius: 0.25, pipeRadius: 0.075)
        collarGeo.materials = [secondaryMat]
        let collar = SCNNode(geometry: collarGeo)
        collar.position = SCNVector3(0, 0.96, 0)
        bodyPivot.addChildNode(collar)

        let tailGeo = SCNCapsule(capRadius: 0.055, height: 0.34)
        tailGeo.materials = [secondaryMat]
        let tailL = SCNNode(geometry: tailGeo)
        tailL.position = SCNVector3(-0.08, 0.88, 0.28)
        tailL.eulerAngles = SCNVector3(0.55, 0, 0.22)
        bodyPivot.addChildNode(tailL)

        let tailR = SCNNode(geometry: tailGeo)
        tailR.position = SCNVector3(0.08, 0.86, 0.30)
        tailR.eulerAngles = SCNVector3(0.68, 0, -0.24)
        bodyPivot.addChildNode(tailR)

        // Head (chunky stop-motion sphere)
        let head = SCNNode()
        head.position = SCNVector3(0, 1.24, 0)
        bodyPivot.addChildNode(head)

        let cowlGeo = SCNSphere(radius: 0.32)
        cowlGeo.materials = [primaryMat]
        let cowl = SCNNode(geometry: cowlGeo)
        cowl.scale = SCNVector3(1.04, 0.96, 1.0)
        head.addChildNode(cowl)

        // Headband with elemental accent
        let bandGeo = SCNTorus(ringRadius: 0.30, pipeRadius: 0.042)
        bandGeo.materials = [secondaryMat]
        let band = SCNNode(geometry: bandGeo)
        band.position = SCNVector3(0, 0.08, 0)
        head.addChildNode(band)

        let crestGeo = SCNBox(width: 0.14, height: 0.07, length: 0.04, chamferRadius: 0.02)
        crestGeo.materials = [elemGlowMat]
        let crest = SCNNode(geometry: crestGeo)
        crest.position = SCNVector3(0, 0.09, -0.31)
        head.addChildNode(crest)

        // Face slit opening (facing -Z forward)
        let slitGeo = SCNBox(width: 0.36, height: 0.14, length: 0.12, chamferRadius: 0.05)
        slitGeo.materials = [faceMat]
        let slit = SCNNode(geometry: slitGeo)
        slit.position = SCNVector3(0, -0.01, -0.25)
        head.addChildNode(slit)

        // Expressive Glowing Clay Eyes (angled slightly for determined ninja look)
        let eyeGeo = SCNSphere(radius: 0.046)
        eyeGeo.materials = [eyeMat]
        let leftEye = SCNNode(geometry: eyeGeo)
        leftEye.position = SCNVector3(-0.088, 0.0, -0.305)
        leftEye.scale = SCNVector3(1.15, 0.85, 0.7)
        head.addChildNode(leftEye)

        let rightEye = SCNNode(geometry: eyeGeo)
        rightEye.position = SCNVector3(0.088, 0.0, -0.305)
        rightEye.scale = SCNVector3(1.15, 0.85, 0.7)
        head.addChildNode(rightEye)

        // Arms
        let armGeo = SCNCapsule(capRadius: 0.11, height: 0.44)
        armGeo.materials = [primaryMat]

        let leftArm = SCNNode()
        leftArm.position = SCNVector3(-0.34, 0.82, 0)
        let leftArmMesh = SCNNode(geometry: armGeo)
        leftArmMesh.position = SCNVector3(0, -0.14, -0.06)
        leftArmMesh.eulerAngles = SCNVector3(0.35, 0, 0.18)
        leftArm.addChildNode(leftArmMesh)
        bodyPivot.addChildNode(leftArm)

        let rightArm = SCNNode()
        rightArm.position = SCNVector3(0.34, 0.82, 0)
        let rightArmMesh = SCNNode(geometry: armGeo)
        rightArmMesh.position = SCNVector3(0, -0.14, -0.06)
        rightArmMesh.eulerAngles = SCNVector3(0.35, 0, -0.18)
        rightArm.addChildNode(rightArmMesh)
        bodyPivot.addChildNode(rightArm)

        // Weapon Mounts
        let weaponMount = SCNNode()
        weaponMount.position = SCNVector3(0.02, -0.26, -0.18)
        rightArm.addChildNode(weaponMount)

        attachWeapon(loadout.weapon, element: element, toRightMount: weaponMount, leftArm: leftArm)

        let alertBadge = SCNNode()
        alertBadge.position = SCNVector3(0, 1.82, 0)
        bodyPivot.addChildNode(alertBadge)

        return RigNodes(
            root: root,
            bodyPivot: bodyPivot,
            head: head,
            leftArm: leftArm,
            rightArm: rightArm,
            leftLeg: leftLeg,
            rightLeg: rightLeg,
            weaponMount: weaponMount,
            alertBadge: alertBadge,
            auraRing: auraRing
        )
    }

    private static func attachWeapon(
        _ weapon: WeaponType,
        element: ElementType,
        toRightMount rightMount: SCNNode,
        leftArm: SCNNode
    ) {
        let tex = ProceduralTextureFactory.shared
        let steelMat = tex.metalMaterial(color: UIColor(red: 0.78, green: 0.83, blue: 0.88, alpha: 1.0), roughness: 0.22, metalness: 0.88)
        let handleMat = tex.clayMaterial(color: UIColor(red: 0.18, green: 0.17, blue: 0.20, alpha: 1.0))
        let edgeGlowMat = tex.glowingMaterial(color: element.accentUIColor, intensity: 1.1)

        switch weapon {
        case .katana:
            let hilt = SCNNode(geometry: SCNCylinder(radius: 0.032, height: 0.24))
            hilt.geometry?.materials = [handleMat]
            hilt.eulerAngles = SCNVector3(Float.pi / 2.2, 0, 0)
            rightMount.addChildNode(hilt)

            let guardDisc = SCNNode(geometry: SCNCylinder(radius: 0.075, height: 0.025))
            guardDisc.geometry?.materials = [edgeGlowMat]
            guardDisc.position = SCNVector3(0, 0.02, -0.12)
            guardDisc.eulerAngles = SCNVector3(Float.pi / 2.2, 0, 0)
            rightMount.addChildNode(guardDisc)

            let blade = SCNNode(geometry: SCNBox(width: 0.026, height: 0.06, length: 0.84, chamferRadius: 0.01))
            blade.geometry?.materials = [steelMat]
            blade.position = SCNVector3(0, 0.06, -0.52)
            blade.eulerAngles = SCNVector3(-0.08, 0, 0)
            rightMount.addChildNode(blade)

            let edgeStrip = SCNNode(geometry: SCNBox(width: 0.030, height: 0.016, length: 0.80, chamferRadius: 0.005))
            edgeStrip.geometry?.materials = [edgeGlowMat]
            edgeStrip.position = SCNVector3(0, 0.035, -0.52)
            edgeStrip.eulerAngles = SCNVector3(-0.08, 0, 0)
            rightMount.addChildNode(edgeStrip)

        case .dualDaggers:
            func makeDagger() -> SCNNode {
                let container = SCNNode()
                let hilt = SCNNode(geometry: SCNCylinder(radius: 0.028, height: 0.16))
                hilt.geometry?.materials = [handleMat]
                hilt.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
                container.addChildNode(hilt)

                let blade = SCNNode(geometry: SCNPyramid(width: 0.07, height: 0.44, length: 0.03))
                blade.geometry?.materials = [steelMat]
                blade.position = SCNVector3(0, 0, -0.08)
                blade.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
                container.addChildNode(blade)

                let core = SCNNode(geometry: SCNBox(width: 0.022, height: 0.022, length: 0.28, chamferRadius: 0.008))
                core.geometry?.materials = [edgeGlowMat]
                core.position = SCNVector3(0, 0, -0.22)
                container.addChildNode(core)
                return container
            }
            rightMount.addChildNode(makeDagger())
            let leftMount = SCNNode()
            leftMount.position = SCNVector3(-0.02, -0.26, -0.18)
            leftMount.addChildNode(makeDagger())
            leftArm.addChildNode(leftMount)

        case .kunaiBlade:
            let ring = SCNNode(geometry: SCNTorus(ringRadius: 0.055, pipeRadius: 0.016))
            ring.geometry?.materials = [edgeGlowMat]
            ring.position = SCNVector3(0, 0, 0.14)
            ring.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            rightMount.addChildNode(ring)

            let grip = SCNNode(geometry: SCNCylinder(radius: 0.026, height: 0.20))
            grip.geometry?.materials = [handleMat]
            grip.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            rightMount.addChildNode(grip)

            let head = SCNNode(geometry: SCNCone(topRadius: 0.0, bottomRadius: 0.09, height: 0.54))
            head.geometry?.materials = [steelMat]
            head.position = SCNVector3(0, 0, -0.34)
            head.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
            head.scale = SCNVector3(1.0, 1.0, 0.35)
            rightMount.addChildNode(head)

            let trim = SCNNode(geometry: SCNTorus(ringRadius: 0.06, pipeRadius: 0.015))
            trim.geometry?.materials = [edgeGlowMat]
            trim.position = SCNVector3(0, 0, -0.10)
            trim.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            rightMount.addChildNode(trim)

        case .staff:
            let pole = SCNNode(geometry: SCNCylinder(radius: 0.036, height: 1.55))
            pole.geometry?.materials = [tex.walnutWoodMaterial()]
            pole.position = SCNVector3(0, 0.06, -0.22)
            pole.eulerAngles = SCNVector3(Float.pi / 2.6, 0, 0.16)
            rightMount.addChildNode(pole)

            let capTop = SCNNode(geometry: SCNCylinder(radius: 0.046, height: 0.16))
            capTop.geometry?.materials = [edgeGlowMat]
            capTop.position = SCNVector3(0, 0.72, 0)
            pole.addChildNode(capTop)

            let capBottom = SCNNode(geometry: SCNCylinder(radius: 0.046, height: 0.16))
            capBottom.geometry?.materials = [edgeGlowMat]
            capBottom.position = SCNVector3(0, -0.72, 0)
            pole.addChildNode(capBottom)
        }
    }

    // MARK: - Enemy Rigs

    static func makeEnemy(archetype: EnemyArchetype) -> RigNodes {
        switch archetype {
        case .detectorDrone:
            return makeDetectorDrone()
        case .bossWarden:
            return makeBossWarden()
        case .patrolGuard, .laserSniper, .shieldGuard:
            return makeHumanoidEnemy(archetype: archetype)
        }
    }

    private static func makeHumanoidEnemy(archetype: EnemyArchetype) -> RigNodes {
        let tex = ProceduralTextureFactory.shared

        let suitColor: UIColor
        let accentColor: UIColor
        let visorColor: UIColor
        let torsoScale: SCNVector3

        switch archetype {
        case .patrolGuard:
            suitColor = UIColor(red: 0.24, green: 0.31, blue: 0.42, alpha: 1.0)
            accentColor = UIColor(red: 0.88, green: 0.74, blue: 0.28, alpha: 1.0)
            visorColor = UIColor(red: 0.14, green: 0.16, blue: 0.22, alpha: 1.0)
            torsoScale = SCNVector3(1.06, 0.98, 0.94)
        case .laserSniper:
            suitColor = UIColor(red: 0.22, green: 0.27, blue: 0.25, alpha: 1.0)
            accentColor = UIColor(red: 0.96, green: 0.25, blue: 0.28, alpha: 1.0)
            visorColor = UIColor(red: 1.0, green: 0.24, blue: 0.28, alpha: 1.0)
            torsoScale = SCNVector3(0.95, 1.0, 0.90)
        case .shieldGuard:
            suitColor = UIColor(red: 0.26, green: 0.27, blue: 0.33, alpha: 1.0)
            accentColor = UIColor(red: 0.95, green: 0.62, blue: 0.18, alpha: 1.0)
            visorColor = UIColor(red: 0.98, green: 0.70, blue: 0.22, alpha: 1.0)
            torsoScale = SCNVector3(1.24, 1.04, 1.06)
        default:
            suitColor = .gray
            accentColor = .yellow
            visorColor = .black
            torsoScale = SCNVector3(1, 1, 1)
        }

        let suitMat = tex.clayMaterial(color: suitColor, roughness: 0.76)
        let accentMat = tex.clayMaterial(color: accentColor, roughness: 0.68)
        let faceMat = tex.clayMaterial(color: UIColor(red: 0.90, green: 0.76, blue: 0.66, alpha: 1.0), roughness: 0.74)
        let darkEyeMat = tex.clayMaterial(color: UIColor(red: 0.12, green: 0.13, blue: 0.16, alpha: 1.0), roughness: 0.3)

        let root = SCNNode()
        root.name = "enemy_\(archetype.rawValue)"

        // Contact shadow
        let shadowDisc = SCNCylinder(radius: archetype == .shieldGuard ? 0.56 : 0.45, height: 0.01)
        let shadowMat = SCNMaterial()
        shadowMat.lightingModel = .constant
        shadowMat.diffuse.contents = UIColor.black.withAlphaComponent(0.42)
        shadowMat.writesToDepthBuffer = false
        shadowDisc.materials = [shadowMat]
        let shadowNode = SCNNode(geometry: shadowDisc)
        shadowNode.position = SCNVector3(0, 0.015, 0)
        root.addChildNode(shadowNode)

        let bodyPivot = SCNNode()
        root.addChildNode(bodyPivot)

        // Legs
        let legGeo = SCNCapsule(capRadius: 0.14, height: 0.42)
        legGeo.materials = [suitMat]
        let leftLeg = SCNNode(geometry: legGeo)
        leftLeg.position = SCNVector3(-0.17, 0.22, 0)
        bodyPivot.addChildNode(leftLeg)

        let rightLeg = SCNNode(geometry: legGeo)
        rightLeg.position = SCNVector3(0.17, 0.22, 0)
        bodyPivot.addChildNode(rightLeg)

        // Torso
        let torsoGeo = SCNCapsule(capRadius: 0.31, height: 0.74)
        torsoGeo.materials = [suitMat]
        let torso = SCNNode(geometry: torsoGeo)
        torso.position = SCNVector3(0, 0.68, 0)
        torso.scale = torsoScale
        bodyPivot.addChildNode(torso)

        // Vest / Shoulder trim
        let chestPlate = SCNNode(geometry: SCNBox(width: 0.52, height: 0.36, length: 0.44, chamferRadius: 0.12))
        chestPlate.geometry?.materials = [tex.clayMaterial(color: suitColor.withAlphaComponent(1.0), roughness: 0.62)]
        chestPlate.position = SCNVector3(0, 0.72, 0)
        bodyPivot.addChildNode(chestPlate)

        let badge = SCNNode(geometry: SCNBox(width: 0.12, height: 0.06, length: 0.04, chamferRadius: 0.02))
        badge.geometry?.materials = [accentMat]
        badge.position = SCNVector3(0.12, 0.78, -0.23)
        bodyPivot.addChildNode(badge)

        // Head
        let head = SCNNode()
        head.position = SCNVector3(0, 1.26, 0)
        bodyPivot.addChildNode(head)

        let headGeo = SCNSphere(radius: 0.31)
        headGeo.materials = [faceMat]
        head.addChildNode(SCNNode(geometry: headGeo))

        // Eyes
        let eyeGeo = SCNSphere(radius: 0.04)
        eyeGeo.materials = [darkEyeMat]
        let lEye = SCNNode(geometry: eyeGeo)
        lEye.position = SCNVector3(-0.09, 0.02, -0.28)
        head.addChildNode(lEye)

        let rEye = SCNNode(geometry: eyeGeo)
        rEye.position = SCNVector3(0.09, 0.02, -0.28)
        head.addChildNode(rEye)

        // Headgear per archetype
        switch archetype {
        case .patrolGuard:
            let capDome = SCNNode(geometry: SCNSphere(radius: 0.325))
            capDome.geometry?.materials = [suitMat]
            capDome.position = SCNVector3(0, 0.08, 0.02)
            capDome.scale = SCNVector3(1.0, 0.72, 1.04)
            head.addChildNode(capDome)

            let brim = SCNNode(geometry: SCNBox(width: 0.38, height: 0.06, length: 0.26, chamferRadius: 0.025))
            brim.geometry?.materials = [tex.clayMaterial(color: visorColor, roughness: 0.35)]
            brim.position = SCNVector3(0, 0.10, -0.26)
            brim.eulerAngles = SCNVector3(0.14, 0, 0)
            head.addChildNode(brim)

        case .laserSniper:
            let hood = SCNNode(geometry: SCNSphere(radius: 0.335))
            hood.geometry?.materials = [suitMat]
            hood.position = SCNVector3(0, 0.04, 0.04)
            head.addChildNode(hood)

            let optic = SCNNode(geometry: SCNCylinder(radius: 0.075, height: 0.14))
            optic.geometry?.materials = [tex.glowingMaterial(color: visorColor, intensity: 1.4)]
            optic.position = SCNVector3(0.09, 0.03, -0.29)
            optic.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            head.addChildNode(optic)

        case .shieldGuard:
            let helmet = SCNNode(geometry: SCNSphere(radius: 0.35))
            helmet.geometry?.materials = [suitMat]
            helmet.position = SCNVector3(0, 0.05, 0.0)
            head.addChildNode(helmet)

            let visor = SCNNode(geometry: SCNBox(width: 0.44, height: 0.11, length: 0.18, chamferRadius: 0.04))
            visor.geometry?.materials = [tex.glowingMaterial(color: visorColor, intensity: 1.0)]
            visor.position = SCNVector3(0, 0.03, -0.28)
            head.addChildNode(visor)

        default:
            break
        }

        // Arms
        let armGeo = SCNCapsule(capRadius: 0.115, height: 0.44)
        armGeo.materials = [suitMat]

        let leftArm = SCNNode()
        leftArm.position = SCNVector3(-0.36, 0.84, 0)
        let lMesh = SCNNode(geometry: armGeo)
        lMesh.position = SCNVector3(0, -0.14, -0.10)
        lMesh.eulerAngles = SCNVector3(0.6, 0, 0.12)
        leftArm.addChildNode(lMesh)
        bodyPivot.addChildNode(leftArm)

        let rightArm = SCNNode()
        rightArm.position = SCNVector3(0.36, 0.84, 0)
        let rMesh = SCNNode(geometry: armGeo)
        rMesh.position = SCNVector3(0, -0.14, -0.14)
        rMesh.eulerAngles = SCNVector3(0.85, 0, -0.12)
        rightArm.addChildNode(rMesh)
        bodyPivot.addChildNode(rightArm)

        let weaponMount = SCNNode()
        weaponMount.position = SCNVector3(0, -0.18, -0.26)
        rightArm.addChildNode(weaponMount)

        switch archetype {
        case .patrolGuard:
            // Chunky flashlight
            let tube = SCNNode(geometry: SCNCylinder(radius: 0.055, height: 0.28))
            tube.geometry?.materials = [tex.metalMaterial(color: .darkGray)]
            tube.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            weaponMount.addChildNode(tube)

            let lens = SCNNode(geometry: SCNCylinder(radius: 0.06, height: 0.03))
            lens.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.92, blue: 0.45, alpha: 1.0), intensity: 1.5)]
            lens.position = SCNVector3(0, 0, -0.15)
            lens.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            weaponMount.addChildNode(lens)

        case .laserSniper:
            let rifle = SCNNode(geometry: SCNBox(width: 0.09, height: 0.12, length: 0.95, chamferRadius: 0.03))
            rifle.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.18, green: 0.20, blue: 0.24, alpha: 1.0), roughness: 0.35)]
            rifle.position = SCNVector3(-0.08, 0.04, -0.24)
            weaponMount.addChildNode(rifle)

            let muzzle = SCNNode(geometry: SCNSphere(radius: 0.05))
            muzzle.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.2, blue: 0.24, alpha: 1.0), intensity: 1.8)]
            muzzle.position = SCNVector3(-0.08, 0.04, -0.74)
            weaponMount.addChildNode(muzzle)

        case .shieldGuard:
            // Heavy Front Riot Shield
            let shield = SCNNode(geometry: SCNBox(width: 0.96, height: 1.18, length: 0.10, chamferRadius: 0.06))
            shield.geometry?.materials = [tex.metalMaterial(color: UIColor(red: 0.22, green: 0.26, blue: 0.34, alpha: 1.0), roughness: 0.32, metalness: 0.72)]
            shield.position = SCNVector3(0.0, 0.72, -0.58)
            shield.name = "riot_shield"
            bodyPivot.addChildNode(shield)

            let viewport = SCNNode(geometry: SCNBox(width: 0.54, height: 0.18, length: 0.12, chamferRadius: 0.03))
            viewport.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 0.98, green: 0.72, blue: 0.22, alpha: 1.0), intensity: 0.9, opacity: 0.85)]
            viewport.position = SCNVector3(0, 0.26, -0.01)
            shield.addChildNode(viewport)

            let stripe = SCNNode(geometry: SCNBox(width: 0.84, height: 0.10, length: 0.11, chamferRadius: 0.02))
            stripe.geometry?.materials = [accentMat]
            stripe.position = SCNVector3(0, -0.24, -0.01)
            shield.addChildNode(stripe)

        default:
            break
        }

        let alertBadge = makeAlertBadge()
        alertBadge.position = SCNVector3(0, 1.92, 0)
        bodyPivot.addChildNode(alertBadge)

        return RigNodes(
            root: root,
            bodyPivot: bodyPivot,
            head: head,
            leftArm: leftArm,
            rightArm: rightArm,
            leftLeg: leftLeg,
            rightLeg: rightLeg,
            weaponMount: weaponMount,
            alertBadge: alertBadge,
            auraRing: nil
        )
    }

    // MARK: - Detector Drone Rig

    private static func makeDetectorDrone() -> RigNodes {
        let tex = ProceduralTextureFactory.shared
        let shellMat = tex.clayMaterial(color: UIColor(red: 0.84, green: 0.87, blue: 0.92, alpha: 1.0), roughness: 0.52, metalness: 0.18)
        let trimMat = tex.metalMaterial(color: UIColor(red: 0.18, green: 0.20, blue: 0.26, alpha: 1.0), roughness: 0.35)
        let eyeMat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.56, blue: 0.18, alpha: 1.0), intensity: 1.6)

        let root = SCNNode()
        root.name = "enemy_detectorDrone"

        let shadowDisc = SCNCylinder(radius: 0.38, height: 0.01)
        let shadowMat = SCNMaterial()
        shadowMat.lightingModel = .constant
        shadowMat.diffuse.contents = UIColor.black.withAlphaComponent(0.32)
        shadowMat.writesToDepthBuffer = false
        shadowDisc.materials = [shadowMat]
        let shadowNode = SCNNode(geometry: shadowDisc)
        shadowNode.position = SCNVector3(0, 0.015, 0)
        root.addChildNode(shadowNode)

        let bodyPivot = SCNNode()
        bodyPivot.position = SCNVector3(0, 1.15, 0)
        root.addChildNode(bodyPivot)

        let sphere = SCNNode(geometry: SCNSphere(radius: 0.34))
        sphere.geometry?.materials = [shellMat]
        sphere.scale = SCNVector3(1.12, 0.86, 1.12)
        bodyPivot.addChildNode(sphere)

        let ring = SCNNode(geometry: SCNTorus(ringRadius: 0.44, pipeRadius: 0.045))
        ring.geometry?.materials = [trimMat]
        bodyPivot.addChildNode(ring)

        let lens = SCNNode(geometry: SCNSphere(radius: 0.12))
        lens.geometry?.materials = [eyeMat]
        lens.position = SCNVector3(0, 0, -0.34)
        bodyPivot.addChildNode(lens)

        // Subtle bobbing animation
        let bobUp = SCNAction.moveBy(x: 0, y: 0.14, z: 0, duration: 1.1)
        bobUp.timingMode = .easeInEaseOut
        let bobDown = bobUp.reversed()
        bodyPivot.runAction(SCNAction.repeatForever(SCNAction.sequence([bobUp, bobDown])))

        let dummy = SCNNode()
        let alertBadge = makeAlertBadge()
        alertBadge.position = SCNVector3(0, 0.72, 0)
        bodyPivot.addChildNode(alertBadge)

        return RigNodes(
            root: root,
            bodyPivot: bodyPivot,
            head: sphere,
            leftArm: dummy,
            rightArm: dummy,
            leftLeg: dummy,
            rightLeg: dummy,
            weaponMount: lens,
            alertBadge: alertBadge,
            auraRing: ring
        )
    }

    // MARK: - Mini-Boss: Obsidian Warden

    private static func makeBossWarden() -> RigNodes {
        let tex = ProceduralTextureFactory.shared
        let armorMat = tex.clayMaterial(color: UIColor(red: 0.15, green: 0.14, blue: 0.20, alpha: 1.0), roughness: 0.62, metalness: 0.25)
        let trimMat = tex.metalMaterial(color: UIColor(red: 0.82, green: 0.64, blue: 0.26, alpha: 1.0), roughness: 0.26, metalness: 0.86)
        let coreMat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.24, blue: 0.34, alpha: 1.0), intensity: 1.6)

        let root = SCNNode()
        root.name = "enemy_bossWarden"

        let shadowDisc = SCNCylinder(radius: 0.78, height: 0.01)
        let shadowMat = SCNMaterial()
        shadowMat.lightingModel = .constant
        shadowMat.diffuse.contents = UIColor.black.withAlphaComponent(0.50)
        shadowMat.writesToDepthBuffer = false
        shadowDisc.materials = [shadowMat]
        let shadowNode = SCNNode(geometry: shadowDisc)
        shadowNode.position = SCNVector3(0, 0.015, 0)
        root.addChildNode(shadowNode)

        let auraGeo = SCNTorus(ringRadius: 0.86, pipeRadius: 0.035)
        auraGeo.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.24, blue: 0.34, alpha: 1.0), intensity: 1.2, opacity: 0.6)]
        let auraRing = SCNNode(geometry: auraGeo)
        auraRing.position = SCNVector3(0, 0.06, 0)
        root.addChildNode(auraRing)

        let bodyPivot = SCNNode()
        bodyPivot.scale = SCNVector3(1.38, 1.38, 1.38)
        root.addChildNode(bodyPivot)

        let legGeo = SCNCapsule(capRadius: 0.16, height: 0.44)
        legGeo.materials = [armorMat]
        let leftLeg = SCNNode(geometry: legGeo)
        leftLeg.position = SCNVector3(-0.20, 0.23, 0)
        bodyPivot.addChildNode(leftLeg)

        let rightLeg = SCNNode(geometry: legGeo)
        rightLeg.position = SCNVector3(0.20, 0.23, 0)
        bodyPivot.addChildNode(rightLeg)

        let torso = SCNNode(geometry: SCNCapsule(capRadius: 0.38, height: 0.82))
        torso.geometry?.materials = [armorMat]
        torso.position = SCNVector3(0, 0.72, 0)
        bodyPivot.addChildNode(torso)

        // Glowing back weak-point core (telegraphs flanking from behind!)
        let backCore = SCNNode(geometry: SCNSphere(radius: 0.16))
        backCore.geometry?.materials = [coreMat]
        backCore.position = SCNVector3(0, 0.78, 0.34)
        bodyPivot.addChildNode(backCore)

        // Pauldrons
        let pauldronGeo = SCNSphere(radius: 0.22)
        pauldronGeo.materials = [trimMat]
        let pL = SCNNode(geometry: pauldronGeo)
        pL.position = SCNVector3(-0.44, 0.94, 0)
        pL.scale = SCNVector3(1.1, 0.75, 1.0)
        bodyPivot.addChildNode(pL)

        let pR = SCNNode(geometry: pauldronGeo)
        pR.position = SCNVector3(0.44, 0.94, 0)
        pR.scale = SCNVector3(1.1, 0.75, 1.0)
        bodyPivot.addChildNode(pR)

        // Head + Shogun Horns
        let head = SCNNode()
        head.position = SCNVector3(0, 1.32, 0)
        bodyPivot.addChildNode(head)

        let helm = SCNNode(geometry: SCNSphere(radius: 0.34))
        helm.geometry?.materials = [armorMat]
        head.addChildNode(helm)

        let visor = SCNNode(geometry: SCNBox(width: 0.44, height: 0.10, length: 0.18, chamferRadius: 0.03))
        visor.geometry?.materials = [coreMat]
        visor.position = SCNVector3(0, 0.02, -0.28)
        head.addChildNode(visor)

        let hornGeo = SCNCone(topRadius: 0.0, bottomRadius: 0.06, height: 0.36)
        hornGeo.materials = [trimMat]
        let hornL = SCNNode(geometry: hornGeo)
        hornL.position = SCNVector3(-0.18, 0.28, -0.06)
        hornL.eulerAngles = SCNVector3(-0.2, 0, 0.45)
        head.addChildNode(hornL)

        let hornR = SCNNode(geometry: hornGeo)
        hornR.position = SCNVector3(0.18, 0.28, -0.06)
        hornR.eulerAngles = SCNVector3(-0.2, 0, -0.45)
        head.addChildNode(hornR)

        // Arms & Front Energy Shield
        let armGeo = SCNCapsule(capRadius: 0.13, height: 0.48)
        armGeo.materials = [armorMat]
        let leftArm = SCNNode(geometry: armGeo)
        leftArm.position = SCNVector3(-0.46, 0.72, -0.10)
        bodyPivot.addChildNode(leftArm)

        let rightArm = SCNNode(geometry: armGeo)
        rightArm.position = SCNVector3(0.46, 0.72, -0.10)
        bodyPivot.addChildNode(rightArm)

        let shield = SCNNode(geometry: SCNBox(width: 0.92, height: 0.98, length: 0.08, chamferRadius: 0.04))
        shield.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.28, blue: 0.38, alpha: 1.0), intensity: 0.85, opacity: 0.38)]
        shield.position = SCNVector3(0, 0.74, -0.62)
        bodyPivot.addChildNode(shield)

        let weaponMount = SCNNode()
        weaponMount.position = SCNVector3(0, 0, -0.3)
        rightArm.addChildNode(weaponMount)

        let alertBadge = makeAlertBadge()
        alertBadge.position = SCNVector3(0, 2.02, 0)
        bodyPivot.addChildNode(alertBadge)

        return RigNodes(
            root: root,
            bodyPivot: bodyPivot,
            head: head,
            leftArm: leftArm,
            rightArm: rightArm,
            leftLeg: leftLeg,
            rightLeg: rightLeg,
            weaponMount: weaponMount,
            alertBadge: alertBadge,
            auraRing: auraRing
        )
    }

    // MARK: - 3D Alert / Status Indicator Above Enemy Heads

    private static func makeAlertBadge() -> SCNNode {
        let tex = ProceduralTextureFactory.shared
        let badge = SCNNode()
        badge.isHidden = true

        let bar = SCNNode(geometry: SCNCapsule(capRadius: 0.055, height: 0.32))
        bar.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.82, blue: 0.20, alpha: 1.0), intensity: 1.5)]
        bar.position = SCNVector3(0, 0.18, 0)
        bar.name = "badge_bar"
        badge.addChildNode(bar)

        let dot = SCNNode(geometry: SCNSphere(radius: 0.06))
        dot.geometry?.materials = [tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.82, blue: 0.20, alpha: 1.0), intensity: 1.5)]
        dot.position = SCNVector3(0, -0.06, 0)
        dot.name = "badge_dot"
        badge.addChildNode(dot)

        // Always face camera cleanly via billboard constraint
        let billboard = SCNBillboardConstraint()
        billboard.freeAxes = .all
        badge.constraints = [billboard]
        return badge
    }

    static func updateAlertBadge(_ badge: SCNNode, state: String) {
        let tex = ProceduralTextureFactory.shared
        switch state {
        case "none":
            badge.isHidden = true
        case "suspicious":
            badge.isHidden = false
            let mat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.80, blue: 0.20, alpha: 1.0), intensity: 1.4)
            badge.childNodes.forEach { $0.geometry?.materials = [mat] }
        case "alert":
            badge.isHidden = false
            let mat = tex.glowingMaterial(color: UIColor(red: 1.0, green: 0.22, blue: 0.26, alpha: 1.0), intensity: 1.7)
            badge.childNodes.forEach { $0.geometry?.materials = [mat] }
        case "stunned":
            badge.isHidden = false
            let mat = tex.glowingMaterial(color: UIColor(red: 0.45, green: 0.90, blue: 1.0, alpha: 1.0), intensity: 1.5)
            badge.childNodes.forEach { $0.geometry?.materials = [mat] }
        default:
            badge.isHidden = true
        }
    }
}
