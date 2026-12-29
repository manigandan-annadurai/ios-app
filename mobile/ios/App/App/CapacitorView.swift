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
