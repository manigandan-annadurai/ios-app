import SwiftUI
import WidgetKit

struct FiguresEntry: TimelineEntry {
    let date: Date
    let figures: WidgetFigures?
}

struct FiguresProvider: TimelineProvider {
    func placeholder(in context: Context) -> FiguresEntry {
        FiguresEntry(date: Date(), figures: WidgetFigures(title: "Available until payday", amount: "₹12,500", note: "Payday Fri, 1 Jan", expires: nil))
    }

    func getSnapshot(in context: Context, completion: @escaping (FiguresEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : FiguresEntry(date: Date(), figures: WidgetStore.load()))
    }

    // The app refreshes the widget after every change. Midnight only matters for a figure that runs out.
    func getTimeline(in context: Context, completion: @escaping (Timeline<FiguresEntry>) -> Void) {
        let now = Date()
        let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
        let figures = WidgetStore.load()
        completion(Timeline(entries: [FiguresEntry(date: now, figures: figures), FiguresEntry(date: midnight, figures: figures)], policy: .atEnd))
    }
}

struct FiguresView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FiguresEntry
    private let mint = Color(red: 197 / 255, green: 244 / 255, blue: 216 / 255)

    private var expired: Bool {
        guard let expires = entry.figures?.expires else { return false }
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        return format.string(from: entry.date) >= expires
    }

    var body: some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 4) {
                Text(entry.figures?.title ?? "Semippom").font(.caption.weight(.semibold)).foregroundColor(mint)
                Spacer(minLength: 0)
                if let figures = entry.figures, !expired {
                    Text(figures.amount).font(.title.bold()).minimumScaleFactor(0.5).lineLimit(1).privacySensitive()
                    Text(figures.note).font(.caption).opacity(0.8).lineLimit(2)
                } else {
                    Text(expired ? "Open Semippom to update this" : "Open Semippom and sign in to fill this in").font(.subheadline.weight(.semibold))
                    if !expired { Text("If this stays, this install cannot share data with widgets.").font(.caption2).opacity(0.8) }
                }
            }
            Spacer(minLength: 0)
            if family == .systemMedium {
                Link(destination: URL(string: "semippom://add")!) {
                    Label("Add", systemImage: "plus").font(.subheadline.bold()).padding(.horizontal, 14).padding(.vertical, 10)
                        .background(mint, in: RoundedRectangle(cornerRadius: 12)).foregroundColor(Color(red: 13 / 255, green: 42 / 255, blue: 36 / 255))
                }
            }
        }
        .foregroundColor(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .modifier(WidgetBackground())
    }
}

/// iOS 17 supplies the margins and asks for the background separately. iOS 16 needs both drawn here.
struct WidgetBackground: ViewModifier {
    private let green = Color(red: 16 / 255, green: 72 / 255, blue: 61 / 255)

    func body(content: Content) -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            content.containerBackground(green, for: .widget)
        } else {
            content.padding().background(green)
        }
    }
}

@main
struct SemippomWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Available", provider: FiguresProvider()) { FiguresView(entry: $0) }
            .configurationDisplayName("Available until payday")
            .description("What you can still spend after bills, goals and card payments.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
