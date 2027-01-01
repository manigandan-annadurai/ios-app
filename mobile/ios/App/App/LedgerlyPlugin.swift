import AVFoundation
import Capacitor
import Foundation
import UIKit
import WidgetKit

/// What the shared screens cannot do from a web page: the app lock, small settings, the code scanner, opening Google Pay and the Home Screen widget.
@objc(LedgerlyPlugin)
public class LedgerlyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LedgerlyPlugin"
    public let jsName = "Ledgerly"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setLock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pay", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearPayment", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ready", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlocked", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reset", returnType: CAPPluginReturnPromise)
    ]
    private static let preferencesKey = "preferences"
    private static let paymentKey = "payment"

    @objc func getState(_ call: CAPPluginCall) {
        var checkBackup = false
        #if DEBUG
        checkBackup = UserDefaults.standard.bool(forKey: "checkBackup") // launch with -checkBackup YES
        #endif
        call.resolve([
            "checkBackup": checkBackup,
            "lockOn": AppLock.shared.isOn,
            "lockMethod": AppLock.method() ?? "",
            "preferences": UserDefaults.standard.string(forKey: Self.preferencesKey) ?? "{}",
            "payment": UserDefaults.standard.string(forKey: Self.paymentKey) ?? ""
        ])
    }

    @objc func setPreferences(_ call: CAPPluginCall) {
        UserDefaults.standard.set(call.getString("value") ?? "{}", forKey: Self.preferencesKey)
        call.resolve()
    }

    /// Turning the lock on or off always asks first, so nobody else can change it.
    @objc func setLock(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            guard !on || AppLock.method() != nil else {
                call.reject("Set a passcode on this iPhone first. You can do that in the Settings app.")
                return
            }
            AppLock.confirm(reason: on ? "Turn on the lock for MG Wallet." : "Turn off the lock for MG Wallet.") { passed, _ in
                if passed { AppLock.shared.set(on) }
                call.resolve(["lockOn": AppLock.shared.isOn])
            }
        }
    }

    @objc func updateWidget(_ call: CAPPluginCall) {
        let figures = WidgetFigures(
            title: call.getString("title") ?? "", amount: call.getString("amount") ?? "",
            note: call.getString("note") ?? "", expires: call.getString("expires")
        )
        if figures != WidgetStore.load() {
            WidgetStore.save(figures)
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }

    /// Shows the camera and answers with the text of the first QR code, or with nothing if the person closes it.
    @objc func scan(_ call: CAPPluginCall) {
        AVCaptureDevice.requestAccess(for: .video) { allowed in
            DispatchQueue.main.async {
                guard allowed else {
                    call.reject("The camera is off for MG Wallet. Turn it on in the iPhone Settings app, under Apps, MG Wallet.")
                    return
                }
                guard AVCaptureDevice.default(for: .video) != nil, let page = self.bridge?.viewController else {
                    call.reject("The camera is not available on this device.")
                    return
                }
                let scanner = ScannerController { text in
                    if let text { call.resolve(["text": text]) } else { call.resolve(["cancelled": true]) }
                }
                page.present(scanner, animated: true)
            }
        }
    }

    /// Opens Google Pay with the details filled in, or with only the UPI ID copied when the person pays there as usual.
    /// It never reports back, so the payment is kept until the person says how it ended.
    @objc func pay(_ call: CAPPluginCall) {
        let copied = call.getString("copy")
        guard let payment = call.getString("payment"), let url = URL(string: copied == nil ? "gpay://upi/pay?" + (call.getString("query") ?? "") : "gpay://"), copied != nil || call.getString("query") != nil else {
            call.reject("This code could not be opened. Try scanning it in Google Pay.")
            return
        }
        DispatchQueue.main.async {
            UserDefaults.standard.set(payment, forKey: Self.paymentKey)
            // The copied UPI ID stays on this iPhone and is gone after ten minutes.
            if let copied { UIPasteboard.general.setItems([["public.utf8-plain-text": copied]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(600)]) }
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve(); return }
                UserDefaults.standard.removeObject(forKey: Self.paymentKey)
                call.reject("Google Pay did not open. Check that it is installed, then try again.")
            }
        }
    }

    @objc func clearPayment(_ call: CAPPluginCall) {
        UserDefaults.standard.removeObject(forKey: Self.paymentKey)
        call.resolve()
    }

    /// The page now shows its own copy of the splash, so the launch picture can go.
    /// The web view starts in the splash colour. Afterwards it takes the app's background, which shows behind the keyboard.
    @objc func ready(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let hex = call.getString("color"), let color = UIColor.capacitor.color(fromHex: hex) {
                self.bridge?.webView?.backgroundColor = color
                self.bridge?.webView?.scrollView.backgroundColor = color
            }
            (self.bridge?.viewController as? LedgerlyViewController)?.hideLaunchPicture()
            call.resolve()
        }
    }

    /// Answers when the lock is open, or at once without one.
    @objc func unlocked(_ call: CAPPluginCall) {
        DispatchQueue.main.async { AppLock.shared.whenUnlocked { call.resolve() } }
    }

    @objc func reset(_ call: CAPPluginCall) {
        UserDefaults.standard.removeObject(forKey: Self.preferencesKey)
        UserDefaults.standard.removeObject(forKey: Self.paymentKey)
        WidgetStore.clear()
        WidgetCenter.shared.reloadAllTimelines()
        DispatchQueue.main.async {
            AppLock.shared.set(false)
            call.resolve()
        }
    }
}
