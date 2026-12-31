// GlassomUI 4.3.0 Dew style for SwiftUI. GlassomUI.swift, GlassomScene.swift and GlassomSwiftUIKit.swift
// come here when the style is GlassomStyle.dew.
import SwiftUI

/// What the opacity means for Dew: 0% is clear glass and 50% regular glass. Beyond that the pane turns into its
/// own color, and hides the backdrop at 100%.
struct GlassomDewMaterial {
    let mist: Double
    let solid: Double
    let night: Bool
    let frost: Float

    init(opacityPercent: Double, frostLevel: Float, night: Bool, highContrast: Bool) {
        let veil = min(100, max(0, opacityPercent)) / 100, top = frostLevel >= 0.9
        mist = highContrast || top ? 1 : min(1, 2 * veil)
        solid = max(2 * veil - 1, highContrast ? 0.72 : top ? 0.3 : 0)
        frost = min(1, max(0, frostLevel))
        self.night = night
    }

    /// mist, solid, night and frost, in the order of the shaders.
    var arguments: [Shader.Argument] { [.float(mist), .float(solid), .float(night ? 1.0 : 0.0), .float(frost)] }

    static func wall(night: Bool) -> Color {
        night ? Color(red: 0.105, green: 0.110, blue: 0.125) : Color(red: 0.955, green: 0.960, blue: 0.975)
    }
    /// The chosen tab at rest, a shade on the glass below it.
    static func selection(night: Bool) -> Color { .black.opacity(night ? 0.29 : 0.13) }
}

/// Dew on any layer, through `glassomUI(in:style:)`. It blurs in the shader, at about twice the cost of Prism.
/// `glassomPane` inside a GlassomBackdrop costs less than Prism.
@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewSurface: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.displayScale) private var displayScale
    @Environment(\.colorSchemeContrast) private var contrast
    let rect: CGRect
    let corner: CGFloat
    let opacityPercent: Double
    let role: GlassomRole
    let night: Bool
    let frostLevel: Float
    let tintColor: Color
    let tintAlpha: Float

    func body(content: Content) -> some View {
        switch role {
        case .selection:
            // Use `.knob` while it moves.
            content.overlay(alignment: .topLeading) { shape(GlassomDewMaterial.selection(night: night)) }
        case .knob:
            content.modifier(GlassomDewLens(rect: rect, corner: corner, lift: reduceTransparency ? 0 : 1, night: night))
        case .pane, .dock:
            if reduceTransparency {
                content.overlay(alignment: .topLeading) { shape(tintAlpha > 0.35 ? tintColor : GlassomDewMaterial.wall(night: night)) }
            } else {
                content
                    .layerEffect(shader, maxSampleOffset: CGSize(width: 104, height: 104))
                    // Without the clip every further pane asks for a 104pt larger layer, until none can be drawn.
                    .clipped()
            }
        }
    }

    private func shape(_ fill: Color) -> some View {
        RoundedRectangle(cornerRadius: corner, style: .circular)
            .fill(fill)
            .frame(width: rect.width, height: rect.height)
            .offset(x: rect.minX, y: rect.minY)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    private var shader: Shader {
        let material = GlassomDewMaterial(opacityPercent: opacityPercent, frostLevel: frostLevel, night: night,
                                          highContrast: contrast == .increased)
        let tint = tintColor.resolve(in: EnvironmentValues())
        let pane: [Shader.Argument] = [.boundingRect, .float4(rect.minX, rect.minY, rect.width, rect.height), .float(corner)]
        return Shader(function: ShaderFunction(library: .default, name: "glassomDew"), arguments: pane + material.arguments + [
            .float4(tint.red, tint.green, tint.blue, min(1, max(0, tintAlpha))), .float(displayScale),
        ])
    }
}

// MARK: - Controls

/// Clear glass that bends everything drawn below it. `lift` 0 is a plain white shape.
@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewLens: ViewModifier {
    @Environment(\.displayScale) private var displayScale
    let rect: CGRect
    let corner: CGFloat
    let lift: Double
    let night: Bool

    func body(content: Content) -> some View {
        // SwiftUI draws no further than this from the content. The shadow reaches further than the refraction.
        let side = min(rect.width, rect.height), reach = max(0.65 * side, 0.5 * side + 14) + 4
        content
            // Flatten first. SwiftUI may otherwise run the effect once per label and lay the results over each other.
            .compositingGroup()
            .layerEffect(
                ShaderLibrary.glassomDewLens(
                    .boundingRect, .float4(rect.minX, rect.minY, rect.width, rect.height), .float(corner),
                    .float(lift), .float(night ? 1.0 : 0.0), .float(displayScale)),
                maxSampleOffset: CGSize(width: reach, height: reach),
                isEnabled: lift > 0)
            .overlay(alignment: .topLeading) {
                if lift <= 0 {
                    RoundedRectangle(cornerRadius: corner, style: .circular)
                        .fill(.white)
                        .shadow(color: .black.opacity(0.115), radius: 4.5, y: 1)
                        .frame(width: rect.width, height: rect.height)
                        .offset(x: rect.minX, y: rect.minY)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
    }
}

/// 37x24pt at rest, 58x36.5pt while held.
@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewThumb: ViewModifier, Animatable {
    var x: CGFloat
    let y: CGFloat
    var lift: Double
    let night: Bool

    nonisolated var animatableData: AnimatablePair<CGFloat, Double> {
        get { AnimatablePair(x, lift) }
        set { (x, lift) = (newValue.first, newValue.second) }
    }

    func body(content: Content) -> some View {
        let up = min(1, max(0, lift)), width = 37 + 21 * up, height = 24 + 12.5 * up
        content.modifier(GlassomDewLens(rect: CGRect(x: x - width / 2, y: y - height / 2, width: width, height: height),
                                        corner: height / 2, lift: up, night: night))
    }
}

@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewSlider: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    let rect: CGRect
    let value: CGFloat
    let accent: Color
    let night: Bool
    let lift: Double

    func body(content: Content) -> some View {
        // The center of the thumb travels exactly as Prism's does, so one drag handler serves both styles.
        let inset = min(24, rect.width / 2)
        let x = rect.minX + inset + (rect.width - 2 * inset) * min(1, max(0, value))
        let start = rect.minX + inset - 18.5
        content
            .overlay(alignment: .topLeading) {
                ZStack(alignment: .leading) {
                    Capsule().fill(night ? .white.opacity(0.09) : .black.opacity(0.1))
                    Capsule().fill(accent).frame(width: x - start)
                }
                .frame(width: rect.width - 2 * inset + 37, height: 6)
                .offset(x: start, y: rect.midY - 3)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
            .modifier(GlassomDewThumb(x: x, y: rect.midY, lift: reduceTransparency ? 0 : lift, night: night))
    }
}

@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewSwitch: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    let rect: CGRect
    let progress: CGFloat
    let accent: Color
    let night: Bool
    let lift: Double

    func body(content: Content) -> some View {
        let on = min(1, max(0, progress))
        content
            .overlay(alignment: .topLeading) {
                GlassomDewTrack(on: on, accent: accent, night: night)
                    .offset(x: rect.midX - 31.5, y: rect.midY - 14)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            .modifier(GlassomDewThumb(x: rect.midX + 22 * (on - 0.5), y: rect.midY, lift: reduceTransparency ? 0 : lift, night: night))
    }
}

/// 63x28pt.
@available(iOS 17.0, macOS 14.0, tvOS 17.0, visionOS 1.0, *)
struct GlassomDewTrack: View {
    let on: CGFloat
    let accent: Color
    let night: Bool

    var body: some View {
        // On glass the system's track is 30% darker than the pane by day and 20% lighter by night, whatever lies behind.
        // A plain fill cannot do quite that. These two come closest.
        let off = night ? Color.white.opacity(0.32) : Color.black.opacity(0.37)
        ZStack {
            Capsule().fill(off).opacity(1 - on)
            Capsule().fill(accent.opacity(on))
        }
        .frame(width: 63, height: 28)
    }
}
