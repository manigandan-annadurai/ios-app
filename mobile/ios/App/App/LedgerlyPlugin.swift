import Capacitor
import Foundation
import WidgetKit

/// What the shared screens cannot do from a web page: the app lock, small settings and the Home Screen widget.
@objc(LedgerlyPlugin)
public class LedgerlyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LedgerlyPlugin"
    public let jsName = "Ledgerly"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setLock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reset", returnType: CAPPluginReturnPromise)
    ]
    private static let preferencesKey = "preferences"

    @objc func getState(_ call: CAPPluginCall) {
        call.resolve([
            "lockOn": AppLock.shared.isOn,
            "lockMethod": AppLock.method() ?? "",
            "preferences": UserDefaults.standard.string(forKey: Self.preferencesKey) ?? "{}"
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
            AppLock.confirm(reason: on ? "Turn on the lock for Ledgerly." : "Turn off the lock for Ledgerly.") { passed in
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

    @objc func reset(_ call: CAPPluginCall) {
        UserDefaults.standard.removeObject(forKey: Self.preferencesKey)
        WidgetStore.clear()
        WidgetCenter.shared.reloadAllTimelines()
        DispatchQueue.main.async {
            AppLock.shared.set(false)
            call.resolve()
        }
    }
}
