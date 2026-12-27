import SceneKit
import UIKit
import simd

/// Full 3D tactical stealth camera controller:
/// - Two-finger rotation (twist): smooth 360° yaw orbit around the focus point
/// - Two-finger pinch: smooth clamped zoom (simultaneous with rotation)
/// - One-finger vertical drag (outside joystick zone): forward/backward room scouting
/// - Quick recenter + gentle spring-back when ninja movement resumes
/// - Clean gesture priority isolating joystick drags from all camera gestures
@MainActor
final class CameraController: NSObject, UIGestureRecognizerDelegate {
    // MARK: - SceneKit Rig Nodes
    let pivotNode = SCNNode()
    let yawNode = SCNNode()
    let pitchNode = SCNNode()
    let cameraNode = SCNNode()

    // MARK: - Tuning Constants
    let defaultYaw: Float = 0.0
    let defaultDistance: Float = 15.8
    let minDistance: Float = 9.2
    let maxDistance: Float = 26.5
    let minPitch: Float = 0.78   // Closer tactical angle (~45°)
    let maxPitch: Float = 1.08   // Wider floor overview (~62°)
    let maxScoutDistance: Float = 14.0

    // MARK: - Live State
    private(set) var currentYaw: Float = 0.0
    private(set) var targetYaw: Float = 0.0
    private(set) var currentDistance: Float = 15.8
    private(set) var targetDistance: Float = 15.8
    private(set) var currentFocus: SIMD3<Float> = .zero
    private(set) var currentScoutOffset: SIMD3<Float> = .zero
    private(set) var targetScoutOffset: SIMD3<Float> = .zero

    private var floorBoundsX: ClosedRange<Float> = -12...12
    private var floorBoundsZ: ClosedRange<Float> = -16...16

    // MARK: - Gesture Recognizers & Isolation Hooks
    private weak var attachedView: UIView?
    private var rotateGesture: UIRotationGestureRecognizer?
    private var pinchGesture: UIPinchGestureRecognizer?
    private var panGesture: UIPanGestureRecognizer?

    private var isInJoystickZone: ((CGPoint, CGSize) -> Bool)?
    private var isJoystickDragging: (() -> Bool)?
    private var onCameraOffsetChanged: (@MainActor (Bool) -> Void)?
    private var lastReportedOffsetFlag: Bool = false

    private var isUserActivelyPanning: Bool = false
    private var isUserPinchingOrRotating: Bool = false
    private var shakeIntensity: Float = 0.0

    override init() {
        super.init()
        buildRig()
    }

    private func buildRig() {
        pivotNode.name = "camera_pivot"
        yawNode.name = "camera_yaw"
        pitchNode.name = "camera_pitch"
        cameraNode.name = "main_camera"

        let camera = SCNCamera()
        camera.fieldOfView = 44
        camera.zNear = 0.25
        camera.zFar = 140.0
        camera.wantsHDR = true
        camera.bloomIntensity = 0.32
        camera.bloomThreshold = 0.85
        camera.bloomBlurRadius = 6.0
        camera.vignettingIntensity = 0.28
        camera.vignettingPower = 1.4
        cameraNode.camera = camera

        pivotNode.addChildNode(yawNode)
        yawNode.addChildNode(pitchNode)
        pitchNode.addChildNode(cameraNode)

        applyRigTransforms()
    }

    // MARK: - Attachment & Floor Bounds

    func attach(
        to view: UIView,
        joystickZoneCheck: @escaping (CGPoint, CGSize) -> Bool,
        isJoystickActive: @escaping () -> Bool,
        onOffsetStatusChange: @escaping @MainActor (Bool) -> Void
    ) {
        detachGestures()
        self.attachedView = view
        self.isInJoystickZone = joystickZoneCheck
        self.isJoystickDragging = isJoystickActive
        self.onCameraOffsetChanged = onOffsetStatusChange

        let rotate = UIRotationGestureRecognizer(target: self, action: #selector(handleRotation(_:)))
        rotate.delegate = self
        rotate.cancelsTouchesInView = false
        view.addGestureRecognizer(rotate)
        self.rotateGesture = rotate

        let pinch = UIPinchGestureRecognizer(target: self, action: #selector(handlePinch(_:)))
        pinch.delegate = self
        pinch.cancelsTouchesInView = false
        view.addGestureRecognizer(pinch)
        self.pinchGesture = pinch

        let pan = UIPanGestureRecognizer(target: self, action: #selector(handleScoutPan(_:)))
        pan.minimumNumberOfTouches = 1
        pan.maximumNumberOfTouches = 1
        pan.delegate = self
        pan.cancelsTouchesInView = false
        view.addGestureRecognizer(pan)
        self.panGesture = pan
    }

    func detachGestures() {
        if let view = attachedView {
            if let r = rotateGesture { view.removeGestureRecognizer(r) }
            if let p = pinchGesture { view.removeGestureRecognizer(p) }
            if let pan = panGesture { view.removeGestureRecognizer(pan) }
        }
        rotateGesture = nil
        pinchGesture = nil
        panGesture = nil
    }

    func configureForFloor(
        playerStart: SIMD3<Float>,
        boundsX: ClosedRange<Float>,
        boundsZ: ClosedRange<Float>
    ) {
        self.floorBoundsX = boundsX
        self.floorBoundsZ = boundsZ
        self.currentYaw = defaultYaw
        self.targetYaw = defaultYaw
        self.currentDistance = defaultDistance
        self.targetDistance = defaultDistance
        self.currentScoutOffset = .zero
        self.targetScoutOffset = .zero
        self.currentFocus = playerStart
        applyRigTransforms()
        reportOffsetFlagIfNeeded(force: true)
    }

    // MARK: - Public Actions

    func recenter(resetOrbitAndZoom: Bool = true) {
        targetScoutOffset = .zero
        if resetOrbitAndZoom {
            // Normalize targetYaw to nearest equivalent angle to avoid long spins
            let normalized = atan2(sin(currentYaw), cos(currentYaw))
            currentYaw = normalized
            targetYaw = defaultYaw
            targetDistance = defaultDistance
        }
        SoundEngine.shared.hapticLight()
        reportOffsetFlagIfNeeded(force: true)
    }

    func triggerImpactShake(intensity: Float = 0.28) {
        shakeIntensity = max(shakeIntensity, intensity)
    }

    // MARK: - Camera-Relative Movement Basis

    /// Maps joystick vector (dx = screen right, dy = screen up) onto the XZ floor plane
    /// relative to the current 3D camera yaw so "up" always moves away from the viewer.
    func worldMovementDirection(fromJoystick input: CGVector) -> SIMD3<Float> {
        let forward = SIMD3<Float>(-sin(currentYaw), 0, -cos(currentYaw))
        let right = SIMD3<Float>(cos(currentYaw), 0, -sin(currentYaw))
        let combined = forward * Float(input.dy) + right * Float(input.dx)
        let len = simd_length(combined)
        guard len > 0.0001 else { return .zero }
        return combined / max(1.0, len)
    }

    var cameraForwardXZ: SIMD3<Float> {
        SIMD3<Float>(-sin(currentYaw), 0, -cos(currentYaw))
    }

    // MARK: - Per-Frame Update

    func update(dt: Float, playerPosition: SIMD3<Float>, isPlayerMoving: Bool) {
        let clampedDT = min(0.05, max(0.001, dt))

        // Gentle spring-back of scout pan offset whenever player resumes moving
        if isPlayerMoving && !isUserActivelyPanning {
            let springRate: Float = 3.2
            let factor = min(1.0, springRate * clampedDT)
            targetScoutOffset = simd_mix(targetScoutOffset, .zero, SIMD3<Float>(repeating: factor))
            if simd_length(targetScoutOffset) < 0.04 {
                targetScoutOffset = .zero
            }
        }

        // Smooth exponential damping
        let smoothFast = 1.0 - exp(-12.0 * clampedDT)
        let smoothFocus = 1.0 - exp(-9.5 * clampedDT)

        currentYaw += (targetYaw - currentYaw) * smoothFast
        currentDistance += (targetDistance - currentDistance) * smoothFast
        currentScoutOffset = simd_mix(currentScoutOffset, targetScoutOffset, SIMD3<Float>(repeating: smoothFast))

        var desiredFocus = playerPosition + currentScoutOffset
        desiredFocus.x = min(max(desiredFocus.x, floorBoundsX.lowerBound), floorBoundsX.upperBound)
        desiredFocus.z = min(max(desiredFocus.z, floorBoundsZ.lowerBound), floorBoundsZ.upperBound)
        desiredFocus.y = 0.0

        currentFocus = simd_mix(currentFocus, desiredFocus, SIMD3<Float>(repeating: smoothFocus))

        if shakeIntensity > 0.001 {
            shakeIntensity *= exp(-14.0 * clampedDT)
            if shakeIntensity < 0.005 { shakeIntensity = 0.0 }
        }

        applyRigTransforms()
        reportOffsetFlagIfNeeded(force: false)
    }

    private func applyRigTransforms() {
        var shake = SIMD3<Float>.zero
        if shakeIntensity > 0.001 {
            shake = SIMD3<Float>(
                Float.random(in: -shakeIntensity...shakeIntensity),
                Float.random(in: -shakeIntensity * 0.5...shakeIntensity * 0.5),
                Float.random(in: -shakeIntensity...shakeIntensity)
            )
        }

        pivotNode.position = SCNVector3(
            currentFocus.x + shake.x,
            currentFocus.y + shake.y,
            currentFocus.z + shake.z
        )
        yawNode.eulerAngles = SCNVector3(0, currentYaw, 0)

        let zoomRatio = (currentDistance - minDistance) / max(0.01, maxDistance - minDistance)
        let pitch = minPitch + (maxPitch - minPitch) * zoomRatio
        pitchNode.eulerAngles = SCNVector3(-pitch, 0, 0)
        cameraNode.position = SCNVector3(0, 0, currentDistance)
    }

    private func reportOffsetFlagIfNeeded(force: Bool) {
        let scoutLen = simd_length(targetScoutOffset)
        let yawDelta = abs(atan2(sin(targetYaw - defaultYaw), cos(targetYaw - defaultYaw)))
        let zoomDelta = abs(targetDistance - defaultDistance)
        let isOffset = scoutLen > 1.0 || yawDelta > 0.22 || zoomDelta > 2.2
        if force || isOffset != lastReportedOffsetFlag {
            lastReportedOffsetFlag = isOffset
            let callback = onCameraOffsetChanged
            Task { @MainActor in
                callback?(isOffset)
            }
        }
    }

    // MARK: - Gesture Handlers

    @objc private func handleRotation(_ recognizer: UIRotationGestureRecognizer) {
        guard !(isJoystickDragging?() ?? false) else { return }
        switch recognizer.state {
        case .began:
            isUserPinchingOrRotating = true
        case .changed:
            // Two-finger twist orbits full 360° smoothly
            let delta = Float(recognizer.rotation)
            targetYaw += delta * 1.15
            recognizer.rotation = 0
        case .ended, .cancelled, .failed:
            isUserPinchingOrRotating = false
        default:
            break
        }
    }

    @objc private func handlePinch(_ recognizer: UIPinchGestureRecognizer) {
        guard !(isJoystickDragging?() ?? false) else { return }
        switch recognizer.state {
        case .began:
            isUserPinchingOrRotating = true
        case .changed:
            let scale = Float(recognizer.scale)
            if scale > 0.01 {
                let nextDist = targetDistance / scale
                targetDistance = min(max(nextDist, minDistance), maxDistance)
            }
            recognizer.scale = 1.0
        case .ended, .cancelled, .failed:
            isUserPinchingOrRotating = false
        default:
            break
        }
    }

    @objc private func handleScoutPan(_ recognizer: UIPanGestureRecognizer) {
        guard !(isJoystickDragging?() ?? false), !isUserPinchingOrRotating else {
            isUserActivelyPanning = false
            return
        }
        guard let view = recognizer.view else { return }

        switch recognizer.state {
        case .began:
            isUserActivelyPanning = true
        case .changed:
            let translation = recognizer.translation(in: view)
            // Dragging finger down pushes camera forward to scout ahead (natural map-pull feel),
            // dragging up pulls view back; also allow subtle horizontal nudge if desired,
            // primarily projecting vertically along current facing direction.
            let panScale: Float = 0.032 * (currentDistance / defaultDistance)
            let forwardStep = Float(translation.y) * panScale
            let forward = cameraForwardXZ

            var nextOffset = targetScoutOffset + forward * forwardStep
            let len = simd_length(nextOffset)
            if len > maxScoutDistance {
                nextOffset = (nextOffset / len) * maxScoutDistance
            }
            targetScoutOffset = nextOffset
            recognizer.setTranslation(.zero, in: view)
        case .ended, .cancelled, .failed:
            isUserActivelyPanning = false
        default:
            break
        }
    }

    // MARK: - UIGestureRecognizerDelegate (Strict Touch Isolation & Simultaneous Pinch+Rotate)

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool {
        // Allow simultaneous two-finger pinch and two-finger rotation
        let isPinchAndRotate =
            (gestureRecognizer === pinchGesture && otherGestureRecognizer === rotateGesture) ||
            (gestureRecognizer === rotateGesture && otherGestureRecognizer === pinchGesture)
        return isPinchAndRotate
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        // Never allow any camera gesture to start while the movement joystick is actively held
        if isJoystickDragging?() == true {
            return false
        }
        guard let view = attachedView else { return false }
        let point = touch.location(in: view)

        // One-finger vertical scout pan ONLY receives touches outside the bottom-half joystick zone
        if gestureRecognizer === panGesture {
            if isInJoystickZone?(point, view.bounds.size) == true {
                return false
            }
        }
        return true
    }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        if isJoystickDragging?() == true {
            return false
        }
        if gestureRecognizer === panGesture, let pan = gestureRecognizer as? UIPanGestureRecognizer, let view = attachedView {
            let loc = pan.location(in: view)
            if isInJoystickZone?(loc, view.bounds.size) == true {
                return false
            }
            // Prioritize vertical scout drags cleanly
            let vel = pan.velocity(in: view)
            return abs(vel.y) >= abs(vel.x) * 0.45
        }
        return true
    }
}
