// Builds the website's demo loop from simulator recordings, with Apple's own frameworks only (no ffmpeg).
//   swift compose.swift <segments.json> <out.mp4> [width] [height]
// segments.json: [{ "file": "a.mp4", "start": 0.5, "duration": 3.5, "kicker": "1 · LEARN", "caption": "Short lessons" }, ...]
// Each segment: the phone recording in a rounded frame with a shadow, on the site's indigo → purple gradient, with its
// caption on the left. Cuts are softened by a short fade through the background. No audio track.
import AVFoundation
import AppKit
import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation

struct Segment: Decodable { let file: String; let start: Double; let duration: Double; let kicker: String; let caption: String }

let args = CommandLine.arguments
let segments = try JSONDecoder().decode([Segment].self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let outURL = URL(fileURLWithPath: args[2])
let W = CGFloat(args.count > 3 ? Double(args[3])! : 1440), H = CGFloat(args.count > 4 ? Double(args[4])! : 900)
let base = URL(fileURLWithPath: args[1]).deletingLastPathComponent()

// ---- timeline
let composition = AVMutableComposition()
let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
var cursor = CMTime.zero
var bounds: [(CMTime, CMTime)] = []
let sem = DispatchSemaphore(value: 0)
for s in segments {
  let asset = AVURLAsset(url: base.appendingPathComponent(s.file))
  var src: AVAssetTrack!
  Task { src = try! await asset.loadTracks(withMediaType: .video).first!; sem.signal() }
  sem.wait()
  let range = CMTimeRange(start: CMTime(seconds: s.start, preferredTimescale: 600), duration: CMTime(seconds: s.duration, preferredTimescale: 600))
  try track.insertTimeRange(range, of: src, at: cursor)
  bounds.append((cursor, cursor + range.duration))
  cursor = cursor + range.duration
}

// ---- static layers
let ctx = CIContext()
let canvas = CGRect(x: 0, y: 0, width: W, height: H)
func color(_ hex: UInt32, _ a: CGFloat = 1) -> CIColor {
  CIColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a)
}
let gradient = CIFilter.linearGradient()
gradient.point0 = CGPoint(x: 0, y: H); gradient.point1 = CGPoint(x: W, y: 0)
gradient.color0 = color(0x3D5AFE); gradient.color1 = color(0x7C4DFF)
let glow = CIFilter.radialGradient()
glow.center = CGPoint(x: W * 0.68, y: H * 0.62); glow.radius0 = 0; glow.radius1 = Float(H * 0.7)
glow.color0 = color(0xFFFFFF, 0.18); glow.color1 = color(0xFFFFFF, 0)
let background = glow.outputImage!.cropped(to: canvas).composited(over: gradient.outputImage!.cropped(to: canvas))

/** Text drawn with the system's rounded bold face (close to the site's Nunito), as a CIImage. */
func textImage(_ text: String, size: CGFloat, weight: NSFont.Weight, color: NSColor, maxWidth: CGFloat, tracking: CGFloat = 0) -> CIImage {
  var font = NSFont.systemFont(ofSize: size, weight: weight)
  if let d = font.fontDescriptor.withDesign(.rounded) { font = NSFont(descriptor: d, size: size)! }
  let para = NSMutableParagraphStyle(); para.lineSpacing = size * 0.05
  let attr = NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: color, .kern: tracking, .paragraphStyle: para])
  let box = attr.boundingRect(with: CGSize(width: maxWidth, height: 2000), options: [.usesLineFragmentOrigin])
  // An exact-pixel bitmap: NSImage would draw at the screen's Retina scale and double the text.
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(ceil(box.width)), pixelsHigh: Int(ceil(box.height)), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  rep.size = NSSize(width: ceil(box.width), height: ceil(box.height))
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  attr.draw(with: CGRect(origin: .zero, size: box.size), options: [.usesLineFragmentOrigin])
  NSGraphicsContext.restoreGraphicsState()
  return CIImage(cgImage: rep.cgImage!)
}

let leftX = W * 0.07
let captionLayers: [CIImage] = segments.map { s in
  let kicker = textImage(s.kicker.uppercased(), size: H * 0.032, weight: .heavy, color: NSColor(white: 1, alpha: 0.75), maxWidth: W * 0.4, tracking: 3)
  let caption = textImage(s.caption, size: H * 0.085, weight: .black, color: .white, maxWidth: W * 0.42)
  let total = kicker.extent.height + H * 0.02 + caption.extent.height
  let top = H / 2 + total / 2
  let k = kicker.transformed(by: .init(translationX: leftX, y: top - kicker.extent.height))
  let c = caption.transformed(by: .init(translationX: leftX, y: top - total))
  return k.composited(over: c)
}

// Phone: the recording scaled to 86% of the height, rounded, on a dark bezel, with a soft shadow.
let phoneH = H * 0.86
func phone(_ frame: CIImage) -> CIImage {
  let scale = phoneH / frame.extent.height
  let screen = frame.transformed(by: .init(scaleX: scale, y: scale))
  let w = screen.extent.width, h = screen.extent.height
  let x = W * 0.70 - w / 2, y = (H - h) / 2
  let placed = screen.transformed(by: .init(translationX: x - screen.extent.minX, y: y - screen.extent.minY))
  let radius = w * 0.13
  let mask = CIFilter.roundedRectangleGenerator()
  mask.extent = placed.extent; mask.radius = Float(radius); mask.color = .white
  let clip = CIFilter.blendWithMask()
  clip.inputImage = placed; clip.backgroundImage = CIImage.empty(); clip.maskImage = mask.outputImage!
  let pad = w * 0.035
  let bezel = CIFilter.roundedRectangleGenerator()
  bezel.extent = placed.extent.insetBy(dx: -pad, dy: -pad); bezel.radius = Float(radius + pad); bezel.color = color(0x14142B)
  let shadow = CIFilter.roundedRectangleGenerator()
  shadow.extent = placed.extent.insetBy(dx: -pad, dy: -pad).offsetBy(dx: 0, dy: -H * 0.025); shadow.radius = Float(radius + pad); shadow.color = color(0x14142B, 0.45)
  let soft = shadow.outputImage!.applyingGaussianBlur(sigma: Double(H * 0.03))
  return clip.outputImage!.composited(over: bezel.outputImage!.composited(over: soft))
}

let fade = 0.22
let video = AVMutableVideoComposition(asset: composition) { request in
  let t = request.compositionTime.seconds
  let i = bounds.firstIndex { t >= $0.0.seconds && t < $0.1.seconds } ?? (bounds.count - 1)
  let (a, b) = (bounds[i].0.seconds, bounds[i].1.seconds)
  // Fade in at the start of each segment and out at its end (a soft cut through the background).
  let alpha = min(1, max(0, min((t - a) / fade, (b - t) / fade)))
  var fg = phone(request.sourceImage).composited(over: captionLayers[i])
  if alpha < 1 {
    let m = CIFilter.colorMatrix(); m.inputImage = fg; m.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(alpha)); fg = m.outputImage!
  }
  request.finish(with: fg.composited(over: background).cropped(to: canvas), context: ctx)
}
video.renderSize = CGSize(width: W, height: H)
video.frameDuration = CMTime(value: 1, timescale: 30)

// ---- export: H.264 at a set bitrate (small enough for a web page), no audio track
try? FileManager.default.removeItem(at: outURL)
let reader = try AVAssetReader(asset: composition)
let output = AVAssetReaderVideoCompositionOutput(videoTracks: [track], videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
output.videoComposition = video
reader.add(output)
let writer = try AVAssetWriter(outputURL: outURL, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let bitrate = Int(ProcessInfo.processInfo.environment["BITRATE"] ?? "1600000")!
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: Int(W), AVVideoHeightKey: Int(H),
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 60],
])
input.expectsMediaDataInRealTime = false
writer.add(input)
reader.startReading(); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let done = DispatchSemaphore(value: 0)
input.requestMediaDataWhenReady(on: DispatchQueue(label: "write")) {
  while input.isReadyForMoreMediaData {
    if let buf = output.copyNextSampleBuffer() { input.append(buf) } else { input.markAsFinished(); done.signal(); return }
  }
}
done.wait()
let fin = DispatchSemaphore(value: 0)
writer.finishWriting { fin.signal() }
fin.wait()
if writer.status != .completed { print("export failed:", writer.error ?? "unknown"); exit(1) }
print("wrote", outURL.path, String(format: "%.1fs", cursor.seconds))
