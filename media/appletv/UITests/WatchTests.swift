import XCTest

/// Uses the app with the remote, against the library started by seed.mjs.
final class WatchTests: XCTestCase {
    @MainActor
    func testWatching() throws {
        continueAfterFailure = false
        let url = try XCTUnwrap(ProcessInfo.processInfo.environment["MATINEE_URL"], "start seed.mjs first")
        let app = XCUIApplication(), remote = XCUIRemote.shared
        app.launchArguments = ["-server", url]
        app.launchEnvironment["MATINEE_LOGIN"] = "sam:long enough"
        app.launch()

        let film = app.buttons["The Long Night, 0:48 left"].firstMatch
        XCTAssertTrue(film.waitForExistence(timeout: 60))
        sleep(4); picture("1-home")

        remote.press(.select)
        sleep(12); picture("2-film")
        remote.press(.menu); sleep(1)
        if !app.staticTexts["Continue watching"].firstMatch.exists { remote.press(.menu) }
        XCTAssertTrue(app.staticTexts["Continue watching"].firstMatch.waitForExistence(timeout: 15))

        sleep(2); remote.press(.down); sleep(1); remote.press(.down); sleep(1); remote.press(.select)
        XCTAssertTrue(app.buttons["Play season 1, episode 1"].waitForExistence(timeout: 15))
        sleep(2); picture("3-show")
        remote.press(.select)
        sleep(24); picture("4-next-episode")
        remote.press(.menu); sleep(1)
        let resume = app.buttons["Resume season 1, episode 2"]
        if !resume.waitForExistence(timeout: 4) { remote.press(.menu) }
        XCTAssertTrue(resume.waitForExistence(timeout: 15))
        picture("5-after")
    }

    @MainActor
    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name; shot.lifetime = .keepAlways
        add(shot)
    }
}
