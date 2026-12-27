import SwiftUI
import SwiftData

@main
struct ShadowStepApp: App {
    let modelContainer: ModelContainer

    init() {
        do {
            self.modelContainer = try ModelContainer(for: PlayerProfile.self)
        } catch {
            fatalError("Failed to initialize SwiftData ModelContainer: \(error)")
        }
    }

    var body: some Scene {
        WindowGroup {
            RootContainerView()
        }
        .modelContainer(modelContainer)
    }
}

private enum AppRoute {
    case menu
    case loadout
    case playing
}

struct RootContainerView: View {
    @Environment(\.modelContext) private var modelContext
    @State private var progression: ProgressionStore?
    @State private var gameState = GameState()
    @State private var gameController: GameSceneController?
    @State private var route: AppRoute = .menu

    var body: some View {
        Group {
            if let progression {
                switch route {
                case .menu:
                    MainMenuView(
                        progression: progression,
                        onStartContract: { startContract(with: progression) },
                        onOpenLoadout: { route = .loadout }
                    )
                case .loadout:
                    LoadoutView(
                        progression: progression,
                        onBack: { route = .menu },
                        onDeploy: { startContract(with: progression) }
                    )
                case .playing:
                    if let controller = gameController {
                        GamePlayView(
                            controller: controller,
                            progression: progression,
                            onExitToMenu: { route = .menu },
                            onOpenLoadout: { route = .loadout }
                        )
                    }
                }
            } else {
                ZStack {
                    Color(red: 0.045, green: 0.055, blue: 0.088).ignoresSafeArea()
                    ProgressView()
                        .tint(.white)
                }
            }
        }
        .preferredColorScheme(.dark)
        .onAppear {
            if progression == nil {
                progression = ProgressionStore(modelContext: modelContext)
            }
            if gameController == nil {
                let ctrl = GameSceneController(state: gameState)
                ctrl.onRunFinished = { [weak ctrl] victory, failureReason in
                    guard let ctrl, let store = self.progression else { return }
                    let s = ctrl.state
                    let finalCash = victory ? s.runCash + 350 : s.runCash
                    let finalXP = victory ? s.runXP + 140 : max(20, s.runXP)
                    let (levelsGained, newLevel) = store.recordRunResult(
                        victory: victory,
                        cashEarned: finalCash,
                        xpEarned: finalXP,
                        kos: s.totalKOs,
                        hacks: s.totalHacks,
                        ghostFloors: s.ghostFloorsCleared,
                        maxCombo: s.maxComboReached
                    )
                    if levelsGained > 0 {
                        SoundEngine.shared.play(.levelUp)
                    }
                    s.runSummary = RunSummary(
                        victory: victory,
                        floorsCleared: s.floorsCleared,
                        totalFloors: s.totalFloors,
                        cashEarned: finalCash,
                        xpEarned: finalXP,
                        kos: s.totalKOs,
                        hacks: s.totalHacks,
                        ghostFloors: s.ghostFloorsCleared,
                        maxCombo: s.maxComboReached,
                        levelsGained: levelsGained,
                        newLevel: newLevel,
                        failureReason: failureReason
                    )
                }
                gameController = ctrl
            }
        }
    }

    private func startContract(with progression: ProgressionStore) {
        gameController?.startNewContract(loadout: progression.currentLoadout)
        route = .playing
    }
}
