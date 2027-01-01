import AVFoundation
import Capacitor
import Foundation
import Security
import UIKit
import os

/// What the shared screens cannot do from a web page. It carries the name that the shared code in mobile/src/device asks for.
@objc(PhonePlugin)
public class PhonePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhonePlugin"
    public let jsName = "Ledgerly"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getSecret", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSecret", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeSecret", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pay", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ready", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkAsked", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkAnswer", returnType: CAPPluginReturnPromise)
    ]

    public override func load() {
        // The Keychain outlives the app. Someone who installs it again starts signed out.
        if !UserDefaults.standard.bool(forKey: "installed") {
            Vault.clear()
            UserDefaults.standard.set(true, forKey: "installed")
        }
    }

    @objc func getSecret(_ call: CAPPluginCall) {
        let (status, value) = Vault.get(call.getString("key") ?? "")
        switch status {
        case errSecSuccess: call.resolve(["value": value ?? ""])
        case errSecItemNotFound: call.resolve([:])
        default: fail(call, status)
        }
    }

    @objc func setSecret(_ call: CAPPluginCall) {
        let status = Vault.set(call.getString("key") ?? "", call.getString("value") ?? "")
        if status == errSecSuccess { call.resolve() } else { fail(call, status) }
    }

    @objc func removeSecret(_ call: CAPPluginCall) {
        Vault.remove(call.getString("key") ?? "")
        call.resolve()
    }

    private func fail(_ call: CAPPluginCall, _ status: OSStatus) {
        Logger(subsystem: "com.example.semippom", category: "vault").error("Keychain \(status, privacy: .public)")
        call.reject("The iPhone's safe storage did not work. Restart the iPhone and try again.", String(status))
    }

    /// Shows the camera and answers with the text of the first QR code, or with nothing if the person closes it.
    @objc func scan(_ call: CAPPluginCall) {
        AVCaptureDevice.requestAccess(for: .video) { allowed in
            DispatchQueue.main.async {
                guard allowed else {
                    call.reject("The camera is off for Semippom. Turn it on in the iPhone Settings app, under Apps, Semippom.")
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

    /// Opens Google Pay with the details filled in. It never reports back, so the page asks the person how it ended.
    @objc func pay(_ call: CAPPluginCall) {
        guard let query = call.getString("query"), let url = URL(string: "gpay://upi/pay?" + query) else {
            call.reject("This code could not be opened. Try scanning it in Google Pay.")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve() } else { call.reject("Google Pay did not open. Check that it is installed, then try again.") }
            }
        }
    }

    /// The page now shows its own copy of the splash, so the launch picture can go.
    /// The web view starts in the splash colour. Afterwards it takes the app's background, which shows behind the keyboard.
    @objc func ready(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let hex = call.getString("color"), let color = UIColor.capacitor.color(fromHex: hex) {
                self.bridge?.webView?.backgroundColor = color
                self.bridge?.webView?.scrollView.backgroundColor = color
            }
            (self.bridge?.viewController as? PhoneViewController)?.hideLaunchPicture()
            call.resolve()
        }
    }

    /// Which part of the check in src/device/check.js a debug build was started for: launch with -check first. A released app has none.
    @objc func checkAsked(_ call: CAPPluginCall) {
        var part = ""
        #if DEBUG
        part = UserDefaults.standard.string(forKey: "check") ?? ""
        #endif
        call.resolve(["part": part])
    }

    @objc func checkAnswer(_ call: CAPPluginCall) {
        #if DEBUG
        if let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first {
            try? (call.getString("text") ?? "").write(to: folder.appendingPathComponent("check.txt"), atomically: true, encoding: .utf8)
        }
        #endif
        call.resolve()
    }
}

/// Keeps the sign-in in the Keychain of this iPhone. It is readable after the first unlock and is not copied to other devices or backups.
enum Vault {
    private static let service = "com.example.semippom.sign-in"
    private static func query(_ key: String?) -> [String: Any] {
        var item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        if let key { item[kSecAttrAccount as String] = key }
        return item
    }

    static func get(_ key: String) -> (OSStatus, String?) {
        var item = query(key)
        item[kSecReturnData as String] = true
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item as CFDictionary, &found)
        return (status, (found as? Data).flatMap { String(data: $0, encoding: .utf8) })
    }

    static func set(_ key: String, _ value: String) -> OSStatus {
        let data = Data(value.utf8)
        let status = SecItemUpdate(query(key) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        guard status == errSecItemNotFound else { return status }
        var item = query(key)
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(item as CFDictionary, nil)
    }

    static func remove(_ key: String) { SecItemDelete(query(key) as CFDictionary) }
    static func clear() { SecItemDelete(query(nil) as CFDictionary) }
}
