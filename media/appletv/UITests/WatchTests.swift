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
        XCTAssertTrue(film.hasFocus, "the remote starts on the first video")

        remote.press(.select)
        sleep(12); picture("2-film")
        let trouble = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'couldn’t be played'")).firstMatch
        XCTAssertFalse(trouble.exists, trouble.exists ? trouble.label : "")
        goBack(in: app, to: app.staticTexts["Continue watching"].firstMatch)

        sleep(3); picture("2b-back-home")
        let show = app.buttons["Harbour Lights, 2 episodes"].firstMatch
        for _ in 0..<5 where !show.hasFocus { remote.press(.down); sleep(2) }
        picture("2c-show-chosen")
        XCTAssertTrue(show.hasFocus, "Down reaches the show")
        remote.press(.select)
        XCTAssertTrue(app.buttons["Play season 1, episode 1"].waitForExistence(timeout: 15))
        sleep(2); picture("3-show")
        remote.press(.select)
        sleep(24); picture("4-next-episode")
        goBack(in: app, to: app.buttons["Resume season 1, episode 2"])
        picture("5-after")
    }

    /// The first press may only hide the player's controls.
    @MainActor
    private func goBack(in app: XCUIApplication, to place: XCUIElement) {
        XCUIRemote.shared.press(.menu)
        if place.waitForExistence(timeout: 12) { return }
        picture("after-one-press")
        XCUIRemote.shared.press(.menu)
        if place.waitForExistence(timeout: 12) { return }
        picture("lost")
        XCTFail("Back didn’t return to \(place). On screen: \(app.debugDescription)")
    }

    @MainActor
    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name; shot.lifetime = .keepAlways
        add(shot)
    }
}
