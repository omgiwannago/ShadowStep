import SwiftUI

struct GamePlayView: View {
    let controller: GameSceneController
    let progression: ProgressionStore
    let onExitToMenu: () -> Void
    let onOpenLoadout: () -> Void

    private var state: GameState { controller.state }

    var body: some View {
        ZStack {
            // True 3D SceneKit World + Isolated Joystick & Camera Gesture Layer
            SceneKitGameView(controller: controller)
                .ignoresSafeArea()

            // Minimalist Glossy Mobile HUD Overlay
            VStack(spacing: 0) {
                topHUDBar
                    .padding(.horizontal, 12)
                    .padding(.top, 8)

                // Optional slim Boss Health Bar (Floor 5 only)
                if state.bossMaxHealth > 0 && state.bossHealth > 0 {
                    bossHealthBar
                        .padding(.top, 8)
                }

                // Optional compact status toast / hack progress
                if state.isHacking {
                    hackProgressPill
                        .padding(.top, 8)
                } else if let banner = state.statusBannerText {
                    statusBannerPill(banner)
                        .padding(.top, 8)
                        .transition(.opacity.combined(with: .scale(scale: 0.94)))
                }

                Spacer()

                // Bottom Controls Overlay
                bottomHUDControls
                    .padding(.horizontal, 16)
                    .padding(.bottom, 16)
            }
            .animation(.easeOut(duration: 0.2), value: state.statusBannerText)
            .animation(.easeOut(duration: 0.2), value: state.showRecenterButton)

            // Floating Translucent Joystick Visual (Non-interactive overlay driven by GameHostUIView)
            floatingJoystickVisual
                .allowsHitTesting(false)

            // Suspicion Vignette Pulse when a guard is spotting you
            if state.suspicionLevel > 0.15 && state.phase == .playing {
                RoundedRectangle(cornerRadius: 0)
                    .strokeBorder(
                        Color.red.opacity(Double(state.suspicionLevel) * 0.65),
                        lineWidth: 10
                    )
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
            }

            // Pause Overlay
            if state.phase == .paused {
                pauseOverlay
            }

            // Between-Floor Roguelike Perk Selection
            if state.phase == .selectingPerk {
                PerkSelectionView(
                    floorCleared: state.floorIndex,
                    perks: state.offeredPerks,
                    onSelect: { perk in
                        SoundEngine.shared.play(.uiTap)
                        controller.advanceToNextFloor(selectedPerk: perk)
                    }
                )
                .transition(.opacity)
            }

            // Run Summary Overlay (Contract Cleared or Busted)
            if state.phase == .finished, let summary = state.runSummary {
                RunSummaryView(
                    summary: summary,
                    progression: progression,
                    onPlayAgain: {
                        SoundEngine.shared.play(.uiTap)
                        controller.startNewContract(loadout: progression.currentLoadout)
                    },
                    onLoadout: onOpenLoadout,
                    onMenu: onExitToMenu
                )
                .transition(.opacity)
            }
        }
        .statusBarHidden(true)
    }

    // MARK: - Top Minimal HUD (Left: Floor/Zone | Center: Cash + Combo | Right: Objective)

    private var topHUDBar: some View {
        HStack(alignment: .top, spacing: 8) {
            // Top-Left: FLOOR X/5 - [ZONE] + subtle pause trigger
            Button {
                SoundEngine.shared.play(.uiTap)
                state.phase = .paused
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "pause.fill")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.75))
                    Text(state.floorHeaderText)
                        .font(.system(size: 11, weight: .heavy, design: .rounded))
                        .tracking(0.5)
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(hudPillBackground(tint: Color.white.opacity(0.14)))
            }
            .buttonStyle(.plain)

            Spacer(minLength: 4)

            // Top-Center: Cash Counter + Combo Multiplier ($1,450 x2.5)
            VStack(spacing: 3) {
                HStack(spacing: 5) {
                    Text(state.formattedCash)
                        .font(.system(size: 13, weight: .black, design: .rounded))
                        .foregroundStyle(Color(red: 1.0, green: 0.86, blue: 0.34))
                    if state.comboMultiplier > 1.05 {
                        Text(state.comboText)
                            .font(.system(size: 11, weight: .black, design: .rounded))
                            .foregroundStyle(Color(red: 1.0, green: 0.56, blue: 0.24))
                    }
                }
                if state.comboTimeRemaining > 0.05 {
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.white.opacity(0.15))
                            Capsule()
                                .fill(Color(red: 1.0, green: 0.72, blue: 0.24))
                                .frame(width: geo.size.width * max(0, min(1, state.comboTimeRemaining / max(0.1, state.comboMaxDuration))))
                        }
                    }
                    .frame(width: 68, height: 3)
                }
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 6)
            .background(hudPillBackground(tint: Color(red: 1.0, green: 0.82, blue: 0.28).opacity(0.24)))

            Spacer(minLength: 4)

            // Top-Right: Floor Objective (GOAL: KO X/Y - HACK A/B)
            Text(state.objective.hudLabel)
                .font(.system(size: 11, weight: .heavy, design: .rounded))
                .tracking(0.4)
                .foregroundStyle(state.objective.isComplete ? Color(red: 0.35, green: 0.98, blue: 0.68) : .white)
                .lineLimit(1)
                .minimumScaleFactor(0.72)
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(
                    hudPillBackground(
                        tint: state.objective.isComplete
                            ? Color(red: 0.22, green: 0.96, blue: 0.62).opacity(0.38)
                            : Color.white.opacity(0.14)
                    )
                )
        }
    }

    // MARK: - Bottom Controls (Left: 1 Equipped Active Skill | Center: Hint | Right: Recenter)

    private var bottomHUDControls: some View {
        ZStack(alignment: .bottom) {
            // Subtle bottom-center control hint
            VStack(spacing: 4) {
                if state.isBlackoutActive {
                    Text("BLACKOUT \(String(format: "%.1fs", state.blackoutRemaining))")
                        .font(.system(size: 10, weight: .black, design: .rounded))
                        .foregroundStyle(Color(red: 1.0, green: 0.84, blue: 0.30))
                } else if state.isInvisible {
                    Text("MIST VEIL \(String(format: "%.1fs", state.skillActiveTimeRemaining))")
                        .font(.system(size: 10, weight: .black, design: .rounded))
                        .foregroundStyle(ElementType.water.accentColor)
                }
                Text("DRAG TO MOVE · RELEASE TO HIDE")
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .tracking(1.1)
                    .foregroundStyle(.white.opacity(state.joystickActive ? 0.25 : 0.62))
            }
            .padding(.bottom, 6)
            .allowsHitTesting(false)

            HStack(alignment: .bottom) {
                // Bottom-Left: Strictly 1 Active Elemental Ability Button
                activeAbilityButton

                Spacer()

                // Bottom-Right: Quick Camera Recenter Button (when panned/orbited/zoomed)
                if state.showRecenterButton {
                    Button {
                        controller.cameraController.recenter(resetOrbitAndZoom: true)
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "scope")
                                .font(.system(size: 13, weight: .bold))
                            Text("RECENTER")
                                .font(.system(size: 10, weight: .heavy, design: .rounded))
                                .tracking(0.5)
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                        .background(hudPillBackground(tint: Color.cyan.opacity(0.32)))
                    }
                    .buttonStyle(.plain)
                    .transition(.scale.combined(with: .opacity))
                }
            }
        }
    }

    private var activeAbilityButton: some View {
        let element = state.loadout.element
        let ready = state.isSkillReady

        return Button {
            controller.triggerActiveSkill()
        } label: {
            ZStack {
                Circle()
                    .fill(
                        RadialGradient(
                            colors: [
                                element.accentColor.opacity(ready ? 0.42 : 0.14),
                                Color(red: 0.08, green: 0.10, blue: 0.15).opacity(0.88)
                            ],
                            center: .center,
                            startRadius: 4,
                            endRadius: 36
                        )
                    )
                    .frame(width: 72, height: 72)

                Circle()
                    .strokeBorder(
                        ready ? element.accentColor : Color.white.opacity(0.22),
                        lineWidth: ready ? 2.5 : 1.5
                    )
                    .frame(width: 72, height: 72)

                // Cooldown Sweep Ring
                if !ready {
                    Circle()
                        .trim(from: 0, to: 1.0 - state.skillCooldownProgress)
                        .stroke(element.accentColor.opacity(0.75), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .frame(width: 66, height: 66)
                }

                VStack(spacing: 2) {
                    if ready {
                        Image(systemName: element.systemIcon)
                            .font(.system(size: 22, weight: .bold))
                            .foregroundStyle(element.accentColor)
                        Text(element.shortSkillLabel)
                            .font(.system(size: 9, weight: .black, design: .rounded))
                            .tracking(0.6)
                            .foregroundStyle(.white)
                    } else {
                        Text(String(format: "%.1f", state.skillCooldownRemaining))
                            .font(.system(size: 16, weight: .black, design: .rounded))
                            .foregroundStyle(.white.opacity(0.85))
                        Text(element.shortSkillLabel)
                            .font(.system(size: 8, weight: .bold, design: .rounded))
                            .foregroundStyle(.white.opacity(0.5))
                    }
                }
            }
            .shadow(color: ready ? element.accentColor.opacity(0.45) : .clear, radius: 10, y: 2)
        }
        .buttonStyle(.plain)
        .disabled(!ready)
    }

    // MARK: - Floating Translucent Joystick Graphic

    private var floatingJoystickVisual: some View {
        GeometryReader { geo in
            let idleCenter = CGPoint(x: geo.size.width * 0.5, y: geo.size.height - 96)
            let baseCenter = state.joystickActive ? state.joystickOrigin : idleCenter
            let knobCenter = state.joystickActive ? state.joystickThumb : idleCenter

            ZStack {
                // Outer translucent pad ring
                Circle()
                    .fill(Color.white.opacity(state.joystickActive ? 0.09 : 0.05))
                    .overlay(
                        Circle()
                            .strokeBorder(
                                Color.white.opacity(state.joystickActive ? 0.36 : 0.18),
                                lineWidth: 1.8
                            )
                    )
                    .frame(width: 112, height: 112)
                    .position(baseCenter)

                // Inner glossy thumb nub
                Circle()
                    .fill(
                        RadialGradient(
                            colors: [
                                Color.white.opacity(state.joystickActive ? 0.78 : 0.36),
                                state.loadout.element.accentColor.opacity(state.joystickActive ? 0.45 : 0.16)
                            ],
                            center: .topLeading,
                            startRadius: 2,
                            endRadius: 26
                        )
                    )
                    .overlay(
                        Circle()
                            .strokeBorder(Color.white.opacity(0.45), lineWidth: 1.2)
                    )
                    .frame(width: 46, height: 46)
                    .position(knobCenter)
            }
        }
    }

    // MARK: - Auxiliary Contextual Pills

    private var bossHealthBar: some View {
        HStack(spacing: 8) {
            Text("OBSIDIAN WARDEN")
                .font(.system(size: 10, weight: .black, design: .rounded))
                .tracking(0.8)
                .foregroundStyle(Color(red: 1.0, green: 0.42, blue: 0.46))

            HStack(spacing: 4) {
                ForEach(0..<state.bossMaxHealth, id: \.self) { idx in
                    Capsule()
                        .fill(idx < state.bossHealth ? Color(red: 1.0, green: 0.28, blue: 0.36) : Color.white.opacity(0.18))
                        .frame(width: 24, height: 7)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(hudPillBackground(tint: Color.red.opacity(0.30)))
    }

    private var hackProgressPill: some View {
        HStack(spacing: 8) {
            Image(systemName: "terminal.fill")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(.cyan)
            Text("HACKING \(Int(state.hackProgress * 100))%")
                .font(.system(size: 11, weight: .black, design: .rounded))
                .foregroundStyle(.white)
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.18))
                Capsule()
                    .fill(Color.cyan)
                    .frame(width: 72 * CGFloat(state.hackProgress))
            }
            .frame(width: 72, height: 6)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 7)
        .background(hudPillBackground(tint: Color.cyan.opacity(0.32)))
    }

    private func statusBannerPill(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 11, weight: .black, design: .rounded))
            .tracking(0.8)
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(hudPillBackground(tint: state.loadout.element.accentColor.opacity(0.35)))
    }

    private func hudPillBackground(tint: Color) -> some View {
        Capsule()
            .fill(Color(red: 0.07, green: 0.09, blue: 0.14).opacity(0.82))
            .overlay(
                Capsule()
                    .strokeBorder(
                        LinearGradient(
                            colors: [tint.opacity(0.85), Color.white.opacity(0.10)],
                            startPoint: .top,
                            endPoint: .bottom
                        ),
                        lineWidth: 1.2
                    )
            )
            .shadow(color: .black.opacity(0.4), radius: 6, y: 3)
    }

    // MARK: - Pause Overlay

    private var pauseOverlay: some View {
        ZStack {
            Color.black.opacity(0.68).ignoresSafeArea()

            VStack(spacing: 16) {
                Text("CONTRACT PAUSED")
                    .font(.system(size: 22, weight: .black, design: .rounded))
                    .tracking(1.2)
                    .foregroundStyle(.white)

                VStack(alignment: .leading, spacing: 6) {
                    controlRow(icon: "hand.draw.fill", text: "Bottom Half Drag: Move (Lift to Hide)")
                    controlRow(icon: "arrow.triangle.2.circlepath", text: "Two-Finger Twist: 360° Camera Orbit")
                    controlRow(icon: "arrow.up.left.and.arrow.down.right", text: "Two-Finger Pinch: Tactical Zoom")
                    controlRow(icon: "arrow.up.and.down", text: "Top Half Vertical Drag: Scout Ahead")
                }
                .padding(14)
                .background(
                    RoundedRectangle(cornerRadius: 16)
                        .fill(Color.white.opacity(0.07))
                )

                Button {
                    SoundEngine.shared.play(.uiTap)
                    state.phase = .playing
                } label: {
                    Text("RESUME")
                        .font(.system(size: 15, weight: .black, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(state.loadout.element.accentColor)
                        .foregroundStyle(.black)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                }

                HStack(spacing: 12) {
                    Button {
                        SoundEngine.shared.play(.uiTap)
                        controller.startNewContract(loadout: progression.currentLoadout)
                    } label: {
                        Text("RESTART")
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(Color.white.opacity(0.14))
                            .foregroundStyle(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }

                    Button {
                        SoundEngine.shared.play(.uiTap)
                        onExitToMenu()
                    } label: {
                        Text("ABORT")
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(Color.red.opacity(0.26))
                            .foregroundStyle(Color(red: 1.0, green: 0.48, blue: 0.48))
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }
                }
            }
            .padding(24)
            .frame(maxWidth: 340)
            .background(
                RoundedRectangle(cornerRadius: 24)
                    .fill(Color(red: 0.09, green: 0.11, blue: 0.16))
                    .overlay(
                        RoundedRectangle(cornerRadius: 24)
                            .strokeBorder(Color.white.opacity(0.14), lineWidth: 1.2)
                    )
            )
            .padding(.horizontal, 24)
        }
    }

    private func controlRow(icon: String, text: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(state.loadout.element.accentColor)
                .frame(width: 18)
            Text(text)
                .font(.system(size: 12, weight: .medium, design: .rounded))
                .foregroundStyle(.white.opacity(0.86))
        }
    }
}
