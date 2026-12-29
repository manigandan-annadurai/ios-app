import AVFoundation
import UIKit

/// A full-screen camera that reads one QR code and closes. Pictures are never kept.
final class ScannerController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let done: (String?) -> Void
    private var finished = false
    private let session = AVCaptureSession()
    private let work = DispatchQueue(label: "scanner")
    private let preview = AVCaptureVideoPreviewLayer()
    private let shade = CAShapeLayer()
    private let frameLine = CAShapeLayer()
    private let message = UILabel()
    private let light = UIButton(type: .system)
    private let camera = AVCaptureDevice.default(for: .video)

    init(done: @escaping (String?) -> Void) {
        self.done = done
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("Not used") }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        preview.session = session
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        shade.fillRule = .evenOdd
        shade.fillColor = UIColor.black.withAlphaComponent(0.55).cgColor
        view.layer.addSublayer(shade)
        frameLine.fillColor = nil
        frameLine.strokeColor = UIColor(red: 197 / 255, green: 244 / 255, blue: 216 / 255, alpha: 1).cgColor
        frameLine.lineWidth = 4
        view.layer.addSublayer(frameLine)

        message.text = "Point the camera at a UPI QR code"
        message.font = .preferredFont(forTextStyle: .headline)
        message.adjustsFontForContentSizeCategory = true
        message.textColor = .white
        message.textAlignment = .center
        message.numberOfLines = 0
        let close = UIButton(type: .system)
        style(close, symbol: "xmark", label: "Close")
        close.addAction(UIAction { [weak self] _ in self?.finish(nil) }, for: .touchUpInside)
        style(light, symbol: "flashlight.off.fill", label: "Turn on the light")
        light.isHidden = camera?.hasTorch != true
        light.addAction(UIAction { [weak self] _ in self?.toggleLight() }, for: .touchUpInside)
        for item in [message, close, light] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            close.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            close.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
            light.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            light.topAnchor.constraint(equalTo: close.topAnchor),
            message.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 32),
            message.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -32),
            message.topAnchor.constraint(equalTo: view.centerYAnchor, constant: 160)
        ])
        work.async { [weak self] in self?.startCamera() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview.frame = view.bounds
        let side = min(260, view.bounds.width - 80)
        let hole = UIBezierPath(roundedRect: CGRect(x: view.bounds.midX - side / 2, y: view.bounds.midY - side / 2, width: side, height: side), cornerRadius: 24)
        frameLine.path = hole.cgPath
        let page = UIBezierPath(rect: view.bounds)
        page.append(hole)
        shade.path = page.cgPath
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        let session = session
        work.async { session.stopRunning() }
    }

    private func style(_ button: UIButton, symbol: String, label: String) {
        var look = UIButton.Configuration.filled()
        look.image = UIImage(systemName: symbol)
        look.baseBackgroundColor = UIColor.black.withAlphaComponent(0.6)
        look.baseForegroundColor = .white
        look.cornerStyle = .capsule
        look.contentInsets = NSDirectionalEdgeInsets(top: 14, leading: 14, bottom: 14, trailing: 14)
        button.configuration = look
        button.accessibilityLabel = label
    }

    private func startCamera() {
        guard let camera, let input = try? AVCaptureDeviceInput(device: camera), session.canAddInput(input) else { return showNoCamera() }
        let output = AVCaptureMetadataOutput()
        session.beginConfiguration()
        session.addInput(input)
        guard session.canAddOutput(output) else { session.commitConfiguration(); return showNoCamera() }
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        guard output.availableMetadataObjectTypes.contains(.qr) else { session.commitConfiguration(); return showNoCamera() }
        output.metadataObjectTypes = [.qr]
        session.commitConfiguration()
        session.startRunning()
    }

    private func showNoCamera() {
        DispatchQueue.main.async { self.message.text = "The camera could not start. Close this and try again." }
    }

    private func toggleLight() {
        guard let camera, (try? camera.lockForConfiguration()) != nil else { return }
        let on = camera.torchMode != .on
        if camera.isTorchModeSupported(on ? .on : .off) { camera.torchMode = on ? .on : .off }
        camera.unlockForConfiguration()
        style(light, symbol: on ? "flashlight.on.fill" : "flashlight.off.fill", label: on ? "Turn off the light" : "Turn on the light")
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard let text = objects.lazy.compactMap({ ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }).first else { return }
        if !finished { UINotificationFeedbackGenerator().notificationOccurred(.success) }
        finish(text)
    }

    private func finish(_ text: String?) {
        guard !finished else { return }
        finished = true
        dismiss(animated: true) { self.done(text) }
    }
}
