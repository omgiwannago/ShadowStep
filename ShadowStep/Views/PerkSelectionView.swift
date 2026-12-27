import SwiftUI

struct PerkSelectionView: View {
    let floorCleared: Int
    let perks: [RunPerk]
    let onSelect: (RunPerk) -> Void

    var body: some View {
        ZStack {
            Color.black.opacity(0.76)
                .ignoresSafeArea()

            VStack(spacing: 18) {
                VStack(spacing: 6) {
                    Text("FLOOR \(floorCleared) CLEARED")
                        .font(.system(size: 12, weight: .black, design: .rounded))
                        .tracking(2.0)
                        .foregroundStyle(Color(red: 0.35, green: 0.98, blue: 0.68))

                    Text("CHOOSE 1 RUN PERK")
                        .font(.system(size: 24, weight: .black, design: .rounded))
                        .tracking(0.8)
                        .foregroundStyle(.white)

                    Text("Temporary boost for the rest of this contract")
                        .font(.system(size: 12, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.65))
                }

                VStack(spacing: 12) {
                    ForEach(perks) { perk in
                        Button {
                            onSelect(perk)
                        } label: {
                            HStack(spacing: 14) {
                                ZStack {
                                    RoundedRectangle(cornerRadius: 14)
                                        .fill(perk.tint.opacity(0.18))
                                        .frame(width: 52, height: 52)
                                    Image(systemName: perk.icon)
                                        .font(.system(size: 22, weight: .bold))
                                        .foregroundStyle(perk.tint)
                                }

                                VStack(alignment: .leading, spacing: 4) {
                                    Text(perk.title)
                                        .font(.system(size: 16, weight: .black, design: .rounded))
                                        .foregroundStyle(.white)
                                    Text(perk.description)
                                        .font(.system(size: 12, weight: .medium, design: .rounded))
                                        .foregroundStyle(.white.opacity(0.76))
                                        .multilineTextAlignment(.leading)
                                }

                                Spacer()

                                Image(systemName: "chevron.right")
                                    .font(.system(size: 14, weight: .bold))
                                    .foregroundStyle(perk.tint)
                            }
                            .padding(14)
                            .background(
                                RoundedRectangle(cornerRadius: 18)
                                    .fill(Color(red: 0.10, green: 0.12, blue: 0.18))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 18)
                                            .strokeBorder(perk.tint.opacity(0.55), lineWidth: 1.4)
                                    )
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(22)
            .frame(maxWidth: 380)
        }
    }
}
