import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

struct ServerProblem: LocalizedError, Equatable {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}

/// Talks to the library. The login cookie is kept by the system, which also sends it for pictures and video.
struct Client {
    let server: URL

    /// Accepts an address as someone would type it, such as "films.example.com".
    static func address(_ typed: String) -> URL? {
        var text = typed.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !text.isEmpty else { return nil }
        if !text.contains("://") {
            let host = text.split(whereSeparator: { ":/".contains($0) }).first.map(String.init) ?? ""
            let home = host == "localhost" || host.hasSuffix(".local") || ["10.", "127.", "192.168."].contains { host.hasPrefix($0) }
            text = (home ? "http://" : "https://") + text
        }
        guard let parts = URLComponents(string: text), let scheme = parts.scheme, ["http", "https"].contains(scheme),
              let host = parts.host, host == "localhost" || host.contains(".") else { return nil }
        var clean = URLComponents()
        clean.scheme = scheme; clean.host = host; clean.port = parts.port
        return clean.url
    }

    func video(_ item: Item) -> URL { server.appendingPathComponent("api/items/\(item.id)/video") }
    func picture(_ item: Item) -> URL? { item.hasPicture ? server.appendingPathComponent("api/items/\(item.id)/picture") : nil }

    private struct Who: Codable { let profile: Profile? }
    private struct Library: Codable { let items: [Item] }
    private struct Failure: Codable { let error: String }
    private struct Nothing: Codable {}
    private struct NewPlace: Codable { let position: Double; let duration: Double }

    func me() async throws -> Profile? { try await send("GET", "auth/me", as: Who.self).profile }
    func logIn(name: String, password: String) async throws -> Profile? {
        try await send("POST", "auth/login", body: ["name": name, "password": password], as: Who.self).profile
    }
    func logOut() async throws { _ = try await send("POST", "auth/logout", as: Who.self) }
    func library() async throws -> [Item] { try await send("GET", "library", as: Library.self).items }
    func save(_ id: String, position: Double, duration: Double) async throws {
        _ = try await send("PUT", "items/\(id)/progress", body: NewPlace(position: position, duration: duration), as: Nothing.self)
    }
    func forget(_ id: String) async throws { _ = try await send("DELETE", "items/\(id)/progress", as: Nothing.self) }

    private func send<T: Decodable>(_ method: String, _ path: String, body: (any Encodable)? = nil, as type: T.Type) async throws -> T {
        var request = URLRequest(url: server.appendingPathComponent("api/\(path)"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = method
        if let body {
            request.httpBody = try JSONEncoder().encode(body)
            request.setValue("application/json", forHTTPHeaderField: "content-type")
        }
        let data: Data, response: URLResponse
        do { (data, response) = try await URLSession.shared.data(for: request) } catch is CancellationError { throw CancellationError() } catch {
            throw ServerProblem(status: 0, message: "Can’t reach the library. Check the address and your connection.")
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw ServerProblem(status: status, message: (try? JSONDecoder().decode(Failure.self, from: data))?.error ?? "Something went wrong. Try again.")
        }
        guard let value = try? JSONDecoder().decode(T.self, from: data) else {
            throw ServerProblem(status: status, message: "That address isn’t a Matinee library.")
        }
        return value
    }
}
