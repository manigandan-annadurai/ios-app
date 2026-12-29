import LocalAuthentication
import OSLog
import SwiftUI
import UIKit

/// Covers the whole app until the person passes Face ID, Touch ID or the iPhone passcode.
/// It lives in its own window above everything, so sheets, the keyboard and the app switcher picture are covered too.
final class AppLock: NSObject {
    static let shared = AppLock()
    private static let key = "appLock"
    private static let log = Logger(subsystem: "com.example.ledgerly", category: "lock")

    private var window: UIWindow?
    private var locked = false
    private var asking = false
    private var shouldAsk = false
    private var retries = 0
    private var opened = false
    private var waiting: [() -> Void] = []

    var isOn: Bool { UserDefaults.standard.bool(forKey: Self.key) }

    func start() {
        locked = isOn
        shouldAsk = isOn
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(sceneWillCover(_:)), name: UIScene.willConnectNotification, object: nil)
        center.addObserver(self, selector: #selector(sceneWillCover(_:)), name: UIScene.willDeactivateNotification, object: nil)
        center.addObserver(self, selector: #selector(sceneDidLeave), name: UIScene.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(sceneDidActivate(_:)), name: UIScene.didActivateNotification, object: nil)
        center.addObserver(self, selector: #selector(sceneDidDisconnect), name: UIScene.didDisconnectNotification, object: nil)
    }

    func set(_ on: Bool) {
        UserDefaults.standard.set(on, forKey: Self.key)
        if !on { locked = false; uncover(); tellWaiting() }
    }

    /// Runs at once when nothing is locked. The page waits for this, so its opening animation is not played behind the lock.
    func whenUnlocked(_ done: @escaping () -> Void) {
        waiting.append(done)
        if !locked { tellWaiting() }
    }

    /// iOS keeps its Face ID box on screen for a moment after the answer, and the app only becomes active when it is gone.
    /// Waiting for that keeps the box from covering the animation. After two seconds it goes on anyway.
    private func tellWaiting(tries: Int = 0) {
        guard !waiting.isEmpty, !locked else { return }
        if UIApplication.shared.applicationState != .active, tries < 20 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.tellWaiting(tries: tries + 1) }
            return
        }
        opened = true
        let list = waiting
        waiting = []
        list.forEach { $0() }
    }

    /// "Face ID", "Touch ID" or "passcode". Nil when the iPhone has no passcode, because then nothing can be locked.
    static func method() -> String? {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return nil }
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else { return "passcode" }
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        default: return "passcode"
        }
    }

    static func confirm(reason: String, done: @escaping (_ passed: Bool, _ refused: Bool) -> Void) {
        let context = LAContext()
        var problem: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &problem) else {
            // Without a passcode the iPhone cannot check anyone. Staying locked would lose the data for good.
            log.notice("cannot ask, code \(problem?.code ?? 0, privacy: .public)")
            done(problem?.code == LAError.Code.passcodeNotSet.rawValue, false)
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { passed, error in
            DispatchQueue.main.async {
                // The request ends if its context is released, so it is kept until the answer.
                withExtendedLifetime(context) {
                    let code = (error as NSError?)?.code ?? 0
                    log.notice("answered \(passed, privacy: .public), code \(code, privacy: .public)")
                    // These come from the person. Any other failure means iOS could not show or finish the question.
                    let choices: [LAError.Code] = [.userCancel, .userFallback, .authenticationFailed, .biometryLockout]
                    done(passed, choices.contains { $0.rawValue == code })
                }
            }
        }
    }

    func ask() {
        guard locked, !asking else { return }
        asking = true
        Self.log.notice("asking")
        shouldAsk = false
        Self.confirm(reason: "Unlock MG Wallet to see your money.") { passed, refused in
            self.asking = false
            guard passed else {
                // iOS can drop the question while the app is still opening, so ask again. The Unlock button always works too.
                if !refused, self.retries < 5 {
                    self.retries += 1
                    self.shouldAsk = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                        if UIApplication.shared.applicationState == .active, self.shouldAsk { self.ask() }
                    }
                }
                return
            }
            self.retries = 0
            self.locked = false
            self.uncover()
            self.tellWaiting()
        }
    }

    @objc private func sceneWillCover(_ note: Notification) {
        guard isOn, window == nil, let scene = note.object as? UIWindowScene else { return }
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        let cover = UIWindow(windowScene: scene)
        cover.windowLevel = .alert + 1
        cover.rootViewController = UIHostingController(rootView: LockView(drawn: opened) { AppLock.shared.ask() })
        cover.isHidden = false
        window = cover
    }

    @objc private func sceneDidLeave() {
        guard isOn else { return }
        locked = true
        shouldAsk = true
        retries = 0
    }

    @objc private func sceneDidActivate(_ note: Notification) {
        if !locked { uncover() } else if shouldAsk { ask() }
    }

    @objc private func sceneDidDisconnect() { window = nil }

    private func uncover() {
        guard let old = window else { return }
        window = nil
        old.isUserInteractionEnabled = false
        UIView.animate(withDuration: 0.25, animations: { old.alpha = 0 }, completion: { _ in old.isHidden = true })
    }
}

/// One part of the ring in the mark, on a 1024 square. The first part starts with the bar of the G.
private struct RingPart: Shape {
    let from: Double
    let to: Double
    var bar = false

    func path(in rect: CGRect) -> Path {
        let scale = rect.width / 1024
        var path = Path()
        if bar { path.move(to: CGPoint(x: 640 * scale, y: 512 * scale)) }
        path.addArc(center: CGPoint(x: 512 * scale, y: 512 * scale), radius: 338 * scale, startAngle: .radians(from), endAngle: .radians(to), clockwise: false)
        return path
    }
}

private struct LockView: View {
    /// At the start only the faint track shows, and the page draws the ring after the unlock. Later the ring is complete.
    let drawn: Bool
    let unlock: () -> Void

    private let mint = Color(red: 197 / 255, green: 244 / 255, blue: 216 / 255)

    private func part(_ shape: RingPart, _ red: Double, _ green: Double, _ blue: Double) -> some View {
        shape.stroke(Color(red: red / 255, green: green / 255, blue: blue / 255), style: StrokeStyle(lineWidth: 88 * 200 / 1024, lineCap: .butt, lineJoin: .miter))
    }

    // The launch screen's page and artwork at the same positions, so opening a locked app does not jump.
    var body: some View {
        GeometryReader { page in
            let middle = page.size.height / 2
            ZStack(alignment: .topLeading) {
                Image("LaunchBack").resizable().frame(width: page.size.width, height: page.size.height).accessibilityHidden(true)
                ZStack {
                    part(RingPart(from: 0, to: 1.75, bar: true), 197, 244, 216)
                    part(RingPart(from: 1.87, to: 3.35), 242, 193, 78)
                    part(RingPart(from: 3.47, to: 5.42), 255, 156, 136)
                }
                .opacity(drawn ? 1 : 0).frame(width: 200, height: 200).offset(x: page.size.width / 2 - 100, y: middle - 190).accessibilityHidden(true)
                Image("LaunchArt").offset(x: page.size.width / 2 - 150, y: middle - 190).accessibilityLabel("MG Wallet is locked")
                Button(action: unlock) {
                    Label("Unlock", systemImage: "lock.fill").font(.headline).frame(maxWidth: 420).padding(.vertical, 16)
                        .background(mint, in: RoundedRectangle(cornerRadius: 14))
                        .foregroundColor(Color(red: 13 / 255, green: 42 / 255, blue: 36 / 255))
                }
                .padding(.horizontal, 44)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                .padding(.bottom, 64)
            }
        }
        .ignoresSafeArea()
        .accessibilityAddTraits(.isModal)
    }
}
