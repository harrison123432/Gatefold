import Foundation

func showKey(_ title: String) -> String { title.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

/// The same rules as shared/watching.ts on the website.
extension Array where Element == Item {
    func episodes(of title: String) -> [Item] {
        filter { $0.kind == .episode && showKey($0.title) == showKey(title) }
            .sorted { ($0.season ?? 0, $0.episode ?? 0, $0.createdAt) < ($1.season ?? 0, $1.episode ?? 0, $1.createdAt) }
    }

    func next(after item: Item) -> Item? {
        guard item.kind == .episode else { return nil }
        return episodes(of: item.title).first { ($0.season ?? 0, $0.episode ?? 0) > (item.season ?? 0, item.episode ?? 0) }
    }

    /// Most recent first: unfinished films, and for each show the episode to watch now.
    var continueWatching: [Item] {
        var latest: [String: Item] = [:]
        for item in self {
            guard let place = item.progress else { continue }
            let key = item.kind == .movie ? "m:\(item.id)" : "s:\(showKey(item.title))"
            if let seen = latest[key]?.progress, seen.updatedAt >= place.updatedAt { continue }
            latest[key] = item
        }
        return latest.values
            .sorted { $0.progress!.updatedAt > $1.progress!.updatedAt }
            .compactMap { $0.finished ? next(after: $0) : $0 }
    }

    var films: [Item] { filter { $0.kind == .movie } }

    /// The first episode of every show.
    var shows: [Item] {
        var seen = Set<String>()
        return filter { $0.kind == .episode && seen.insert(showKey($0.title)).inserted }.compactMap { episodes(of: $0.title).first }
    }
}
