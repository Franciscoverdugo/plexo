import Foundation
import Vision
import CoreImage
import AppKit
/* Lee las letras impresas en un chip con el lector de texto que trae macOS. No usa red ni guarda nada.
   Entrada, una línea por foto: {id, b64} o {id, file, box}. Salida: {id, ms, r:[{rot, v, l:[{t:[opciones], c, h}]}]} */
let ctx = CIContext()
func leer(_ im: CGImage, _ nivel: VNRequestTextRecognitionLevel) -> [[String: Any]] {
  let q = VNRecognizeTextRequest(); q.recognitionLevel = nivel; q.usesLanguageCorrection = false; q.recognitionLanguages = ["en-US"]; q.minimumTextHeight = 0
  try? VNImageRequestHandler(cgImage: im, options: [:]).perform([q])
  return (q.results ?? []).map { o in let k = o.topCandidates(3), b = o.boundingBox; return ["t": k.map { $0.string }, "c": k.first?.confidence ?? 0, "h": b.height] }
}
while let l = readLine() {
  guard let j = try? JSONSerialization.jsonObject(with: l.data(using: .utf8)!) as? [String: Any], let id = j["id"] as? String else { continue }
  let dato = (j["b64"] as? String).flatMap { Data(base64Encoded: $0) }
  guard let ci0 = dato != nil ? CIImage(data: dato!) : (j["file"] as? String).flatMap({ CIImage(contentsOf: URL(fileURLWithPath: $0)) }), ci0.extent.width >= 8, ci0.extent.height >= 8, ci0.extent.width * ci0.extent.height <= 4e7 || dato == nil else { print("{\"id\":\"\(id)\",\"r\":[]}"); fflush(stdout); continue }
  var ci = ci0; let H = ci0.extent.height
  if let b = j["box"] as? [Double] { let w = b[2]*1.04, h = b[3]*1.04; ci = ci0.cropped(to: CGRect(x: b[0]-w/2, y: H-b[1]-h/2, width: w, height: h).intersection(ci0.extent)); ci = ci.transformed(by: CGAffineTransform(translationX: -ci.extent.minX, y: -ci.extent.minY)) }
  let m = max(ci.extent.width, ci.extent.height), z = min(4.0, max(0.2, 1100.0 / m))
  ci = ci.applyingFilter("CILanczosScaleTransform", parameters: ["inputScale": z, "inputAspectRatio": 1.0])
  let gris = ci.applyingFilter("CIColorControls", parameters: ["inputSaturation": 0.0, "inputContrast": 1.0])
  let local = gris.applyingFilter("CIHighlightShadowAdjust", parameters: ["inputHighlightAmount": 0.4, "inputShadowAmount": 0.9]).applyingFilter("CIColorControls", parameters: ["inputContrast": 1.7]).applyingFilter("CIUnsharpMask", parameters: ["inputRadius": 3.0, "inputIntensity": 1.0])
  let vars: [(String, CIImage)] = [("n", ci), ("c", local)]
  autoreleasepool {
  var out: [[String: Any]] = []; let t0 = Date()
  for (vn, v) in vars { for r in 0..<4 {
    let g = v.transformed(by: CGAffineTransform(rotationAngle: CGFloat(r) * .pi / 2))
    guard let cg = ctx.createCGImage(g, from: g.extent.integral) else { continue }
    out.append(["rot": r, "v": vn, "l": leer(cg, .accurate)])
  } }
  let d = try! JSONSerialization.data(withJSONObject: ["id": id, "ms": Int(Date().timeIntervalSince(t0)*1000), "r": out]); print(String(data: d, encoding: .utf8)!); fflush(stdout)
  }
}
