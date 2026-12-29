import Foundation
import Security

/// The few words the widget shows. Nothing else leaves the app.
struct WidgetFigures: Codable, Equatable {
    var title: String
    var amount: String
    var note: String
    /// The first day (yyyy-MM-dd) on which the figure no longer holds.
    var expires: String?
}

/// Passes the figures from the app to the widget. Tools that install the app with a free Apple ID can rename or drop
/// the shared folder, so its real name is read from the signing profile and a shared keychain entry is the second route.
enum WidgetStore {
    private static let defaultGroup = "group.com.example.ledgerly"
    private static let file = "widget.json"
    private static let service = "ledgerly.widget"

    private static let entitlements: [String: Any] = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let data = try? Data(contentsOf: url),
              let start = data.range(of: Data("<?xml".utf8)), let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
              let plist = try? PropertyListSerialization.propertyList(from: data.subdata(in: start.lowerBound..<end.upperBound), format: nil) as? [String: Any]
        else { return [:] }
        return plist["Entitlements"] as? [String: Any] ?? [:]
    }()

    private static var folders: [URL] {
        let listed = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] ?? [])
            + (entitlements["com.apple.security.application-groups"] as? [String] ?? [])
        return (listed + [defaultGroup]).compactMap { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) }
    }

    private static var keychainGroups: [String] {
        (entitlements["keychain-access-groups"] as? [String] ?? []).map { $0.hasSuffix("*") ? String($0.dropLast()) + "ledgerly.shared" : $0 }
    }

    private static func query(_ group: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: "figures", kSecAttrAccessGroup as String: group]
    }

    static func save(_ figures: WidgetFigures) {
        guard let data = try? JSONEncoder().encode(figures) else { return }
        clear()
        for folder in folders { try? data.write(to: folder.appendingPathComponent(file), options: .atomic) }
        for group in keychainGroups {
            var item = query(group)
            item[kSecValueData as String] = data
            item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(item as CFDictionary, nil)
        }
    }

    static func load() -> WidgetFigures? {
        for folder in folders {
            if let data = try? Data(contentsOf: folder.appendingPathComponent(file)), let figures = try? JSONDecoder().decode(WidgetFigures.self, from: data) { return figures }
        }
        for group in keychainGroups {
            var item = query(group)
            item[kSecReturnData as String] = true
            var found: CFTypeRef?
            if SecItemCopyMatching(item as CFDictionary, &found) == errSecSuccess, let data = found as? Data, let figures = try? JSONDecoder().decode(WidgetFigures.self, from: data) { return figures }
        }
        return nil
    }

    static func clear() {
        for folder in folders { try? FileManager.default.removeItem(at: folder.appendingPathComponent(file)) }
        for group in keychainGroups { SecItemDelete(query(group) as CFDictionary) }
    }
}
