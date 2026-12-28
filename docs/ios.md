# iPhone release plan

Tab Tape has an offline desktop release and an iPhone prototype. SwiftUI hosts the bundled editor with WKWebView. The iPhone app handles audio documents, text and MIDI sharing and printing. External documents are limited to 32 MB. Larger files can be selected from the editor. Audio and edits currently live in WebKit storage.

## Run the prototype

Use Xcode with the corresponding iOS simulator runtime and XcodeGen. From the repository root run

```sh
npm ci
npm run build
xcodegen generate --spec ios/project.yml
open ios/TabTape.xcodeproj
```

Choose an iPhone simulator and press Run. Rebuild the HTML after editor changes. Make project settings changes in `ios/project.yml`. The generated project and Info.plist are local files.

For a simulator smoke test when the installed simulator runtime is older than the asset compiler requires, this command skips the icon catalog for one build.

```sh
xcodebuild -project ios/TabTape.xcodeproj -target TabTape -sdk iphonesimulator -configuration Debug EXCLUDED_SOURCE_FILE_NAMES=Assets.xcassets CODE_SIGNING_ALLOWED=NO build
xcrun simctl install booted ios/build/Debug-iphonesimulator/TabTape.app
xcrun simctl launch booted local.tabtape.publiceditor
```

Use the full icon catalog for distribution. Replace the local bundle ID with your own registered ID for signing.

## Before signing

1. Complete Xcode first launch on the development Mac. Check Apple's [current SDK requirements](https://developer.apple.com/news/upcoming-requirements/).
2. Choose the seller identity and confirm [Apple Developer Program membership](https://developer.apple.com/programs/enroll/). The account holder manages enrollment, agreements and payment.
3. Register a unique bundle ID. Create the [App Store Connect record](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app) to check the final display name. A catalog search cannot rule out unpublished reservations or trademark conflicts.
4. Keep signing in Xcode and Keychain. Never commit account credentials, API keys, certificates, provisioning profiles, or exported archives.

## First device build

- Bundle the clean offline build. Keep the model and processing local. Verify WebAssembly, workers and audio decoding in WKWebView on real devices before choosing the final engine.
- Support Files import and sharing from Voice Memos. Add native playback controls and handle interruptions, headphones and the silent switch.
- Store audio and tab revisions in the app container. Include deletion, a clear storage explanation and native sharing of text, PDF and MIDI.
- Test a clean install with no account, network or tracking. Review [App Review guideline 4.2](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality) when designing the iPhone experience.

## TestFlight acceptance checks

- Import a short M4A, a longer WAV and an invalid file. Cancel processing, retry and check memory usage.
- Verify audio and tab playback, continuous scrolling, aligned double stops, loops, speed changes and seeking after interruptions.
- Edit, undo, change tuning, relaunch, export and delete. Check VoiceOver labels, larger text, small screens and landscape.
- Test a signed archive with [TestFlight](https://developer.apple.com/testflight/). Use cleared test recordings only.

## Submission

Provide a 1024 px icon, accurate device screenshots, support and privacy URLs, age rating, description, review instructions and required compliance answers. Review all dependencies and data flows for privacy disclosures. Use a recording cleared for distribution in any demo. Submit only with the account holder's approval.
