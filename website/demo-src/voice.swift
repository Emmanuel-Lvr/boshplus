// Lays a voice track onto a rendered demo video, with Apple's own frameworks only (no ffmpeg).
//   swift voice.swift <video.mp4> <voice.m4a> <out.mp4>
// The voice track is one continuous file as long as the video (voice.sh mixes it, silences included), so players
// never have to honour gaps in an edit list. Only the video track of <video.mp4> is used: running it again on a
// voiced video replaces the voice instead of adding a second one. The picture is copied as it is (no re-encode).
import AVFoundation
import Foundation

let args = CommandLine.arguments
let videoURL = URL(fileURLWithPath: args[1])
let voiceURL = URL(fileURLWithPath: args[2])
let outURL = URL(fileURLWithPath: args[3])

func run(_ work: @escaping () async throws -> Void) {
  let sem = DispatchSemaphore(value: 0)
  Task { do { try await work() } catch { print("failed:", error); exit(1) }; sem.signal() }
  sem.wait()
}

let composition = AVMutableComposition()
var length = CMTime.zero
run {
  let video = AVURLAsset(url: videoURL)
  let src = try await video.loadTracks(withMediaType: .video).first!
  length = try await video.load(.duration)
  let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try track.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: src, at: .zero)

  let voice = AVURLAsset(url: voiceURL)
  let audio = try await voice.loadTracks(withMediaType: .audio).first!
  let duration = CMTimeMinimum(try await voice.load(.duration), length)
  let voiceTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try voiceTrack.insertTimeRange(CMTimeRange(start: .zero, duration: duration), of: audio, at: .zero)
}

// Written next to the target first, so the input and output can be the same file.
let temp = outURL.deletingLastPathComponent().appendingPathComponent(".voice-\(UUID().uuidString).mp4")
let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough)!
export.outputURL = temp
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true
let done = DispatchSemaphore(value: 0)
export.exportAsynchronously { done.signal() }
done.wait()
if export.status != .completed { print("export failed:", export.error ?? "unknown"); exit(1) }
_ = try? FileManager.default.removeItem(at: outURL)
try FileManager.default.moveItem(at: temp, to: outURL)
print("wrote", outURL.path, String(format: "%.1fs with voice", length.seconds))
