import AVKit
import SwiftUI

/// Plays a video from where it was left, saves the place as it goes, and moves on to the next episode.
@MainActor
final class Playback: ObservableObject {
    let player = AVPlayer()
    @Published private(set) var item: Item?
    @Published private(set) var next: Item?
    @Published private(set) var ended = false
    @Published private(set) var loggedOut = false
    @Published var problem: String?

    private var client: Client?
    /// Nothing is saved until the old place has been restored, so opening a video can't lose it.
    private var placed = false
    private var lastSaved = -1.0
    private var lastSave: Task<Void, Never>?
    private var ticking: Any?
    private var watches: [NSKeyValueObservation] = []
    private var endWatch: NSObjectProtocol?

    func open(_ id: String, with client: Client) async {
        save()
        placed = false; problem = nil; self.client = client
        if ticking == nil { watchPlayer() }
        do {
            await lastSave?.value
            // Ask afresh: another device may have moved on.
            let items = try await client.library()
            guard !Task.isCancelled else { return }
            guard let found = items.first(where: { $0.id == id }) else { problem = "That video isn’t in the library any more."; return }
            item = found; next = items.next(after: found); lastSaved = -1
            load(found, from: client)
        } catch is CancellationError {} catch {
            if (error as? ServerProblem)?.status == 401 { loggedOut = true } else { problem = error.localizedDescription }
        }
    }

    private func load(_ found: Item, from client: Client) {
        let url = client.video(found)
        // The player fetches the video itself, so hand it the login and say what kind of file it is: the address has no ".mp4".
        let media = AVPlayerItem(asset: AVURLAsset(url: url, options: [
            AVURLAssetHTTPCookiesKey: HTTPCookieStorage.shared.cookies(for: url) ?? [],
            AVURLAssetOverrideMIMETypeKey: "video/mp4",
        ]))
        media.externalMetadata = [(AVMetadataIdentifier.commonIdentifierTitle, found.title), (.iTunesMetadataTrackSubTitle, found.kind == .episode ? found.number : "")]
            .filter { !$0.1.isEmpty }
            .map { id, text in
                let m = AVMutableMetadataItem()
                m.identifier = id; m.value = text as NSString; m.extendedLanguageTag = "und"
                return m
            }
        watches = [
            media.observe(\.status) { [weak self] media, _ in Task { @MainActor in self?.statusChanged(media, startAt: found.startAt) } },
            player.observe(\.timeControlStatus) { [weak self] player, _ in
                if player.timeControlStatus == .paused { Task { @MainActor in self?.save() } }
            },
        ]
        if let endWatch { NotificationCenter.default.removeObserver(endWatch) }
        endWatch = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: media, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.reachedEnd() }
        }
        player.replaceCurrentItem(with: media)
    }

    private func statusChanged(_ media: AVPlayerItem, startAt: Double) {
        guard media === player.currentItem else { return }
        switch media.status {
        case .failed:
            problem = "This video couldn’t be played. Check your connection and try again."
            #if DEBUG
            let notes = media.errorLog()?.events.map { "\($0.errorStatusCode) \($0.errorComment ?? "")" } ?? []
            problem! += " \(media.error.map { String(describing: $0 as NSError) } ?? "") \(notes)"
            #endif
        case .readyToPlay where !placed:
            guard startAt > 0 else { placed = true; player.play(); return }
            media.seek(to: CMTime(seconds: startAt, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
                Task { @MainActor in
                    guard let self, media === self.player.currentItem else { return }
                    self.placed = true; self.player.play()
                }
            }
        default: break
        }
    }

    private func watchPlayer() {
        ticking = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 5, preferredTimescale: 600), queue: .main) { [weak self] _ in
            Task { @MainActor in self?.save() }
        }
    }

    private func reachedEnd() {
        save()
        guard let next, let client else { ended = true; return }
        Task { await open(next.id, with: client) }
    }

    func save() {
        guard placed, let client, let item, let media = player.currentItem else { return }
        let position = player.currentTime().seconds, duration = media.duration.seconds
        guard position.isFinite, duration.isFinite, duration > 0, position != lastSaved else { return }
        lastSaved = position
        // One at a time, so an older place can't arrive after a newer one.
        let before = lastSave
        lastSave = Task {
            await before?.value
            try? await client.save(item.id, position: max(0, position), duration: duration)
        }
    }

    func stop() async {
        player.pause()
        save()
        placed = false
        if let ticking { player.removeTimeObserver(ticking) }
        ticking = nil; watches = []
        if let endWatch { NotificationCenter.default.removeObserver(endWatch) }
        player.replaceCurrentItem(with: nil)
        await lastSave?.value
    }
}

struct PlayerScreen: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @StateObject private var playback = Playback()
    let id: String

    var body: some View {
        PlayerController(playback: playback, next: playback.next) {
            if let next = playback.next { open(next.id) }
        }
        .ignoresSafeArea()
        .task { if let client = store.client { await playback.open(id, with: client) } }
        .onChange(of: playback.ended) { _, ended in if ended { dismiss() } }
        .onChange(of: playback.loggedOut) { _, out in if out { store.loggedOut() } }
        .onChange(of: phase) { _, now in if now != .active { playback.save() } }
        .onDisappear { Task { await playback.stop(); await store.refresh() } }
        .alert("Can’t play this", isPresented: Binding(get: { playback.problem != nil }, set: { if !$0 { playback.problem = nil } })) {
            Button("Try again") { open(playback.item?.id ?? id) }
            Button("Back", role: .cancel) { dismiss() }
        } message: { Text(playback.problem ?? "") }
    }

    private func open(_ id: String) {
        guard let client = store.client else { return }
        Task { await playback.open(id, with: client) }
    }
}

/// Apple's own player, so the remote, subtitles and the info panel work as people expect.
struct PlayerController: UIViewControllerRepresentable {
    let playback: Playback
    let next: Item?
    let playNext: () -> Void

    func makeUIViewController(context: Context) -> AVPlayerViewController {
        let controller = AVPlayerViewController()
        controller.player = playback.player
        return controller
    }

    func updateUIViewController(_ controller: AVPlayerViewController, context: Context) {
        controller.transportBarCustomMenuItems = next == nil ? [] : [
            UIAction(title: "Next episode", image: UIImage(systemName: "forward.end.fill")) { _ in playNext() },
        ]
    }
}
