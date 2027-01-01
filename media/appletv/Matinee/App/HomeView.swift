import SwiftUI

enum Page: Hashable { case film(String), show(String) }

struct HomeView: View {
    @EnvironmentObject private var store: Store
    @Environment(\.scenePhase) private var phase
    @State private var path: [Page] = []
    @State private var leaving = false

    var body: some View {
        NavigationStack(path: $path) {
            // Nothing can be chosen until the library arrives, so the remote starts on the first video and not on Log out.
            if store.loaded || store.problem != nil { shelves } else { ProgressView() }
        }
        .task { await store.refresh() }
        .onChange(of: phase) { _, now in if now == .active && store.playing == nil { Task { await store.refresh() } } }
        .fullScreenCover(item: $store.playing) { PlayerScreen(id: $0.id) }
        .alert("Log out on this Apple TV?", isPresented: $leaving) {
            Button("Log out", role: .destructive) { Task { await store.logOut() } }
            Button("Cancel", role: .cancel) {}
        }
    }

    private var shelves: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 50) {
                if let problem = store.problem {
                    HStack(spacing: 30) { Text(problem); Button("Try again") { Task { await store.refresh() } } }
                }
                if store.loaded && store.items.isEmpty {
                    Text("Nothing here yet. Add films and shows on the website and they’ll appear here.").font(.title3)
                }
                shelf("Continue watching", store.items.continueWatching) { item in
                    Card(item: item, title: item.title, detail: item.kind == .movie ? item.status : "\(item.number) · \(item.started ? item.status : "Up next")") { store.playing = item }
                        .contextMenu {
                            Button(item.kind == .movie ? "Forget my place" : "Forget my place in this show", role: .destructive) {
                                let group = item.kind == .movie ? [item] : store.items.episodes(of: item.title)
                                Task { await store.forget(group) }
                            }
                        }
                }
                shelf("Films", store.items.films) { item in
                    Card(item: item, title: item.title, detail: item.status) { path.append(.film(item.id)) }
                }
                shelf("TV shows", store.items.shows) { item in
                    let count = store.items.episodes(of: item.title).count
                    Card(item: item, title: item.title, detail: count == 1 ? "1 episode" : "\(count) episodes", bar: false) { path.append(.show(item.title)) }
                }
                HStack(spacing: 30) {
                    Text("Matinee").font(.system(.title2, design: .serif).weight(.heavy)).foregroundStyle(gold)
                    Spacer()
                    Text(store.name).foregroundStyle(.secondary)
                    Button("Log out") { leaving = true }
                }
                .focusSection()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 40)
        }
        .scrollClipDisabled()
        .background(ink.ignoresSafeArea())
        .navigationDestination(for: Page.self) { page in
            Group {
                switch page {
                case .film(let id): if let film = store.items.first(where: { $0.id == id }) { FilmView(item: film) } else { Gone() }
                case .show(let title): if store.items.episodes(of: title).isEmpty { Gone() } else { ShowView(title: title) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(ink.ignoresSafeArea())
        }
    }

    @ViewBuilder
    private func shelf<C: View>(_ title: String, _ items: [Item], @ViewBuilder card: @escaping (Item) -> C) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 20) {
                Text(title).font(.title3.bold())
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .top, spacing: 48) { ForEach(items) { card($0) } }
                }
                .scrollClipDisabled()
            }
            .focusSection()
        }
    }
}

struct Gone: View {
    var body: some View { Text("That’s no longer in the library.").font(.title3) }
}

struct Card: View {
    let item: Item
    let title: String
    let detail: String
    var bar = true
    let action: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button(action: action) { Picture(item: item, bar: bar).frame(width: 410, height: 231) }
                .buttonStyle(.card)
                .accessibilityLabel("\(title), \(detail)")
                .padding(.bottom, 14)
            Text(title).font(.headline).lineLimit(1)
            Text(detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
        }
        .frame(width: 410)
    }
}

struct Picture: View {
    @EnvironmentObject private var store: Store
    let item: Item
    var bar = true

    var body: some View {
        ZStack(alignment: .bottom) {
            AsyncImage(url: store.client?.picture(item)) { phase in
                if let image = phase.image { image.resizable().aspectRatio(contentMode: .fill) } else {
                    LinearGradient(colors: [Color(red: 0.17, green: 0.23, blue: 0.2), Color(red: 0.1, green: 0.13, blue: 0.12)], startPoint: .topLeading, endPoint: .bottomTrailing)
                        .overlay { Text(item.title).font(.system(.headline, design: .serif)).multilineTextAlignment(.center).padding() }
                }
            }
            .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)
            .clipped()
            if bar, item.started, let place = item.progress {
                GeometryReader { g in
                    Capsule().fill(.black.opacity(0.6))
                    Capsule().fill(gold).frame(width: g.size.width * place.position / place.duration)
                }
                .frame(height: 8)
                .padding(14)
            }
        }
    }
}
