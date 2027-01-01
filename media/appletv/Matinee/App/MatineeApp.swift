import AVFoundation
import SwiftUI

let gold = Color(red: 0.95, green: 0.71, blue: 0.25)
let ink = Color(red: 0.063, green: 0.078, blue: 0.071)

@main
struct MatineeApp: App {
    @StateObject private var store = Store()

    init() { try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback) }

    var body: some Scene {
        WindowGroup {
            Group {
                switch store.stage {
                case .starting: ProgressView()
                case .loggedOut: LoginView()
                case .home: HomeView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(ink.ignoresSafeArea())
            .environmentObject(store)
            .preferredColorScheme(.dark)
            .task { await store.start() }
        }
    }
}
