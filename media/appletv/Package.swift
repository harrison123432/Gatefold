// swift-tools-version:5.9
// Only for testing the app's rules and server code without Xcode: `swift test`. The app itself is Matinee.xcodeproj.
import PackageDescription

let package = Package(
    name: "MatineeCore",
    platforms: [.macOS(.v13)],
    targets: [
        .target(name: "MatineeCore", path: "Matinee/Core"),
        .testTarget(name: "CoreTests", dependencies: ["MatineeCore"], path: "Tests/CoreTests"),
    ]
)
