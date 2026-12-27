import SwiftUI

struct MainMenuView: View {
    let progression: ProgressionStore
    let onStartContract: () -> Void
    let onOpenLoadout: () -> Void

    var body: some View {
        ZStack {
            // Nocturnal Modern Architectural Backdrop
            LinearGradient(
                colors: [
                    Color(red: 0.04, green: 0.05, blue: 0.09),
                    Color(red: 0.08, green: 0.10, blue: 0.16),
                    Color(red: 0.03, green: 0.04, blue: 0.07)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            // Subtle Ambient Glow Matching Equipped Element
            Circle()
                .fill(progression.equippedElement.accentColor.opacity(0.16))
                .frame(width: 320, height: 320)
                .blur(radius: 72)
                .offset(y: -40)

            VStack(spacing: 18) {
                // Top Profile Pill + Audio/Haptic Toggles
                HStack {
                    HStack(spacing: 8) {
                        Text("LV \(progression.level)")
                            .font(.system(size: 12, weight: .black, design: .rounded))
                            .foregroundStyle(.cyan)
                        Divider().frame(height: 14).overlay(Color.white.opacity(0.2))
                        Image(systemName: "dollarsign.circle.fill")
                            .font(.system(size: 13))
                            .foregroundStyle(Color(red: 1.0, green: 0.84, blue: 0.28))
                        Text("\(progression.cash)")
                            .font(.system(size: 13, weight: .black, design: .rounded))
                            .foregroundStyle(.white)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(
                        Capsule()
                            .fill(Color.white.opacity(0.09))
                            .overlay(Capsule().strokeBorder(Color.white.opacity(0.14), lineWidth: 1))
                    )

                    Spacer()

                    HStack(spacing: 8) {
                        Button {
                            progression.soundEnabled.toggle()
                            SoundEngine.shared.play(.uiTap)
                        } label: {
                            Image(systemName: progression.soundEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(.white.opacity(0.85))
                                .frame(width: 36, height: 36)
                                .background(Circle().fill(Color.white.opacity(0.09)))
                        }
                        .buttonStyle(.plain)

                        Button {
                            progression.hapticsEnabled.toggle()
                            SoundEngine.shared.hapticLight()
                        } label: {
                            Image(systemName: progression.hapticsEnabled ? "iphone.radiowaves.left.and.right" : "iphone.slash")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(.white.opacity(0.85))
                                .frame(width: 36, height: 36)
                                .background(Circle().fill(Color.white.opacity(0.09)))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 10)

                // Title Wordmark
                VStack(spacing: 4) {
                    Text("SHADOW STEP")
                        .font(.system(size: 38, weight: .black, design: .rounded))
                        .tracking(3.0)
                        .foregroundStyle(
                            LinearGradient(
                                colors: [.white, Color.white.opacity(0.75)],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                    Text("5-FLOOR STEALTH CONTRACT · TRUE 3D")
                        .font(.system(size: 11, weight: .heavy, design: .rounded))
                        .tracking(2.0)
                        .foregroundStyle(progression.equippedElement.accentColor)
                }

                // Live 3D Claymation Ninja Showcase
                NinjaPreview3DView(loadout: progression.currentLoadout)
                    .frame(height: 270)
                    .padding(.horizontal, 24)

                // Equipped 1-1-1 Loadout Strip
                HStack(spacing: 10) {
                    equippedTag(icon: "tshirt.fill", title: progression.equippedSkin.displayName, color: progression.equippedSkin.secondaryColor)
                    equippedTag(icon: progression.equippedWeapon.systemIcon, title: progression.equippedWeapon.displayName, color: .white)
                    equippedTag(icon: progression.equippedElement.systemIcon, title: progression.equippedElement.skillName, color: progression.equippedElement.accentColor)
                }
                .padding(.horizontal, 20)

                Spacer()

                // Action Buttons
                VStack(spacing: 12) {
                    Button {
                        SoundEngine.shared.play(.uiTap)
                        SoundEngine.shared.hapticMedium()
                        onStartContract()
                    } label: {
                        HStack(spacing: 10) {
                            Image(systemName: "play.fill")
                                .font(.system(size: 16, weight: .bold))
                            Text("START CONTRACT")
                                .font(.system(size: 17, weight: .black, design: .rounded))
                                .tracking(1.2)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 17)
                        .background(
                            LinearGradient(
                                colors: [
                                    progression.equippedElement.accentColor,
                                    progression.equippedElement.accentColor.opacity(0.78)
                                ],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .foregroundStyle(.black)
                        .clipShape(RoundedRectangle(cornerRadius: 18))
                        .shadow(color: progression.equippedElement.accentColor.opacity(0.42), radius: 14, y: 5)
                    }
                    .buttonStyle(.plain)

                    Button {
                        SoundEngine.shared.play(.uiTap)
                        onOpenLoadout()
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "slider.horizontal.3")
                                .font(.system(size: 15, weight: .bold))
                            Text("LOADOUT & UNLOCKS")
                                .font(.system(size: 14, weight: .black, design: .rounded))
                                .tracking(0.9)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(
                            RoundedRectangle(cornerRadius: 16)
                                .fill(Color.white.opacity(0.10))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 16)
                                        .strokeBorder(Color.white.opacity(0.16), lineWidth: 1.2)
                                )
                        )
                        .foregroundStyle(.white)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 22)

                // Career Stats Footer
                HStack(spacing: 18) {
                    statMini(label: "CONTRACTS", value: "\(progression.profile.totalContractsCleared)")
                    statMini(label: "TAKEDOWNS", value: "\(progression.profile.totalKOs)")
                    statMini(label: "GHOST FLOORS", value: "\(progression.profile.ghostFloorsCleared)")
                }
                .padding(.bottom, 16)
            }
        }
    }

    private func equippedTag(icon: String, title: String, color: Color) -> some View {
        HStack(spacing: 5) {
            Image(systemName: icon)
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(color)
            Text(title)
                .font(.system(size: 11, weight: .bold, design: .rounded))
                .foregroundStyle(.white.opacity(0.9))
                .lineLimit(1)
                .minimumScaleFactor(0.72)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .padding(.horizontal, 8)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Color.white.opacity(0.07))
                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.white.opacity(0.10), lineWidth: 1))
        )
    }

    private func statMini(label: String, value: String) -> some View {
        VStack(spacing: 2) {
            Text(value)
                .font(.system(size: 14, weight: .black, design: .rounded))
                .foregroundStyle(.white)
            Text(label)
                .font(.system(size: 9, weight: .bold, design: .rounded))
                .tracking(0.6)
                .foregroundStyle(.white.opacity(0.45))
        }
    }
}
