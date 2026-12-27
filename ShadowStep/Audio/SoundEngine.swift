import AVFoundation
import UIKit

/// Synthesizes procedural arcade stealth SFX at runtime using AVAudioEngine (zero bundled audio files needed).
final class SoundEngine {
    static let shared = SoundEngine()

    enum SFX: String, CaseIterable {
        case bladeSlash
        case takedownImpact
        case shieldBlock
        case footstepTile
        case footstepGrate
        case footstepCarpet
        case hideDuck
        case suspicionPing
        case alertAlarm
        case hackTick
        case hackComplete
        case fuseCut
        case ventWarp
        case coinPickup
        case fireDash
        case mistVeil
        case frostKunai
        case arcBlink
        case sonarPing
        case floorClear
        case levelUp
        case busted
        case uiTap
    }

    var soundEnabled: Bool = true
    var hapticsEnabled: Bool = true

    private let engine = AVAudioEngine()
    private var players: [AVAudioPlayerNode] = []
    private var nextPlayerIndex: Int = 0
    private var buffers: [SFX: AVAudioPCMBuffer] = [:]
    private let sampleRate: Double = 44_100
    private var isStarted: Bool = false
    private let audioQueue = DispatchQueue(label: "com.shadowstep.soundengine", qos: .userInteractive)

    private let haptics = HapticsController()

    private init() {
        audioQueue.async { [weak self] in
            self?.setupAudioGraph()
        }
    }

    private func setupAudioGraph() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            // Audio session may be unavailable in headless simulator; degrade gracefully.
        }

        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1) else {
            return
        }

        for _ in 0..<8 {
            let node = AVAudioPlayerNode()
            engine.attach(node)
            engine.connect(node, to: engine.mainMixerNode, format: format)
            players.append(node)
        }
        engine.mainMixerNode.outputVolume = 0.72

        pregenerateBuffers(format: format)

        do {
            try engine.start()
            isStarted = true
        } catch {
            isStarted = false
        }
    }

    func play(_ sfx: SFX, volume: Float = 1.0) {
        guard soundEnabled else { return }
        audioQueue.async { [weak self] in
            guard let self else { return }
            if !self.isStarted {
                try? self.engine.start()
                self.isStarted = self.engine.isRunning
            }
            guard self.isStarted, let buffer = self.buffers[sfx], !self.players.isEmpty else { return }
            let player = self.players[self.nextPlayerIndex]
            self.nextPlayerIndex = (self.nextPlayerIndex + 1) % self.players.count
            player.stop()
            player.volume = max(0.05, min(1.0, volume))
            player.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
            player.play()
        }
    }

    // MARK: - Haptics

    func hapticLight() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.light() }
    }

    func hapticMedium() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.medium() }
    }

    func hapticHeavy() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.heavy() }
    }

    func hapticRigid() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.rigid() }
    }

    func hapticSuccess() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.success() }
    }

    func hapticWarning() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.warning() }
    }

    func hapticError() {
        guard hapticsEnabled else { return }
        Task { @MainActor in haptics.error() }
    }

    // MARK: - Procedural Waveform Synthesis

    private func pregenerateBuffers(format: AVAudioFormat) {
        buffers[.bladeSlash] = synthesize(duration: 0.20, format: format) { t, progress in
            // Crisp metallic sweep + filtered air slice
            let env = sin(Double.pi * min(1.0, progress * 1.4)) * exp(-progress * 5.2)
            let sweepFreq = 1900.0 - 1350.0 * progress
            let metallic = sin(2.0 * .pi * sweepFreq * t) * 0.35 + sin(2.0 * .pi * (sweepFreq * 1.63) * t) * 0.2
            let noise = Double.random(in: -1.0...1.0) * 0.65 * (1.0 - progress * 0.5)
            return Float((metallic + noise) * env * 0.65)
        }

        buffers[.takedownImpact] = synthesize(duration: 0.22, format: format) { t, progress in
            let env = exp(-progress * 9.5)
            let pitch = 155.0 * exp(-progress * 5.5) + 42.0
            let punch = sin(2.0 * .pi * pitch * t)
            let claySnap = Double.random(in: -1.0...1.0) * exp(-progress * 26.0) * 0.55
            return Float((punch * 0.85 + claySnap) * env * 0.85)
        }

        buffers[.shieldBlock] = synthesize(duration: 0.26, format: format) { t, progress in
            let env = exp(-progress * 8.0)
            let clang = sin(2.0 * .pi * 640.0 * t) * 0.45
                + sin(2.0 * .pi * 1015.0 * t) * 0.35
                + sin(2.0 * .pi * 1580.0 * t) * 0.20
            return Float(clang * env * 0.72)
        }

        buffers[.footstepTile] = synthesize(duration: 0.055, format: format) { t, progress in
            let env = exp(-progress * 18.0)
            let click = sin(2.0 * .pi * 240.0 * t) * 0.5 + Double.random(in: -1.0...1.0) * 0.25
            return Float(click * env * 0.22)
        }

        buffers[.footstepGrate] = synthesize(duration: 0.11, format: format) { t, progress in
            let env = exp(-progress * 11.0)
            let metal = sin(2.0 * .pi * 890.0 * t) * 0.45
                + sin(2.0 * .pi * 1340.0 * t) * 0.35
                + Double.random(in: -1.0...1.0) * 0.25 * exp(-progress * 20.0)
            return Float(metal * env * 0.44)
        }

        buffers[.footstepCarpet] = synthesize(duration: 0.045, format: format) { t, progress in
            let env = exp(-progress * 20.0)
            let soft = sin(2.0 * .pi * 105.0 * t) * 0.4
            return Float(soft * env * 0.12)
        }

        buffers[.hideDuck] = synthesize(duration: 0.12, format: format) { t, progress in
            let env = sin(.pi * progress) * exp(-progress * 4.5)
            let freq = 320.0 - 170.0 * progress
            let cloth = sin(2.0 * .pi * freq * t) * 0.35 + Double.random(in: -1.0...1.0) * 0.3
            return Float(cloth * env * 0.28)
        }

        buffers[.suspicionPing] = synthesize(duration: 0.18, format: format) { t, progress in
            let env = exp(-progress * 7.0)
            let freq = 620.0 + 240.0 * progress
            return Float(sin(2.0 * .pi * freq * t) * env * 0.42)
        }

        buffers[.alertAlarm] = synthesize(duration: 0.48, format: format) { t, progress in
            let pulse = sin(2.0 * .pi * 9.0 * t) > 0 ? 1.0 : 0.35
            let env = (1.0 - progress * 0.6) * pulse
            let freq = progress < 0.5 ? 780.0 : 590.0
            let wave = sin(2.0 * .pi * freq * t) * 0.65 + sin(2.0 * .pi * (freq * 1.5) * t) * 0.25
            return Float(wave * env * 0.62)
        }

        buffers[.hackTick] = synthesize(duration: 0.06, format: format) { t, progress in
            let env = exp(-progress * 15.0)
            return Float(sin(2.0 * .pi * 1120.0 * t) * env * 0.26)
        }

        buffers[.hackComplete] = synthesize(duration: 0.38, format: format) { t, progress in
            let notes: [Double] = [523.25, 659.25, 783.99, 1046.50]
            let idx = min(notes.count - 1, Int(progress * Double(notes.count)))
            let localP = (progress * Double(notes.count)).truncatingRemainder(dividingBy: 1.0)
            let env = exp(-localP * 4.0) * (1.0 - progress * 0.25)
            let wave = sin(2.0 * .pi * notes[idx] * t) * 0.75 + sin(2.0 * .pi * notes[idx] * 2.0 * t) * 0.2
            return Float(wave * env * 0.50)
        }

        buffers[.fuseCut] = synthesize(duration: 0.42, format: format) { t, progress in
            let env = exp(-progress * 4.5)
            let dropFreq = 420.0 * pow(0.18, progress)
            let hum = sin(2.0 * .pi * dropFreq * t) * 0.6
            let spark = Double.random(in: -1.0...1.0) * exp(-progress * 14.0) * 0.65
            return Float((hum + spark) * env * 0.65)
        }

        buffers[.ventWarp] = synthesize(duration: 0.28, format: format) { t, progress in
            let env = sin(.pi * progress)
            let whooshFreq = 220.0 + 520.0 * sin(.pi * progress)
            let air = Double.random(in: -1.0...1.0) * 0.55 + sin(2.0 * .pi * whooshFreq * t) * 0.35
            return Float(air * env * 0.52)
        }

        buffers[.coinPickup] = synthesize(duration: 0.16, format: format) { t, progress in
            let env = exp(-progress * 9.0)
            let freq = progress < 0.35 ? 1174.66 : 1567.98
            let chime = sin(2.0 * .pi * freq * t) * 0.75 + sin(2.0 * .pi * freq * 2.0 * t) * 0.25
            return Float(chime * env * 0.42)
        }

        buffers[.fireDash] = synthesize(duration: 0.34, format: format) { t, progress in
            let env = exp(-progress * 5.0)
            let roar = Double.random(in: -1.0...1.0) * 0.65
            let sub = sin(2.0 * .pi * (190.0 - 110.0 * progress) * t) * 0.65
            return Float((roar + sub) * env * 0.68)
        }

        buffers[.mistVeil] = synthesize(duration: 0.40, format: format) { t, progress in
            let env = sin(.pi * progress) * exp(-progress * 1.8)
            let shimmer = sin(2.0 * .pi * (540.0 + 180.0 * sin(14.0 * t)) * t) * 0.45
            let mist = Double.random(in: -1.0...1.0) * 0.35
            return Float((shimmer + mist) * env * 0.50)
        }

        buffers[.frostKunai] = synthesize(duration: 0.28, format: format) { t, progress in
            let env = exp(-progress * 6.5)
            let crystal = sin(2.0 * .pi * 1760.0 * t) * 0.4
                + sin(2.0 * .pi * 2349.0 * t) * 0.35
                + sin(2.0 * .pi * (980.0 - 400.0 * progress) * t) * 0.25
            return Float(crystal * env * 0.55)
        }

        buffers[.arcBlink] = synthesize(duration: 0.24, format: format) { t, progress in
            let env = exp(-progress * 7.5)
            let zapFreq = 920.0 + 1400.0 * sin(progress * 28.0)
            let crackle = (sin(2.0 * .pi * zapFreq * t) > 0 ? 0.55 : -0.55)
                + Double.random(in: -1.0...1.0) * 0.45
            return Float(crackle * env * 0.58)
        }

        buffers[.sonarPing] = synthesize(duration: 0.45, format: format) { t, progress in
            let env = exp(-progress * 5.2)
            let ping = sin(2.0 * .pi * 920.0 * t) * 0.7 + sin(2.0 * .pi * 1840.0 * t) * 0.15
            return Float(ping * env * 0.32)
        }

        buffers[.floorClear] = synthesize(duration: 0.58, format: format) { t, progress in
            let notes: [Double] = [440.0, 554.37, 659.25, 880.0]
            let idx = min(notes.count - 1, Int(progress * Double(notes.count)))
            let localP = (progress * Double(notes.count)).truncatingRemainder(dividingBy: 1.0)
            let env = exp(-localP * 3.5) * (1.0 - progress * 0.2)
            let tone = sin(2.0 * .pi * notes[idx] * t) * 0.75 + sin(2.0 * .pi * notes[idx] * 1.5 * t) * 0.2
            return Float(tone * env * 0.55)
        }

        buffers[.levelUp] = synthesize(duration: 0.72, format: format) { t, progress in
            let notes: [Double] = [523.25, 659.25, 783.99, 1046.5, 1318.5]
            let idx = min(notes.count - 1, Int(progress * Double(notes.count)))
            let localP = (progress * Double(notes.count)).truncatingRemainder(dividingBy: 1.0)
            let env = exp(-localP * 3.2)
            return Float(sin(2.0 * .pi * notes[idx] * t) * env * 0.58)
        }

        buffers[.busted] = synthesize(duration: 0.55, format: format) { t, progress in
            let env = exp(-progress * 3.8)
            let freq = 260.0 * pow(0.32, progress)
            let bass = sin(2.0 * .pi * freq * t) * 0.7 + sin(2.0 * .pi * (freq * 0.5) * t) * 0.35
            return Float(bass * env * 0.70)
        }

        buffers[.uiTap] = synthesize(duration: 0.045, format: format) { t, progress in
            let env = exp(-progress * 22.0)
            return Float(sin(2.0 * .pi * 760.0 * t) * env * 0.25)
        }
    }

    private func synthesize(
        duration: Double,
        format: AVAudioFormat,
        sampleAt: (Double, Double) -> Float
    ) -> AVAudioPCMBuffer? {
        let frameCount = AVAudioFrameCount(max(1, Int(duration * sampleRate)))
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount) else {
            return nil
        }
        buffer.frameLength = frameCount
        guard let data = buffer.floatChannelData?[0] else { return nil }
        let total = Double(frameCount)
        for i in 0..<Int(frameCount) {
            let t = Double(i) / sampleRate
            let progress = Double(i) / total
            data[i] = max(-0.98, min(0.98, sampleAt(t, progress)))
        }
        return buffer
    }
}

@MainActor
private final class HapticsController {
    private lazy var lightImpact = UIImpactFeedbackGenerator(style: .light)
    private lazy var mediumImpact = UIImpactFeedbackGenerator(style: .medium)
    private lazy var heavyImpact = UIImpactFeedbackGenerator(style: .heavy)
    private lazy var rigidImpact = UIImpactFeedbackGenerator(style: .rigid)
    private lazy var notificationFeedback = UINotificationFeedbackGenerator()

    nonisolated init() {}

    func light() { lightImpact.impactOccurred() }
    func medium() { mediumImpact.impactOccurred() }
    func heavy() { heavyImpact.impactOccurred() }
    func rigid() { rigidImpact.impactOccurred() }
    func success() { notificationFeedback.notificationOccurred(.success) }
    func warning() { notificationFeedback.notificationOccurred(.warning) }
    func error() { notificationFeedback.notificationOccurred(.error) }
}

