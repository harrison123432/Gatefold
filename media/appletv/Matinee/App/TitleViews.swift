import SwiftUI

struct FilmView: View {
    @EnvironmentObject private var store: Store
    let item: Item

    var body: some View {
        HStack(spacing: 70) {
            Picture(item: item).frame(width: 800, height: 450).clipShape(RoundedRectangle(cornerRadius: 20))
            VStack(alignment: .leading, spacing: 30) {
                Text(item.title).font(.title.bold())
                Text(item.status).foregroundStyle(.secondary)
                Button(item.started ? "Resume" : "Play") { store.playing = item }
                if item.started {
                    Button("Start again") { Task { await store.forget([item]); store.playing = item } }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct ShowView: View {
    @EnvironmentObject private var store: Store
    let title: String

    var body: some View {
        let episodes = store.items.episodes(of: title)
        let now = episodes.continueWatching.first ?? episodes[0]
        let seasons = Array(Set(episodes.map { $0.season ?? 0 })).sorted()
        ScrollView {
            VStack(alignment: .leading, spacing: 40) {
                VStack(alignment: .leading, spacing: 24) {
                    Text(episodes[0].title).font(.title.bold())
                    Button("\(now.started ? "Resume" : "Play") \(now.number.lowercased())") { store.playing = now }
                }
                .focusSection()
                ForEach(seasons, id: \.self) { season in
                    VStack(alignment: .leading, spacing: 20) {
                        Text("Season \(season)").font(.title3.bold())
                        ScrollView(.horizontal) {
                            LazyHStack(alignment: .top, spacing: 48) {
                                ForEach(episodes.filter { $0.season == season }) { e in
                                    Card(item: e, title: "Episode \(e.episode ?? 0)", detail: e.status) { store.playing = e }
                                }
                            }
                        }
                        .scrollClipDisabled()
                    }
                    .focusSection()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 40)
        }
        .scrollClipDisabled()
    }
}
