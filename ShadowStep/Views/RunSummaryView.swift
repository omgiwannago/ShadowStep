import SwiftUI

struct RunSummaryView: View {
    let summary: RunSummary
    let progression: ProgressionStore
    let onPlayAgain: () -> Void
    let onLoadout: () -> Void
    let onMenu: () -> Void

    var body: some View {
        ZStack {
            Color.black.opacity(0.80)
                .ignoresSafeArea()

            VStack(spacing: 18) {
                // Header
                VStack(spacing: 6) {
                    Image(systemName: summary.victory ? "checkmark.seal.fill" : "exclamationmark.triangle.fill")
                        .font(.system(size: 40, weight: .bold))
                        .foregroundStyle(summary.victory ? Color(red: 0.30, green: 0.96, blue: 0.64) : Color(red: 1.0, green: 0.36, blue: 0.36))

                    Text(summary.victory ? "CONTRACT COMPLETE" : "COMPROMISED")
                        .font(.system(size: 26, weight: .black, design: .rounded))
                        .tracking(1.2)
                        .foregroundStyle(.white)

                    if let reason = summary.failureReason {
                        Text(reason)
                            .font(.system(size: 13, weight: .semibold, design: .rounded))
                            .foregroundStyle(.white.opacity(0.68))
                    } else {
                        Text("All 5 architectural floors infiltrated")
                            .font(.system(size: 13, weight: .semibold, design: .rounded))
                            .foregroundStyle(.white.opacity(0.68))
                    }
                }

                // Level Up Callout
                if summary.levelsGained > 0 {
                    HStack(spacing: 8) {
                        Image(systemName: "arrow.up.circle.fill")
                            .foregroundStyle(.cyan)
                        Text("LEVEL UP! NOW LV \(summary.newLevel) (+$\(summary.levelsGained * 100) BONUS)")
                            .font(.system(size: 12, weight: .black, design: .rounded))
                            .foregroundStyle(.cyan)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(
                        Capsule()
                            .fill(Color.cyan.opacity(0.16))
                            .overlay(Capsule().strokeBorder(Color.cyan.opacity(0.55), lineWidth: 1.2))
                    )
                }

                // Run Metrics Grid
                VStack(spacing: 10) {
                    HStack(spacing: 10) {
                        metricCard(label: "CASH EARNED", value: "+$\(summary.cashEarned)", tint: Color(red: 1.0, green: 0.84, blue: 0.28))
                        metricCard(label: "XP GAINED", value: "+\(summary.xpEarned) XP", tint: .cyan)
                    }
                    HStack(spacing: 10) {
                        metricCard(label: "FLOORS", value: "\(summary.floorsCleared)/\(summary.totalFloors)", tint: .white)
                        metricCard(label: "TAKEDOWNS", value: "\(summary.kos)", tint: .white)
                        metricCard(label: "HACKS", value: "\(summary.hacks)", tint: .white)
                    }
                    HStack(spacing: 10) {
                        metricCard(label: "GHOST FLOORS", value: "\(summary.ghostFloors)", tint: Color(red: 0.35, green: 0.96, blue: 0.68))
                        metricCard(label: "MAX COMBO", value: String(format: "x%.1f", summary.maxCombo), tint: Color(red: 1.0, green: 0.56, blue: 0.24))
                    }
                }

                // XP Progress Bar
                VStack(spacing: 5) {
                    HStack {
                        Text("AGENT LEVEL \(progression.level)")
                            .font(.system(size: 11, weight: .black, design: .rounded))
                            .foregroundStyle(.white.opacity(0.85))
                        Spacer()
                        Text("\(progression.xp) / \(progression.xpForNextLevel) XP")
                            .font(.system(size: 11, weight: .bold, design: .rounded))
                            .foregroundStyle(.cyan)
                    }
                    ProgressView(value: progression.levelProgress)
                        .tint(.cyan)
                }
                .padding(.horizontal, 4)

                // Actions
                VStack(spacing: 10) {
                    Button {
                        onPlayAgain()
                    } label: {
                        Text(summary.victory ? "NEXT CONTRACT" : "RETRY CONTRACT")
                            .font(.system(size: 15, weight: .black, design: .rounded))
                            .tracking(0.8)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 15)
                            .background(progression.equippedElement.accentColor)
                            .foregroundStyle(.black)
                            .clipShape(RoundedRectangle(cornerRadius: 15))
                    }
                    .buttonStyle(.plain)

                    HStack(spacing: 10) {
                        Button {
                            SoundEngine.shared.play(.uiTap)
                            onLoadout()
                        } label: {
                            Text("LOADOUT")
                                .font(.system(size: 13, weight: .black, design: .rounded))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 13)
                                .background(Color.white.opacity(0.14))
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 13))
                        }
                        .buttonStyle(.plain)

                        Button {
                            SoundEngine.shared.play(.uiTap)
                            onMenu()
                        } label: {
                            Text("MAIN MENU")
                                .font(.system(size: 13, weight: .bold, design: .rounded))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 13)
                                .background(Color.white.opacity(0.08))
                                .foregroundStyle(.white.opacity(0.85))
                                .clipShape(RoundedRectangle(cornerRadius: 13))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(24)
            .frame(maxWidth: 360)
            .background(
                RoundedRectangle(cornerRadius: 26)
                    .fill(Color(red: 0.08, green: 0.10, blue: 0.15))
                    .overlay(
                        RoundedRectangle(cornerRadius: 26)
                            .strokeBorder(Color.white.opacity(0.14), lineWidth: 1.2)
                    )
            )
            .padding(.horizontal, 20)
        }
    }

    private func metricCard(label: String, value: String, tint: Color) -> some View {
        VStack(spacing: 3) {
            Text(value)
                .font(.system(size: 16, weight: .black, design: .rounded))
                .foregroundStyle(tint)
            Text(label)
                .font(.system(size: 9, weight: .bold, design: .rounded))
                .tracking(0.5)
                .foregroundStyle(.white.opacity(0.55))
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Color.white.opacity(0.06))
        )
    }
}
