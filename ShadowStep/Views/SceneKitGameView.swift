import SwiftUI
import SceneKit
import UIKit

// MARK: - Main 3D Gameplay View with Clean Joystick & Camera Gesture Isolation

struct SceneKitGameView: UIViewRepresentable {
    let controller: GameSceneController

    func makeUIView(context: Context) -> GameHostUIView {
        let host = GameHostUIView(controller: controller)
        return host
    }

    func updateUIView(_ uiView: GameHostUIView, context: Context) {
        uiView.scnView.isPlaying = (controller.state.phase == .playing)
    }
}

final class GameHostUIView: UIView {
    let scnView = SCNView()
    private let controller: GameSceneController

    // Floating Joystick Touch Tracking
    private weak var joystickTouch: UITouch?
    private var joystickOrigin: CGPoint = .zero
    private var joystickCommitted: Bool = false
    private let maxJoystickRadius: CGFloat = 56.0
    private let commitThreshold: CGFloat = 10.0

    init(controller: GameSceneController) {
        self.controller = controller
        super.init(frame: .zero)
        isMultipleTouchEnabled = true
        backgroundColor = UIColor(red: 0.045, green: 0.055, blue: 0.088, alpha: 1.0)

        scnView.translatesAutoresizingMaskIntoConstraints = false
        scnView.scene = controller.scene
        scnView.pointOfView = controller.cameraController.cameraNode
        scnView.delegate = controller
        scnView.isPlaying = true
        scnView.loops = true
        scnView.allowsCameraControl = false
        scnView.antialiasingMode = .multisampling4X
        scnView.preferredFramesPerSecond = 60
        scnView.backgroundColor = backgroundColor
        scnView.isMultipleTouchEnabled = true
        addSubview(scnView)

        NSLayoutConstraint.activate([
            scnView.leadingAnchor.constraint(equalTo: leadingAnchor),
            scnView.trailingAnchor.constraint(equalTo: trailingAnchor),
            scnView.topAnchor.constraint(equalTo: topAnchor),
            scnView.bottomAnchor.constraint(equalTo: bottomAnchor)
        ])

        // Attach 3D CameraController (orbit, pinch, scout pan) with strict joystick touch isolation
        controller.cameraController.attach(
            to: self,
            joystickZoneCheck: { [weak self] point, size in
                self?.isPointInJoystickZone(point, size: size) ?? false
            },
            isJoystickActive: { [weak self] in
                guard let self else { return false }
                return self.joystickTouch != nil && self.joystickCommitted
            },
            onOffsetStatusChange: { [weak controller] isOffset in
                controller?.state.showRecenterButton = isOffset
            }
        )
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    /// Bottom-half touch zone reserved for one-thumb floating joystick steering
    private func isPointInJoystickZone(_ point: CGPoint, size: CGSize) -> Bool {
        point.y >= size.height * 0.50
    }

    // MARK: - Raw Touch Handling for Zero-Latency Floating Joystick

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        let totalActive = event?.allTouches?.filter {
            $0.phase != .ended && $0.phase != .cancelled
        }.count ?? touches.count

        // If 2+ fingers touch before joystick is committed, yield cleanly to camera pinch/rotate!
        if totalActive >= 2 {
            if !joystickCommitted {
                cancelJoystick()
            }
            return
        }

        guard joystickTouch == nil, let touch = touches.first else { return }
        let loc = touch.location(in: self)
        guard isPointInJoystickZone(loc, size: bounds.size) else { return }

        joystickTouch = touch
        joystickOrigin = loc
        joystickCommitted = false

        controller.state.joystickActive = true
        controller.state.joystickOrigin = loc
        controller.state.joystickThumb = loc
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let activeTouch = joystickTouch, touches.contains(activeTouch) else { return }

        let totalActive = event?.allTouches?.filter {
            $0.phase != .ended && $0.phase != .cancelled
        }.count ?? 1

        if totalActive >= 2 && !joystickCommitted {
            cancelJoystick()
            return
        }

        let current = activeTouch.location(in: self)
        let dx = current.x - joystickOrigin.x
        let dy = current.y - joystickOrigin.y
        let dist = hypot(dx, dy)

        if dist >= commitThreshold {
            joystickCommitted = true
        }

        let clampedDist = min(dist, maxJoystickRadius)
        let nx = dist > 0.001 ? (dx / dist) * (clampedDist / maxJoystickRadius) : 0
        // Invert screen Y so pushing UP produces positive dy (+1)
        let ny = dist > 0.001 ? -(dy / dist) * (clampedDist / maxJoystickRadius) : 0

        let thumbPoint = CGPoint(
            x: joystickOrigin.x + (dist > 0.001 ? (dx / dist) * clampedDist : 0),
            y: joystickOrigin.y + (dist > 0.001 ? (dy / dist) * clampedDist : 0)
        )

        controller.updateJoystickInput(vector: CGVector(dx: nx, dy: ny), isHeld: true)

        controller.state.joystickActive = true
        controller.state.joystickOrigin = joystickOrigin
        controller.state.joystickThumb = thumbPoint
        if !controller.state.hasMovedOnce && dist > commitThreshold {
            controller.state.hasMovedOnce = true
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        if let activeTouch = joystickTouch, touches.contains(activeTouch) {
            cancelJoystick()
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        if let activeTouch = joystickTouch, touches.contains(activeTouch) {
            cancelJoystick()
        }
    }

    private func cancelJoystick() {
        joystickTouch = nil
        joystickCommitted = false
        controller.updateJoystickInput(vector: .zero, isHeld: false)
        controller.state.joystickActive = false
    }
}

// MARK: - Live 3D Claymation Ninja Turntable Preview (Used in Main Menu & LoadoutView)

struct NinjaPreview3DView: UIViewRepresentable {
    let loadout: EquippedLoadout
    var interactiveSpin: Bool = true

    func makeUIView(context: Context) -> SCNView {
        let scnView = SCNView()
        scnView.backgroundColor = .clear
        scnView.antialiasingMode = .multisampling4X
        scnView.allowsCameraControl = false
        scnView.isPlaying = true
        scnView.autoenablesDefaultLighting = false

        let scene = SCNScene()
        scene.background.contents = UIColor.clear

        // Studio nocturnal rim lighting
        let ambient = SCNLight()
        ambient.type = .ambient
        ambient.color = UIColor(red: 0.35, green: 0.42, blue: 0.56, alpha: 1.0)
        ambient.intensity = 650
        let ambNode = SCNNode()
        ambNode.light = ambient
        scene.rootNode.addChildNode(ambNode)

        let key = SCNLight()
        key.type = .directional
        key.color = UIColor(red: 0.94, green: 0.96, blue: 1.0, alpha: 1.0)
        key.intensity = 1050
        let keyNode = SCNNode()
        keyNode.light = key
        keyNode.eulerAngles = SCNVector3(-0.6, 0.5, 0)
        scene.rootNode.addChildNode(keyNode)

        let rim = SCNLight()
        rim.type = .omni
        rim.color = loadout.element.accentUIColor
        rim.intensity = 700
        let rimNode = SCNNode()
        rimNode.name = "rim_light"
        rimNode.light = rim
        rimNode.position = SCNVector3(-1.8, 2.0, -2.0)
        scene.rootNode.addChildNode(rimNode)

        // Sleek dark slate pedestal disc
        let pedestal = SCNNode(geometry: SCNCylinder(radius: 1.15, height: 0.14))
        pedestal.geometry?.materials = [ProceduralTextureFactory.shared.metalMaterial(color: UIColor(red: 0.14, green: 0.16, blue: 0.21, alpha: 1.0), roughness: 0.32)]
        pedestal.position = SCNVector3(0, -0.07, 0)
        scene.rootNode.addChildNode(pedestal)

        let turntable = SCNNode()
        turntable.name = "turntable"
        scene.rootNode.addChildNode(turntable)

        let spin = SCNAction.repeatForever(SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 9.0))
        turntable.runAction(spin)

        let camera = SCNCamera()
        camera.fieldOfView = 34
        let camNode = SCNNode()
        camNode.camera = camera
        camNode.position = SCNVector3(0, 1.45, 4.1)
        camNode.look(at: SCNVector3(0, 0.85, 0))
        scene.rootNode.addChildNode(camNode)
        scnView.pointOfView = camNode
        scnView.scene = scene

        context.coordinator.rebuildNinja(in: scene, loadout: loadout)
        return scnView
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        guard context.coordinator.lastLoadout != loadout, let scene = uiView.scene else { return }
        context.coordinator.rebuildNinja(in: scene, loadout: loadout)
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator {
        var lastLoadout: EquippedLoadout?

        func rebuildNinja(in scene: SCNScene, loadout: EquippedLoadout) {
            lastLoadout = loadout
            guard let turntable = scene.rootNode.childNode(withName: "turntable", recursively: false) else { return }
            turntable.childNodes.forEach { $0.removeFromParentNode() }

            let rig = ClayCharacterFactory.makeNinja(loadout: loadout)
            // Face forward toward the preview camera (+Z)
            rig.root.eulerAngles = SCNVector3(0, Float.pi, 0)
            turntable.addChildNode(rig.root)

            if let rim = scene.rootNode.childNode(withName: "rim_light", recursively: false) {
                rim.light?.color = loadout.element.accentUIColor
            }
        }
    }
}
