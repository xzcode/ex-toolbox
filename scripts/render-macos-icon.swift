import AppKit
import Foundation
import CoreServices

func fail(_ message: String) -> Never {
    fputs(message + "\n", stderr)
    exit(1)
}

let args = CommandLine.arguments
guard args.count == 4 else { fail("Usage: render-macos-icon.swift <app> <evidence-directory> <architecture>") }
let url = URL(fileURLWithPath: args[1]).standardizedFileURL.resolvingSymlinksInPath()
guard url.pathExtension == "app", let bundle = Bundle(url: url),
      bundle.bundleIdentifier == "io.xzcode.mytools", bundle.executableURL != nil else {
    fail("Expected the complete EX Toolbox application bundle")
}
let status = LSRegisterURL(url as CFURL, true)
guard status == noErr else { fail("Launch Services registration failed: \(status)") }
let image = NSWorkspace.shared.icon(forFile: url.path)
let out = URL(fileURLWithPath: args[2], isDirectory: true)
let architecture = args[3]
guard ["aarch64", "x86_64"].contains(architecture) else { fail("Unsupported architecture: " + architecture) }
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

func render(_ image: NSImage, side: Int) -> NSBitmapImageRep {
    guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0),
        let context = NSGraphicsContext(bitmapImageRep: bitmap) else { fail("Cannot allocate icon bitmap") }
    let rect = NSRect(x: 0, y: 0, width: side, height: side)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    NSColor.clear.setFill()
    rect.fill(using: .copy)
    context.imageInterpolation = NSImageInterpolation.high
    image.draw(in: rect, from: .zero, operation: .sourceOver, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()
    return bitmap
}

// Detect a colored tile nested in a neutral outer plate at Dock scale.
// The approved purple artwork has blue-dominant saturated colors extending
// to both horizontal edges at the center of the tile. A grey secondary
// enclosure widens the opaque span without widening that colored span.
func coverage(_ bitmap: NSBitmapImageRep, row: Int) -> Double {
    var visible = [Int]()
    var colored = [Int]()
    for x in 0..<bitmap.pixelsWide {
        guard let color = bitmap.colorAt(x: x, y: row)?.usingColorSpace(.deviceRGB),
              color.alphaComponent >= 0.75 else { continue }
        visible.append(x)
        let spread = max(color.redComponent, max(color.greenComponent, color.blueComponent))
            - min(color.redComponent, min(color.greenComponent, color.blueComponent))
        if spread >= 0.13 && color.blueComponent - color.greenComponent >= 0.09 { colored.append(x) }
    }
    guard let l = visible.first, let r = visible.last,
          let cl = colored.first, let cr = colored.last,
          r - l + 1 >= Int(Double(bitmap.pixelsWide) * 0.60) else { return 0 }
    return Double(cr - cl + 1) / Double(r - l + 1)
}

var rejectedSizes = [Int]()
for side in [64, 512] {
    let bitmap = render(image, side: side)
    guard let png = bitmap.representation(using: .png, properties: [:]) else { fail("Cannot export resolved icon") }
    try png.write(to: out.appendingPathComponent("macos-system-icon-\(architecture)-\(side).png"))
    let samples = [0.40, 0.50, 0.60].map { coverage(bitmap, row: Int(Double(side) * $0)) }.sorted()
    print("EX Toolbox system-resolved \(side)px colored coverage: \(samples)")
    // Tolerate antialiasing and Apple's material rim, but not a second
    // approximately 20%-wide neutral enclosure.
    if samples[1] < 0.88 {
        rejectedSizes.append(side)
    }
}
guard rejectedSizes.isEmpty else {
    fail("EX Toolbox icon appears inset or unbranded at \(rejectedSizes)px; inspect the native renders")
}
