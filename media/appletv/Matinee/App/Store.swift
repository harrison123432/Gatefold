import SwiftUI

@MainActor
final class Store: ObservableObject {
    enum Stage { case starting, loggedOut, home }

    @Published private(set) var stage = Stage.starting
    @Published private(set) var items: [Item] = []
    @Published private(set) var loaded = false
    @Published private(set) var name = ""
    @Published var problem: String?
    /// The video filling the screen.
    @Published var playing: Item?
    private(set) var client: Client?

    var address: String { UserDefaults.standard.string(forKey: "server") ?? "" }

    func start() async {
        guard stage == .starting else { return }
        #if DEBUG
        // Lets the automatic test skip typing with the remote.
        if let login = ProcessInfo.processInfo.environment["MATINEE_LOGIN"]?.split(separator: ":").map(String.init), login.count == 2 {
            await logIn(address: address, name: login[0], password: login[1])
            return
        }
        #endif
        guard let url = Client.address(address) else { stage = .loggedOut; return }
        client = Client(server: url)
        do {
            if let me = try await client?.me() { name = me.name; stage = .home } else { stage = .loggedOut }
        } catch {
            // Offline isn't logged out: Home shows the problem and can try again.
            problem = error.localizedDescription; stage = .home
        }
    }

    func logIn(address: String, name: String, password: String) async {
        problem = nil
        guard let url = Client.address(address) else { problem = "Check the address. It looks like films.example.com."; stage = .loggedOut; return }
        let new = Client(server: url)
        do {
            guard let me = try await new.logIn(name: name, password: password) else { return }
            UserDefaults.standard.set(url.absoluteString, forKey: "server")
            client = new; self.name = me.name; stage = .home
        } catch { problem = error.localizedDescription; stage = .loggedOut }
    }

    func logOut() async {
        try? await client?.logOut()
        loggedOut()
    }

    func loggedOut() { playing = nil; items = []; loaded = false; problem = nil; stage = .loggedOut }

    func refresh() async {
        guard let client else { return }
        do { items = try await client.library(); loaded = true; problem = nil } catch is CancellationError {} catch {
            if (error as? ServerProblem)?.status == 401 { loggedOut() } else { problem = error.localizedDescription }
        }
    }

    func forget(_ group: [Item]) async {
        for item in group where item.progress != nil { try? await client?.forget(item.id) }
        await refresh()
    }
}
