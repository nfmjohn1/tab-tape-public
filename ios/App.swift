import SwiftUI
import WebKit
import AVFAudio
import UniformTypeIdentifiers

@main
struct TabTapeApp: App {
    @State private var controller = EditorController()

    var body: some Scene {
        WindowGroup {
            Editor(controller: controller)
                .background(Color(red: 32/255, green: 31/255, blue: 27/255).ignoresSafeArea())
                .onOpenURL { controller.open($0) }
        }
    }
}

struct Editor: UIViewControllerRepresentable {
    let controller: EditorController
    func makeUIViewController(context: Context) -> EditorController { controller }
    func updateUIViewController(_ controller: EditorController, context: Context) {}
}

// The editor and model are bundled locally. Only the main document can request exports.
final class EditorController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let page = Bundle.main.url(forResource: "TabTape", withExtension: "html")!
    private var web: WKWebView!
    private var pending: URL?
    private var ready = false

    override func viewDidLoad() {
        super.viewDidLoad()
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "tabExport")
        web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        view = web
        web.loadFileURL(page, allowingReadAccessTo: page)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == page ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        if let url = pending { pending = nil; open(url) }
    }

    func open(_ url: URL) {
        guard url.isFileURL, UTType(filenameExtension: url.pathExtension)?.conforms(to: .audio) == true
        else { return }
        guard ready else { pending = url; return }
        Task {
            do {
                let encoded = try await Task.detached(priority: .userInitiated) {
                    let granted = url.startAccessingSecurityScopedResource()
                    defer { if granted { url.stopAccessingSecurityScopedResource() } }
                    let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                    guard size <= 32 * 1024 * 1024 else { throw CocoaError(.fileReadTooLarge) }
                    return try Data(contentsOf: url).base64EncodedString()
                }.value
                _ = try await web.callAsyncJavaScript("window.openAudio(name, encoded)",
                    arguments: ["name": url.lastPathComponent, "encoded": encoded],
                    in: nil, contentWorld: .page)
            } catch {
                alert("Try Import audio inside Tab Tape. Files opened from other apps must be under 32 MB.")
            }
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, web.url == page,
              let body = message.body as? [String: String], let ext = body["ext"] else { return }
        if ext == "print" {
            let printer = UIPrintInteractionController.shared
            printer.printFormatter = web.viewPrintFormatter()
            printer.present(animated: true)
            return
        }
        guard ["txt", "mid"].contains(ext), let base64 = body["data"],
              let data = Data(base64Encoded: base64) else { return }
        let title = (body["title"] ?? "").filter { $0.isLetter || $0.isNumber || " -_".contains($0) }
        let name = title.isEmpty ? "Tab" : String(title.prefix(48))
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let file = folder.appendingPathComponent(name).appendingPathExtension(ext)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
            try data.write(to: file, options: .atomic)
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = view
            share.completionWithItemsHandler = { _, _, _, _ in
                try? FileManager.default.removeItem(at: folder)
            }
            present(share, animated: true)
        } catch {
            alert("Unable to prepare the tab for sharing. Check available storage and try again.")
        }
    }

    private func alert(_ text: String) {
        let alert = UIAlertController(title: "Tab Tape", message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}
