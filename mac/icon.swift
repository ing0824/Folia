// Original Folia artwork packaging. Modified by the Folia project, 2026-12-31.
import AppKit
import Foundation

// Render the same local vector as the editor, without shipping a prebuilt ICNS.
let args = CommandLine.arguments
guard args.count == 3, let art = NSImage(contentsOfFile: args[1]) else {
    fatalError("Cannot open the Folia SVG with this macOS SDK")
}
let folder = URL(fileURLWithPath: args[2], isDirectory: true)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let n = size * scale
        let side = CGFloat(n)
        let inset = (side * 0.076).rounded()
        let rect = NSRect(x: inset, y: inset, width: side - 2*inset, height: side - 2*inset)
        guard let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:n, pixelsHigh:n,
              bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false,
              colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0),
              let context = NSGraphicsContext(bitmapImageRep:bitmap) else { fatalError("No icon context") }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = context
        context.imageInterpolation = .high
        art.draw(in: rect, from: .zero, operation:.copy, fraction:1)
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        let file = "icon_\(size)x\(size)\(suffix).png"
        guard let data = bitmap.representation(using:.png, properties:[:]) else {fatalError("Cannot render icon")}
        try data.write(to: folder.appendingPathComponent(file))
    }
}
