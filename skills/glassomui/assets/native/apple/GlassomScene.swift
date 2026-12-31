// GlassomUI 4.3.0 Backdrop container for SwiftUI.
// Mirrors GlassomBackdrop and Modifier.glassomPane in GlassomComposeKit.kt, for Prism and Dew.
// Requires: GlassomUI.swift, GlassomDew.swift, GlassomSwiftUIKit.swift, GlassomTokens.swift, GlassomUI.metal.
import CoreImage
import SwiftUI

/// Draws a still backdrop under the whole screen and prepares it once for every `glassomPane` in `content`.
/// Panes find their own place, so cards in a scroll view and sheets above other content need no coordinates.
/// The backdrop is prepared again when its size, the color scheme or `id` changes. Give `id` whatever decides the
/// picture. For a backdrop that keeps moving use `glassomUI(in:)` instead.
@available(iOS 17.0, macOS 14.0, *)
public struct GlassomBackdrop<Backdrop: View, Content: View>: View {
    private struct Request: Hashable {
        let id: AnyHashable
        let width, height, scale: CGFloat
        let scheme: ColorScheme
    }

    @Environment(\.self) private var environment
    @State private var ready: (request: Request, backdrop: Backdrop, scene: GlassomScene)?
    @State private var frame = CGRect.zero
    private let id: AnyHashable
    private let opacityPercent: Double?
    private let backdrop: Backdrop
    private let content: Content

    /// `opacityPercent` is the starting value of every pane inside. It defaults to `defaultOpacity` of the style.
    public init(id: some Hashable, opacityPercent: Double? = nil,
                @ViewBuilder backdrop: () -> Backdrop, @ViewBuilder content: () -> Content) {
        self.id = AnyHashable(id)
        self.opacityPercent = opacityPercent
        self.backdrop = backdrop()
        self.content = content()
    }

    public var body: some View {
        ZStack {
            GeometryReader { proxy in
                let request = Request(id: id, width: proxy.size.width, height: proxy.size.height,
                                      scale: environment.displayScale, scheme: environment.colorScheme)
                // The old backdrop stays until the new glass is ready, so the two never disagree.
                (ready.map { $0.request == request ? backdrop : $0.backdrop } ?? backdrop)
                    .frame(width: proxy.size.width, height: proxy.size.height)
                    .clipped()
                    .onChange(of: proxy.frame(in: GlassomScene.space), initial: true) { _, now in frame = now }
                    .task(id: request) { await prepare(request) }
            }
            .ignoresSafeArea()
            content
                .environment(\.glassomStage, ready.map { GlassomStage(scene: $0.scene, frame: frame) })
                .environment(\.glassomOpacity, opacityPercent ?? environment.glassomStyle.defaultOpacity)
        }
        .coordinateSpace(GlassomScene.space)
    }

    @MainActor private func prepare(_ request: Request) async {
        guard request.width >= 1, request.height >= 1, ready?.request != request else { return }
        if let old = ready?.request, old.width != request.width || old.height != request.height {
            // Wait for a window that is still being resized.
            try? await Task.sleep(for: .milliseconds(100))
            guard !Task.isCancelled else { return }
        }
        let size = CGSize(width: request.width, height: request.height), scale = request.scale
        let renderer = ImageRenderer(content: backdrop
            .frame(width: size.width, height: size.height)
            .clipped()
            .environment(\.self, environment))
        renderer.scale = scale
        renderer.isOpaque = true
        guard let picture = renderer.cgImage else { return }
        let scene = await Task.detached(priority: .userInitiated) { GlassomScene(of: picture, size: size, scale: scale) }.value
        if let scene, !Task.isCancelled { ready = (request, backdrop, scene) }
    }
}

@available(iOS 17.0, macOS 14.0, *)
public extension View {
    /// Glass behind this view, bending the backdrop of the surrounding GlassomBackdrop. The arguments are those of
    /// `glassomUI(in:)`. Radius 0 is a capsule. The palette decides between dark and light ink.
    /// Outside a GlassomBackdrop, and while Reduce Transparency is on, the pane is a solid color.
    func glassomPane(radius: CGFloat = 0, role: GlassomRole = .pane, opacityPercent: Double? = nil,
                     frostLevel: Float = 0, tintColor: Color = .clear, tintAlpha: Float = 0) -> some View {
        modifier(GlassomPane(radius: radius, role: role, opacityPercent: opacityPercent, frostLevel: frostLevel,
                             tintColor: tintColor, tintAlpha: tintAlpha))
    }
}

@available(iOS 17.0, macOS 14.0, *)
private struct GlassomPane: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.displayScale) private var displayScale
    @Environment(\.glassomStage) private var stage
    @Environment(\.glassomOpacity) private var opacity
    @Environment(\.glassomStyle) private var style
    @Environment(\.glassomPalette) private var palette
    @Environment(\.glassomIsDark) private var isDark
    @Environment(\.glassomLayerDepth) private var depth
    let radius: CGFloat
    let role: GlassomRole
    let opacityPercent: Double?
    let frostLevel: Float
    let tintColor: Color
    let tintAlpha: Float

    func body(content: Content) -> some View {
        content
            .environment(\.glassomLayerDepth, depth + 1)
            .background {
                GeometryReader { proxy in surface(proxy.size) }
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
    }

    @ViewBuilder private func surface(_ size: CGSize) -> some View {
        let cap = min(size.width, size.height) / 2, corner = radius > 0 ? min(radius, cap) : cap
        let shape = RoundedRectangle(cornerRadius: corner, style: .circular)
        if cap <= 0 {
            EmptyView()
        } else if style == .dew, role == .selection {
            shape.fill(GlassomDewMaterial.selection(night: isDark))
        } else if style == .dew, depth > 0, role == .pane, tintAlpha <= 0 {
            // Dew does not lay glass on glass. A pane inside a pane is a light fill.
            shape.fill(palette.highlight)
        } else if style == .dew, !reduceTransparency {
            dew(corner)
        } else if let stage, !reduceTransparency {
            // One pixel more, because Prism softens its edge outward.
            prism(stage, size: size, corner: corner).clipShape(shape.inset(by: -1 / displayScale))
        } else {
            shape.fill(solid)
        }
    }

    private var solid: Color {
        tintAlpha > 0.35 ? tintColor : style == .dew ? GlassomDewMaterial.wall(night: isDark) : GlassomPrism.solid(darkInk: !isDark)
    }

    private func dew(_ corner: CGFloat) -> some View {
        let material = GlassomDewMaterial(opacityPercent: role == .knob ? 0 : opacityPercent ?? opacity, frostLevel: frostLevel,
                                          night: isDark, highContrast: contrast == .increased)
        let dye = tintColor.resolve(in: EnvironmentValues())
        return GlassomDewPane(
            corner: corner, stage: stage, solid: solid,
            material: material.arguments + [
                .float4(dye.red, dye.green, dye.blue, min(1, max(0, tintAlpha))), .float(displayScale),
            ])
    }

    /// The shader of `glassomUI(in:)` over a copy of the backdrop that is cut to the pane.
    private func prism(_ stage: GlassomStage, size: CGSize, corner: CGFloat) -> some View {
        // Glass on glass is frosted, as on Android.
        let nested = depth > 0 && role == .pane && frostLevel <= 0 && tintAlpha <= 0
        let glass = GlassomPrism(
            corner: corner,
            opacityPercent: nested ? min(72, (opacityPercent ?? opacity) + GlassomTokens.Optics.layer2NestedBoost) : opacityPercent ?? opacity,
            role: role, darkInk: !isDark, frostLevel: nested ? GlassomTokens.Optics.layer2NestedFrost : frostLevel,
            tintColor: tintColor, tintAlpha: tintAlpha, highContrast: contrast == .increased, displayScale: displayScale)
        return Color.clear.overlay(alignment: .topLeading) {
            stage.scene.sharp
                .frame(width: stage.frame.width, height: stage.frame.height, alignment: .topLeading)
                .clipped()
                .visualEffect { view, proxy in
                    let at = stage.place(proxy.frame(in: GlassomScene.space)).origin, rect = CGRect(origin: at, size: size)
                    return view
                        .layerEffect(glass.shader(in: rect), maxSampleOffset: glass.reach(in: rect))
                        .offset(x: -at.x, y: -at.y)
                }
        }
    }
}

/// One color effect as large as the pane and its shadow. It reads the prepared picture and nothing else.
/// Until that is ready the same view is a solid pane, so an animation that is already running carries on.
@available(iOS 17.0, macOS 14.0, *)
private struct GlassomDewPane: View, Animatable {
    /// Room for the widest shadow. One value for every pane, so that nothing but the frame moves with its size.
    static let reach: CGFloat = 52
    var corner: CGFloat
    let stage: GlassomStage?
    let solid: Color
    let material: [Shader.Argument]

    nonisolated var animatableData: CGFloat {
        get { corner }
        set { corner = newValue }
    }

    var body: some View {
        let (reach, corner, stage, material) = (Self.reach, corner, stage, material)
        GlassomPaneShape(corner: corner, margin: stage == nil ? reach : 0)
            .fill(solid)
            .visualEffect { view, proxy in
                var arguments: [Shader.Argument] = []
                if let stage {
                    // SwiftUI calls this with the first and last frame of an animation and interpolates the arguments.
                    // The outline comes from the bounding rect instead, which is always the size being drawn.
                    arguments = [
                        .boundingRect, .float(reach), .float2(stage.place(proxy.frame(in: GlassomScene.space)).origin),
                        .float2(stage.frame.size), .float(corner),
                    ] + material + [.floatArray(stage.scene.slots), .image(stage.scene.picture)]
                }
                return view.colorEffect(Shader(function: ShaderFunction(library: .default, name: "glassomDewScene"), arguments: arguments),
                                        isEnabled: stage != nil)
            }
            .padding(-reach)
    }
}

/// The pane inside its margin, or the whole rectangle for the shader to fill.
private struct GlassomPaneShape: Shape {
    let corner: CGFloat
    let margin: CGFloat
    func path(in rect: CGRect) -> Path {
        margin > 0 ? RoundedRectangle(cornerRadius: corner, style: .circular).path(in: rect.insetBy(dx: margin, dy: margin)) : Path(rect)
    }
}

// MARK: - Prepared backdrop

/// One picture that holds the backdrop sharp and at four blur levels. `slots` are their places in it, in unit
/// coordinates and in the order of `glassomDewScene`.
struct GlassomScene: @unchecked Sendable {
    static var space: NamedCoordinateSpace { .named("GlassomBackdrop") }

    let picture: Image
    let slots: [Float]
    /// The same picture, scaled so that its sharp part is as large as the backdrop. The rest lies outside.
    let sharp: Image

    /// Takes a few hundredths of a second. Call it off the main actor.
    init?(of backdrop: CGImage, size: CGSize, scale: CGFloat) {
        let sigma: [CGFloat] = [0, 1.44, 3, 7, 14.5]
        // Pixels per point. A wider blur needs fewer of them.
        var density: [CGFloat] = [scale, min(scale, 2), 1, 0.5, 0.25]
        var places: [CGRect] = [], sheet = CGSize.zero
        func arrange() {
            let s = density.map { CGSize(width: ceil(size.width * $0), height: ceil(size.height * $0)) }
            let left = s[0].width, top = s[1].height
            places = [
                CGRect(origin: .zero, size: s[0]),
                CGRect(origin: CGPoint(x: left, y: 0), size: s[1]),
                CGRect(origin: CGPoint(x: left, y: top), size: s[2]),
                CGRect(origin: CGPoint(x: left + s[2].width, y: top), size: s[3]),
                CGRect(origin: CGPoint(x: left + s[2].width, y: top + s[3].height), size: s[4]),
            ]
            sheet = places.reduce(CGRect.zero) { $0.union($1) }.size
        }
        arrange()
        // A very large window gives up some sharpness rather than memory.
        while max(sheet.width, sheet.height) > 8192 || sheet.width * sheet.height > 24_000_000 {
            density[0] *= 0.85
            density[1] = min(density[1], density[0])
            guard density[0] > 0.2 else { return nil }
            arrange()
        }

        let source = CIImage(cgImage: backdrop), full = source.extent
        var canvas = CIImage.empty()
        for (sigma, place) in zip(sigma, places) {
            let level = sigma > 0 ? source.clampedToExtent().applyingGaussianBlur(sigma: sigma * scale).cropped(to: full) : source
            // Core Image counts from the bottom.
            let fit = CGAffineTransform(translationX: place.minX, y: sheet.height - place.maxY)
                .scaledBy(x: place.width / full.width, y: place.height / full.height)
            canvas = level.transformed(by: fit).composited(over: canvas)
        }
        // Mix the values as they are stored, like the web and Android renderers.
        let context = CIContext(options: [.workingColorSpace: NSNull(), .cacheIntermediates: false])
        guard let made = context.createCGImage(canvas, from: CGRect(origin: .zero, size: sheet), format: .RGBA8,
                                               colorSpace: backdrop.colorSpace ?? CGColorSpaceCreateDeviceRGB(), deferred: false)
        else { return nil }
        picture = Image(decorative: made, scale: 1)
        sharp = Image(decorative: made, scale: density[0])
        slots = places.flatMap {
            [$0.minX / sheet.width, $0.minY / sheet.height, $0.width / sheet.width, $0.height / sheet.height].map(Float.init)
        }
    }
}

struct GlassomStage: Sendable {
    let scene: GlassomScene
    /// Where the backdrop lies in the container.
    let frame: CGRect

    /// From the container to the backdrop.
    func place(_ rect: CGRect) -> CGRect { rect.offsetBy(dx: -frame.minX, dy: -frame.minY) }
}

private struct GlassomStageKey: EnvironmentKey {
    static let defaultValue: GlassomStage? = nil
}

private struct GlassomOpacityKey: EnvironmentKey {
    static let defaultValue: Double = 50
}

private extension EnvironmentValues {
    var glassomStage: GlassomStage? {
        get { self[GlassomStageKey.self] }
        set { self[GlassomStageKey.self] = newValue }
    }
    var glassomOpacity: Double {
        get { self[GlassomOpacityKey.self] }
        set { self[GlassomOpacityKey.self] = newValue }
    }
}
