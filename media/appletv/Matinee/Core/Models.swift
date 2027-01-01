import Foundation

struct Profile: Codable, Equatable { let id: Int; let name: String }

/// How far someone is into a video, in seconds.
struct Place: Codable, Hashable {
    let position: Double
    let duration: Double
    let updatedAt: Double

    /// The last 5% is usually credits. The website uses the same rule.
    var finished: Bool { duration > 0 && position / duration >= 0.95 }
}

struct Item: Codable, Hashable, Identifiable {
    enum Kind: String, Codable { case movie, episode }

    let id: String
    let kind: Kind
    let title: String
    let season: Int?
    let episode: Int?
    let hasPicture: Bool
    let createdAt: Double
    let progress: Place?

    var finished: Bool { progress?.finished ?? false }
    var started: Bool { (progress?.position ?? 0) > 0 && !finished }
    var number: String { "Season \(season ?? 0), episode \(episode ?? 0)" }
    /// Where playing should begin.
    var startAt: Double { started ? progress!.position : 0 }

    var status: String {
        if started, let p = progress { return "\(clock(p.duration - p.position)) left" }
        return finished ? "Watched" : "Not watched"
    }
}

func clock(_ seconds: Double) -> String {
    let s = Int(max(0, seconds)), h = s / 3600
    return h > 0 ? String(format: "%d:%02d:%02d", h, s / 60 % 60, s % 60) : String(format: "%d:%02d", s / 60, s % 60)
}
