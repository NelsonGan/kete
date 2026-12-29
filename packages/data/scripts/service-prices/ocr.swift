// Reads the words off pictures of price sheets, on a Mac:  ocr a.png b.png
// Beside each picture goes a .json of [left, right, middle, word], in pixels.
import AppKit
import Vision

for path in CommandLine.arguments.dropFirst() {
  guard let image = NSImage(contentsOfFile: path),
    let picture = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
  else { fatalError("no picture at \(path)") }
  let wide = Double(picture.width)
  let high = Double(picture.height)
  var words: [[Any]] = []
  // On a busy Mac the reader can give up and say nothing. Every sheet has words on it.
  for attempt in 0..<5 where words.isEmpty {
    if attempt > 0 { sleep(UInt32(attempt)) }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = ["en-US"]
    try? VNImageRequestHandler(cgImage: picture).perform([request])
    for line in request.results ?? [] {
      guard let read = line.topCandidates(1).first else { continue }
      for word in read.string.split(separator: " ") {
        guard let box = try? read.boundingBox(for: word.startIndex..<word.endIndex)?.boundingBox
        else { continue }
        words.append([box.minX * wide, box.maxX * wide, (1 - box.midY) * high, String(word)])
      }
    }
  }
  if words.isEmpty { fatalError("nothing read from \(path)") }
  let data = try! JSONSerialization.data(withJSONObject: words)
  try! data.write(to: URL(fileURLWithPath: path.replacingOccurrences(of: ".png", with: ".json")))
}
