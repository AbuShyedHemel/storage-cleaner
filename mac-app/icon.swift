// Draws the app icon: swift icon.swift OUTPUT.iconset
import Cocoa

let out = CommandLine.arguments[1]
try! FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

func icon(_ px: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let t = NSAffineTransform(); t.scale(by: CGFloat(px) / 1024); t.concat()
    // Apple's grid: an 824 pt tile on a 1024 pt canvas.
    let tile = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 186, yRadius: 186)
    NSGradient(starting: NSColor(red: 0.24, green: 0.56, blue: 1, alpha: 1), ending: NSColor(red: 0.03, green: 0.27, blue: 0.72, alpha: 1))!.draw(in: tile, angle: -90)
    // The anchor.
    let p = NSBezierPath(); p.lineWidth = 58; p.lineCapStyle = .round; p.lineJoinStyle = .round
    p.appendOval(in: NSRect(x: 447, y: 672, width: 130, height: 130))
    p.move(to: NSPoint(x: 512, y: 672)); p.line(to: NSPoint(x: 512, y: 250))
    p.move(to: NSPoint(x: 400, y: 570)); p.line(to: NSPoint(x: 624, y: 570))
    p.move(to: NSPoint(x: 278, y: 462)); p.appendArc(withCenter: NSPoint(x: 512, y: 484), radius: 235, startAngle: 185, endAngle: 355)
    NSColor.white.setStroke(); p.stroke()
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}
for s in [16, 32, 128, 256, 512] {
    try! icon(s).write(to: URL(fileURLWithPath: "\(out)/icon_\(s)x\(s).png"))
    try! icon(s * 2).write(to: URL(fileURLWithPath: "\(out)/icon_\(s)x\(s)@2x.png"))
}
