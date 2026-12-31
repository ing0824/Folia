// Modified by the Folia project, 2026-12-31. See CHANGES.
import Foundation
import ImageIO

// One file per pixel size. The same pixels serve 16pt @2x and 32pt @1x, etc.
// Copy instead of resampling so that the edges stay identical across SDKs.
let args = CommandLine.arguments
guard args.count == 3 else { fatalError("Expected a PNG directory and an output iconset") }
let source = URL(fileURLWithPath: args[1], isDirectory: true)
let folder = URL(fileURLWithPath: args[2], isDirectory: true)
let fm = FileManager.default
try fm.createDirectory(at: folder, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let file = source.appendingPathComponent("\(pixels).png")
        guard let image = CGImageSourceCreateWithURL(file as CFURL, nil),
              let frame = CGImageSourceCreateImageAtIndex(image, 0, nil),
              frame.width == pixels, frame.height == pixels else {
            fatalError("Invalid Folia icon at \(pixels) pixels")
        }
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(size)x\(size)\(suffix).png"
        try fm.copyItem(at: file, to: folder.appendingPathComponent(name))
    }
}
