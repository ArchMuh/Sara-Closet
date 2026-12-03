import CoreImage
import ExpoModulesCore
import ImageIO
import UIKit
import Vision

/// On-device vision for Sara Closet using Apple's Vision framework only.
/// Nothing here touches the network; images never leave the device.
public final class SaraVisionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SaraVision")

    Function("capabilities") { () -> [String: Any] in
      var background = false
      if #available(iOS 17.0, *) { background = true }
      return [
        "engine": "vision",
        "labeling": true,
        "textRecognition": true,
        "backgroundRemoval": background,
      ]
    }

    AsyncFunction("labelImage") { (uri: URL) -> [[String: Any]] in
      let image = try Self.loadImage(uri, maxEdge: 1280)
      let request = VNClassifyImageRequest()
      let handler = VNImageRequestHandler(cgImage: image, options: [:])
      do {
        try handler.perform([request])
      } catch {
        throw VisionFailedException("Image labeling failed: \(error.localizedDescription)")
      }
      let observations = (request.results ?? [])
        .filter { $0.confidence >= 0.05 }
        .sorted { $0.confidence > $1.confidence }
        .prefix(25)
      return observations.map { ["text": $0.identifier, "confidence": Double($0.confidence)] }
    }

    AsyncFunction("recognizeText") { (uri: URL) -> [String: Any] in
      let image = try Self.loadImage(uri, maxEdge: 2000)
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false
      let handler = VNImageRequestHandler(cgImage: image, options: [:])
      do {
        try handler.perform([request])
      } catch {
        throw VisionFailedException("Text recognition failed: \(error.localizedDescription)")
      }
      let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
      return ["text": lines.joined(separator: "\n"), "lines": lines]
    }

    AsyncFunction("removeBackground") { (uri: URL) -> String in
      guard #available(iOS 17.0, *) else {
        throw BackgroundUnavailableException()
      }
      let image = try Self.loadImage(uri, maxEdge: 1600)
      let request = VNGenerateForegroundInstanceMaskRequest()
      let handler = VNImageRequestHandler(cgImage: image, options: [:])
      do {
        try handler.perform([request])
      } catch {
        throw VisionFailedException("Background removal failed: \(error.localizedDescription)")
      }
      guard let result = request.results?.first, !result.allInstances.isEmpty else {
        throw NoSubjectException()
      }
      let buffer = try result.generateMaskedImage(
        ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: false)
      let ciImage = CIImage(cvPixelBuffer: buffer)
      guard let output = CIContext().createCGImage(ciImage, from: ciImage.extent),
        let png = UIImage(cgImage: output).pngData()
      else {
        throw VisionFailedException("Couldn't encode the cut-out image.")
      }
      let dir = FileManager.default.temporaryDirectory.appendingPathComponent("sara-vision", isDirectory: true)
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      let url = dir.appendingPathComponent(UUID().uuidString + ".png")
      try png.write(to: url)
      return url.absoluteString
    }
  }

  /// Loads an image downscaled so the long edge is <= maxEdge, with EXIF orientation applied.
  static func loadImage(_ uri: URL, maxEdge: Int) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(uri as CFURL, nil) else {
      throw ImageLoadException()
    }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxEdge,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw ImageLoadException()
    }
    return image
  }
}

final class ImageLoadException: Exception, @unchecked Sendable {
  override var reason: String { "Couldn't open the photo." }
}

final class NoSubjectException: Exception, @unchecked Sendable {
  override var reason: String { "Couldn't find a single garment to cut out." }
}

final class BackgroundUnavailableException: Exception, @unchecked Sendable {
  override var reason: String { "Background removal needs iOS 17 or later." }
}

final class VisionFailedException: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}
