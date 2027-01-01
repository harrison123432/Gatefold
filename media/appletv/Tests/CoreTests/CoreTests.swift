import XCTest
@testable import MatineeCore

final class CoreTests: XCTestCase {
    func item(_ id: String, _ kind: Item.Kind = .movie, _ s: Int? = nil, _ e: Int? = nil, title: String = "Show", at: Double? = nil, when: Double = 0) -> Item {
        Item(id: id, kind: kind, title: title, season: s, episode: e, hasPicture: false, createdAt: 0, progress: at.map { Place(position: $0, duration: 100, updatedAt: when) })
    }

    func testAddresses() {
        XCTAssertEqual(Client.address(" Films.Example.com/ ")?.absoluteString, "https://films.example.com")
        XCTAssertEqual(Client.address("https://films.example.com/#/upload")?.absoluteString, "https://films.example.com")
        XCTAssertEqual(Client.address("192.168.1.5:8787")?.absoluteString, "http://192.168.1.5:8787")
        for bad in ["", "films", "ftp://films.example.com", "two words"] { XCTAssertNil(Client.address(bad), bad) }
    }

    func testContinueWatching() {
        let all = [item("old", at: 10, when: 1), item("done", at: 99, when: 9), item("unseen"),
                   item("e3", .episode, 1, 3), item("e1", .episode, 1, 1, at: 99, when: 5), item("e2", .episode, 1, 2, title: "show", at: 20, when: 6)]
        XCTAssertEqual(all.continueWatching.map(\.id), ["e2", "old"])
        XCTAssertEqual([item("e1", .episode, 1, 1, at: 95), item("n", .episode, 2, 1)].continueWatching.map(\.id), ["n"])
        XCTAssertEqual([item("e1", .episode, 1, 1, at: 99)].continueWatching, [])
        XCTAssertEqual(all.shows.map(\.id), ["e1"])
    }

    func testWhereToStart() {
        XCTAssertEqual([item("a"), item("b", at: 40), item("c", at: 96)].map(\.startAt), [0, 40, 0])
        XCTAssertEqual([clock(65), clock(3725), item("b", at: 40).status], ["1:05", "1:02:05", "1:00 left"])
    }

    /// Runs against a real server started by seed.mjs, when there is one.
    func testRealServer() async throws {
        guard let text = ProcessInfo.processInfo.environment["MATINEE_URL"] else { throw XCTSkip("no server") }
        let client = Client(server: try XCTUnwrap(Client.address(text)))
        do { _ = try await client.logIn(name: "sam", password: "wrong one"); XCTFail("let in") } catch let e as ServerProblem { XCTAssertEqual(e.status, 401) }
        let me = try await client.logIn(name: "sam", password: "long enough")
        XCTAssertEqual(me?.name, "Sam")
        let who = try await client.me(); XCTAssertEqual(who, me)
        let film = try await client.library().films[0]
        XCTAssertEqual(film.startAt, 12)
        try await client.save(film.id, position: 20, duration: 60)
        var again = try await client.library().films[0]; XCTAssertEqual(again.startAt, 20)
        try await client.forget(film.id)
        again = try await client.library().films[0]; XCTAssertNil(again.progress)
        try await client.save(film.id, position: 12, duration: 60)
        try await client.logOut()
        do { _ = try await client.library(); XCTFail("still in") } catch let e as ServerProblem { XCTAssertEqual(e.status, 401) }
    }
}
