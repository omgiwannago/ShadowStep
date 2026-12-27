import SwiftUI

struct LoadoutView: View {
    let progression: ProgressionStore
    let onBack: () -> Void
    let onDeploy: () -> Void

    enum LoadoutTab: String, CaseIterable, Identifiable {
        case elements = "ELEMENTS"
        case weapons = "WEAPONS"
        case skins = "SKINS"
        var id: String { rawValue }
    }

    @State private var selectedTab: LoadoutTab = .elements

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 0.05, green: 0.06, blue: 0.10),
                    Color(red: 0.08, green: 0.10, blue: 0.16),
                    Color(red: 0.04, green: 0.05, blue: 0.08)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()

            VStack(spacing: 12) {
                // Header: Back + Level/XP + Cash
                topBar
                    .padding(.horizontal, 16)
                    .padding(.top, 8)

                // Live 3D Claymation Ninja Preview Turntable
                ZStack(alignment: .bottom) {
                    RoundedRectangle(cornerRadius: 24)
                        .fill(
                            RadialGradient(
                                colors: [
                                    progression.equippedElement.accentColor.opacity(0.20),
                                    Color(red: 0.08, green: 0.10, blue: 0.15).opacity(0.90)
                                ],
                                center: .center,
                                startRadius: 12,
                                endRadius: 170
                            )
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 24)
                                .strokeBorder(Color.white.opacity(0.12), lineWidth: 1)
                        )

                    NinjaPreview3DView(loadout: progression.currentLoadout)
                        .frame(height: 210)
                        .clipShape(RoundedRectangle(cornerRadius: 24))

                    // Strict 1-1-1 Active Loadout Summary Bar
                    HStack(spacing: 8) {
                        slotChip(label: "SKIN", value: progression.equippedSkin.displayName, color: progression.equippedSkin.secondaryColor)
                        slotChip(label: "WEAPON", value: progression.equippedWeapon.displayName, color: .white)
                        slotChip(label: "SKILL", value: progression.equippedElement.skillName, color: progression.equippedElement.accentColor)
                    }
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
                }
                .frame(height: 220)
                .padding(.horizontal, 16)

                // Category Segmented Picker
                HStack(spacing: 6) {
                    ForEach(LoadoutTab.allCases) { tab in
                        Button {
                            SoundEngine.shared.play(.uiTap)
                            withAnimation(.easeInOut(duration: 0.18)) {
                                selectedTab = tab
                            }
                        } label: {
                            Text(tab.rawValue)
                                .font(.system(size: 12, weight: .black, design: .rounded))
                                .tracking(0.8)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(
                                    RoundedRectangle(cornerRadius: 12)
                                        .fill(selectedTab == tab ? progression.equippedElement.accentColor : Color.white.opacity(0.08))
                                )
                                .foregroundStyle(selectedTab == tab ? .black : .white.opacity(0.75))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 16)

                // Unlock / Equip List (Strict 1-per-slot)
                ScrollView(showsIndicators: false) {
                    VStack(spacing: 10) {
                        switch selectedTab {
                        case .elements:
                            ForEach(ElementType.allCases) { element in
                                elementCard(element)
                            }
                        case .weapons:
                            ForEach(WeaponType.allCases) { weapon in
                                weaponCard(weapon)
                            }
                        case .skins:
                            ForEach(SkinType.allCases) { skin in
                                skinCard(skin)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
                }

                // Bottom Deploy Button
                Button {
                    SoundEngine.shared.play(.uiTap)
                    SoundEngine.shared.hapticMedium()
                    onDeploy()
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill")
                            .font(.system(size: 15, weight: .bold))
                        Text("DEPLOY CONTRACT")
                            .font(.system(size: 16, weight: .black, design: .rounded))
                            .tracking(1.0)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 16)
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
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .shadow(color: progression.equippedElement.accentColor.opacity(0.40), radius: 12, y: 4)
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 16)
                .padding(.bottom, 14)
            }
        }
    }

    // MARK: - Top Bar

    private var topBar: some View {
        HStack(spacing: 10) {
            Button {
                SoundEngine.shared.play(.uiTap)
                onBack()
            } label: {
                Image(systemName: "chevron.left")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 38, height: 38)
                    .background(Circle().fill(Color.white.opacity(0.10)))
            }
            .buttonStyle(.plain)

            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text("LOADOUT")
                        .font(.system(size: 16, weight: .black, design: .rounded))
                        .tracking(1.0)
                        .foregroundStyle(.white)
                    Text("LV \(progression.level)")
                        .font(.system(size: 11, weight: .black, design: .rounded))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(Capsule().fill(Color.white.opacity(0.14)))
                        .foregroundStyle(.cyan)
                }
                ProgressView(value: progression.levelProgress)
                    .tint(.cyan)
                    .frame(width: 110)
            }

            Spacer()

            HStack(spacing: 5) {
                Image(systemName: "dollarsign.circle.fill")
                    .foregroundStyle(Color(red: 1.0, green: 0.84, blue: 0.28))
                Text("\(progression.cash)")
                    .font(.system(size: 15, weight: .black, design: .rounded))
                    .foregroundStyle(.white)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(
                Capsule()
                    .fill(Color.white.opacity(0.09))
                    .overlay(Capsule().strokeBorder(Color(red: 1.0, green: 0.84, blue: 0.28).opacity(0.35), lineWidth: 1))
            )
        }
    }

    private func slotChip(label: String, value: String, color: Color) -> some View {
        VStack(spacing: 1) {
            Text(label)
                .font(.system(size: 8, weight: .bold, design: .rounded))
                .foregroundStyle(.white.opacity(0.55))
            Text(value)
                .font(.system(size: 10, weight: .black, design: .rounded))
                .foregroundStyle(color)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 5)
        .padding(.horizontal, 6)
        .background(
            RoundedRectangle(cornerRadius: 10)
                .fill(Color.black.opacity(0.45))
        )
    }

    // MARK: - Element Card

    private func elementCard(_ element: ElementType) -> some View {
        let unlocked = progression.isUnlocked(element)
        let equipped = progression.equippedElement == element
        let canBuy = progression.canUnlock(element)

        return loadoutRow(
            icon: element.systemIcon,
            iconTint: element.accentColor,
            title: "\(element.displayName) · \(element.skillName)",
            subtitle: element.activeDescription,
            detail: "Passive: \(element.passiveDescription)",
            unlocked: unlocked,
            equipped: equipped,
            canBuy: canBuy,
            reqLevel: element.requiredLevel,
            cost: element.unlockCost,
            accent: element.accentColor
        ) {
            if progression.unlockAndEquip(element) {
                SoundEngine.shared.play(unlocked ? .uiTap : .levelUp)
                SoundEngine.shared.hapticMedium()
            } else {
                SoundEngine.shared.hapticWarning()
            }
        }
    }

    // MARK: - Weapon Card

    private func weaponCard(_ weapon: WeaponType) -> some View {
        let unlocked = progression.isUnlocked(weapon)
        let equipped = progression.equippedWeapon == weapon
        let canBuy = progression.canUnlock(weapon)

        return loadoutRow(
            icon: weapon.systemIcon,
            iconTint: .white,
            title: "\(weapon.displayName)",
            subtitle: weapon.statSummary,
            detail: weapon.badgeText,
            unlocked: unlocked,
            equipped: equipped,
            canBuy: canBuy,
            reqLevel: weapon.requiredLevel,
            cost: weapon.unlockCost,
            accent: progression.equippedElement.accentColor
        ) {
            if progression.unlockAndEquip(weapon) {
                SoundEngine.shared.play(unlocked ? .uiTap : .levelUp)
                SoundEngine.shared.hapticMedium()
            } else {
                SoundEngine.shared.hapticWarning()
            }
        }
    }

    // MARK: - Skin Card

    private func skinCard(_ skin: SkinType) -> some View {
        let unlocked = progression.isUnlocked(skin)
        let equipped = progression.equippedSkin == skin
        let canBuy = progression.canUnlock(skin)

        return Button {
            if progression.unlockAndEquip(skin) {
                SoundEngine.shared.play(unlocked ? .uiTap : .levelUp)
                SoundEngine.shared.hapticMedium()
            } else {
                SoundEngine.shared.hapticWarning()
            }
        } label: {
            HStack(spacing: 12) {
                // Clay swatch preview
                ZStack {
                    Circle()
                        .fill(skin.primaryColor)
                        .frame(width: 44, height: 44)
                    Circle()
                        .trim(from: 0.55, to: 1.0)
                        .fill(skin.secondaryColor)
                        .frame(width: 44, height: 44)
                    Circle()
                        .strokeBorder(Color.white.opacity(0.28), lineWidth: 1.5)
                        .frame(width: 44, height: 44)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text(skin.displayName)
                        .font(.system(size: 14, weight: .black, design: .rounded))
                        .foregroundStyle(.white)
                    Text(skin.subtitle)
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.68))
                        .lineLimit(2)
                }

                Spacer()

                statusActionPill(
                    unlocked: unlocked,
                    equipped: equipped,
                    canBuy: canBuy,
                    reqLevel: skin.requiredLevel,
                    cost: skin.unlockCost,
                    accent: skin.secondaryColor
                )
            }
            .padding(12)
            .background(cardBackground(equipped: equipped, accent: skin.secondaryColor))
        }
        .buttonStyle(.plain)
    }

    // MARK: - Shared Card Components

    private func loadoutRow(
        icon: String,
        iconTint: Color,
        title: String,
        subtitle: String,
        detail: String,
        unlocked: Bool,
        equipped: Bool,
        canBuy: Bool,
        reqLevel: Int,
        cost: Int,
        accent: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(iconTint.opacity(0.16))
                        .frame(width: 44, height: 44)
                    Image(systemName: icon)
                        .font(.system(size: 20, weight: .bold))
                        .foregroundStyle(iconTint)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text(title)
                        .font(.system(size: 14, weight: .black, design: .rounded))
                        .foregroundStyle(.white)
                    Text(subtitle)
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.75))
                        .lineLimit(2)
                    Text(detail)
                        .font(.system(size: 10, weight: .bold, design: .rounded))
                        .foregroundStyle(accent.opacity(0.9))
                        .lineLimit(2)
                }

                Spacer(minLength: 6)

                statusActionPill(
                    unlocked: unlocked,
                    equipped: equipped,
                    canBuy: canBuy,
                    reqLevel: reqLevel,
                    cost: cost,
                    accent: accent
                )
            }
            .padding(12)
            .background(cardBackground(equipped: equipped, accent: accent))
        }
        .buttonStyle(.plain)
    }

    private func statusActionPill(
        unlocked: Bool,
        equipped: Bool,
        canBuy: Bool,
        reqLevel: Int,
        cost: Int,
        accent: Color
    ) -> some View {
        Group {
            if equipped {
                Text("EQUIPPED")
                    .font(.system(size: 10, weight: .black, design: .rounded))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(Capsule().fill(accent))
            } else if unlocked {
                Text("EQUIP")
                    .font(.system(size: 10, weight: .black, design: .rounded))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Capsule().fill(Color.white.opacity(0.16)))
            } else if canBuy {
                Text("UNLOCK $\(cost)")
                    .font(.system(size: 10, weight: .black, design: .rounded))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(Capsule().fill(Color(red: 1.0, green: 0.84, blue: 0.28)))
            } else {
                VStack(spacing: 1) {
                    Text("LV \(reqLevel)")
                        .font(.system(size: 9, weight: .black, design: .rounded))
                        .foregroundStyle(progression.level >= reqLevel ? .green : .white.opacity(0.55))
                    Text("$\(cost)")
                        .font(.system(size: 10, weight: .bold, design: .rounded))
                        .foregroundStyle(progression.cash >= cost ? Color(red: 1.0, green: 0.84, blue: 0.28) : .white.opacity(0.55))
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(
                    RoundedRectangle(cornerRadius: 10)
                        .fill(Color.white.opacity(0.08))
                )
            }
        }
    }

    private func cardBackground(equipped: Bool, accent: Color) -> some View {
        RoundedRectangle(cornerRadius: 16)
            .fill(Color.white.opacity(equipped ? 0.11 : 0.06))
            .overlay(
                RoundedRectangle(cornerRadius: 16)
                    .strokeBorder(equipped ? accent.opacity(0.85) : Color.white.opacity(0.10), lineWidth: equipped ? 1.8 : 1.0)
            )
    }
}
