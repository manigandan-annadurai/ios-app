import SwiftUI
import UIKit
import Capacitor

class LedgerlyViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LedgerlyPlugin())
    }

    private var launchPicture: UIView?

    // The web view is blank until its page loads. The launch screen stays on top so nothing blinks.
    override func viewDidLoad() {
        super.viewDidLoad()
        guard let picture = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController()?.view else { return }
        picture.frame = view.bounds
        picture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(picture)
        launchPicture = picture
    }

    #if DEBUG
    // Lets a simulator, which has no camera, show the scanner: launch with -showScanner YES.
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if UserDefaults.standard.bool(forKey: "showScanner"), presentedViewController == nil { present(ScannerController { _ in }, animated: false) }
    }
    #endif

    func hideLaunchPicture() {
        launchPicture?.removeFromSuperview()
        launchPicture = nil
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        LedgerlyViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
