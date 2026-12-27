import SceneKit
import UIKit

/// Generates and caches crisp procedural PBR textures for sleek modern architectural surfaces
/// and tactile matte claymation characters (zero external image files required).
final class ProceduralTextureFactory {
    static let shared = ProceduralTextureFactory()

    private var imageCache: [String: UIImage] = [:]

    private init() {}

    // MARK: - Claymation Materials

    func clayMaterial(
        color: UIColor,
        roughness: CGFloat = 0.78,
        metalness: CGFloat = 0.03,
        emission: UIColor? = nil,
        emissionIntensity: CGFloat = 0.0
    ) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = color
        material.roughness.contents = roughness
        material.metalness.contents = metalness
        material.normal.contents = clayMicroBumpImage()
        material.normal.intensity = 0.14
        if let emission {
            material.emission.contents = emission
            material.emission.intensity = emissionIntensity
        }
        return material
    }

    func glowingMaterial(color: UIColor, intensity: CGFloat = 1.15, opacity: CGFloat = 1.0) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .constant
        material.diffuse.contents = color
        material.emission.contents = color
        material.emission.intensity = intensity
        material.transparency = opacity
        material.writesToDepthBuffer = opacity >= 0.99
        return material
    }

    func metalMaterial(color: UIColor, roughness: CGFloat = 0.28, metalness: CGFloat = 0.82) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = color
        material.roughness.contents = roughness
        material.metalness.contents = metalness
        return material
    }

    // MARK: - Modern Architectural Surface Materials

    func darkSlateFloorMaterial(tileRepeatX: Float, tileRepeatZ: Float) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = darkSlateImage()
        material.diffuse.wrapS = .repeat
        material.diffuse.wrapT = .repeat
        material.diffuse.contentsTransform = SCNMatrix4MakeScale(tileRepeatX, tileRepeatZ, 1)
        material.roughness.contents = 0.34
        material.metalness.contents = 0.12
        return material
    }

    func polishedConcreteWallMaterial(repeatX: Float = 2.0, repeatY: Float = 1.0) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = polishedConcreteImage()
        material.diffuse.wrapS = .repeat
        material.diffuse.wrapT = .repeat
        material.diffuse.contentsTransform = SCNMatrix4MakeScale(repeatX, repeatY, 1)
        material.roughness.contents = 0.56
        material.metalness.contents = 0.06
        return material
    }

    func glassPartitionMaterial(tint: UIColor = UIColor(red: 0.45, green: 0.72, blue: 0.88, alpha: 0.30)) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = tint
        material.roughness.contents = 0.10
        material.metalness.contents = 0.15
        material.transparency = 0.34
        material.isDoubleSided = true
        material.writesToDepthBuffer = false
        return material
    }

    func metalGrateMaterial(repeatX: Float = 2.0, repeatZ: Float = 2.0) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = metalGrateImage()
        material.diffuse.wrapS = .repeat
        material.diffuse.wrapT = .repeat
        material.diffuse.contentsTransform = SCNMatrix4MakeScale(repeatX, repeatZ, 1)
        material.roughness.contents = 0.36
        material.metalness.contents = 0.76
        return material
    }

    func silentCarpetMaterial(accent: UIColor) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = carpetImage(accent: accent)
        material.diffuse.wrapS = .repeat
        material.diffuse.wrapT = .repeat
        material.roughness.contents = 0.94
        material.metalness.contents = 0.0
        return material
    }

    func walnutWoodMaterial() -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = walnutWoodImage()
        material.diffuse.wrapS = .repeat
        material.diffuse.wrapT = .repeat
        material.roughness.contents = 0.46
        material.metalness.contents = 0.04
        return material
    }

    func serverRackFrontMaterial(ledColor: UIColor) -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.diffuse.contents = serverRackImage(ledColor: ledColor)
        material.emission.contents = serverRackEmissionImage(ledColor: ledColor)
        material.emission.intensity = 1.2
        material.roughness.contents = 0.38
        material.metalness.contents = 0.62
        return material
    }

    // MARK: - Procedural CoreGraphics Generators

    private func cachedImage(key: String, size: CGSize, draw: (CGContext, CGSize) -> Void) -> UIImage {
        if let existing = imageCache[key] {
            return existing
        }
        let renderer = UIGraphicsImageRenderer(size: size)
        let img = renderer.image { ctx in
            draw(ctx.cgContext, size)
        }
        imageCache[key] = img
        return img
    }

    private func clayMicroBumpImage() -> UIImage {
        cachedImage(key: "clay_bump", size: CGSize(width: 128, height: 128)) { cg, size in
            cg.setFillColor(UIColor(red: 0.5, green: 0.5, blue: 1.0, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))
            // Soft subtle clay mottling
            var seed: UInt64 = 42
            for _ in 0..<420 {
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                let x = CGFloat((seed >> 16) % 128)
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                let y = CGFloat((seed >> 16) % 128)
                let r = CGFloat((seed >> 32) % 6) + 2.0
                let shade = ((seed >> 40) % 2 == 0) ? 0.53 : 0.47
                cg.setFillColor(UIColor(red: shade, green: shade, blue: 1.0, alpha: 0.25).cgColor)
                cg.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
            }
        }
    }

    private func darkSlateImage() -> UIImage {
        cachedImage(key: "dark_slate", size: CGSize(width: 256, height: 256)) { cg, size in
            // Base grout
            cg.setFillColor(UIColor(red: 0.08, green: 0.095, blue: 0.13, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))

            let tiles = 2
            let tileSize = size.width / CGFloat(tiles)
            let shades: [UIColor] = [
                UIColor(red: 0.135, green: 0.155, blue: 0.205, alpha: 1.0),
                UIColor(red: 0.15, green: 0.17, blue: 0.22, alpha: 1.0),
                UIColor(red: 0.142, green: 0.162, blue: 0.212, alpha: 1.0),
                UIColor(red: 0.128, green: 0.148, blue: 0.198, alpha: 1.0)
            ]

            for row in 0..<tiles {
                for col in 0..<tiles {
                    let rect = CGRect(
                        x: CGFloat(col) * tileSize + 3,
                        y: CGFloat(row) * tileSize + 3,
                        width: tileSize - 6,
                        height: tileSize - 6
                    )
                    cg.setFillColor(shades[(row * tiles + col) % shades.count].cgColor)
                    cg.fill(rect)

                    // Subtle top-left architectural bevel highlight
                    cg.setStrokeColor(UIColor(white: 1.0, alpha: 0.045).cgColor)
                    cg.setLineWidth(1.5)
                    cg.stroke(rect.insetBy(dx: 1, dy: 1))
                }
            }
        }
    }

    private func polishedConcreteImage() -> UIImage {
        cachedImage(key: "polished_concrete", size: CGSize(width: 256, height: 256)) { cg, size in
            cg.setFillColor(UIColor(red: 0.24, green: 0.265, blue: 0.31, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))

            // Subtle architectural panel seams
            cg.setStrokeColor(UIColor(red: 0.16, green: 0.18, blue: 0.22, alpha: 0.85).cgColor)
            cg.setLineWidth(2.0)
            for y in stride(from: 64.0, to: 256.0, by: 64.0) {
                cg.move(to: CGPoint(x: 0, y: y))
                cg.addLine(to: CGPoint(x: size.width, y: y))
                cg.strokePath()
            }
            cg.move(to: CGPoint(x: 128, y: 0))
            cg.addLine(to: CGPoint(x: 128, y: 256))
            cg.strokePath()

            // Tie-rod architectural dots
            cg.setFillColor(UIColor(red: 0.15, green: 0.17, blue: 0.21, alpha: 0.9).cgColor)
            for y in [32.0, 96.0, 160.0, 224.0] {
                for x in [28.0, 100.0, 156.0, 228.0] {
                    cg.fillEllipse(in: CGRect(x: x - 2.5, y: y - 2.5, width: 5, height: 5))
                }
            }

            // Subtle mineral clouds
            var seed: UInt64 = 9001
            for _ in 0..<180 {
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                let x = CGFloat((seed >> 16) % 256)
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                let y = CGFloat((seed >> 16) % 256)
                let w = CGFloat((seed >> 32) % 24) + 8
                let alpha: CGFloat = ((seed >> 44) % 2 == 0) ? 0.035 : 0.025
                let color = ((seed >> 44) % 2 == 0) ? UIColor.white : UIColor.black
                cg.setFillColor(color.withAlphaComponent(alpha).cgColor)
                cg.fillEllipse(in: CGRect(x: x - w / 2, y: y - w / 2, width: w, height: w))
            }
        }
    }

    private func metalGrateImage() -> UIImage {
        cachedImage(key: "metal_grate", size: CGSize(width: 128, height: 128)) { cg, size in
            // Dark void beneath grate
            cg.setFillColor(UIColor(red: 0.06, green: 0.07, blue: 0.09, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))

            // Brushed steel frame & bars
            let steel = UIColor(red: 0.40, green: 0.44, blue: 0.49, alpha: 1.0)
            let highlight = UIColor(red: 0.56, green: 0.61, blue: 0.67, alpha: 1.0)
            cg.setFillColor(steel.cgColor)
            cg.fill(CGRect(x: 0, y: 0, width: size.width, height: 8))
            cg.fill(CGRect(x: 0, y: size.height - 8, width: size.width, height: 8))
            cg.fill(CGRect(x: 0, y: 0, width: 8, height: size.height))
            cg.fill(CGRect(x: size.width - 8, y: 0, width: 8, height: size.height))

            for i in stride(from: 16.0, to: 120.0, by: 16.0) {
                cg.setFillColor(steel.cgColor)
                cg.fill(CGRect(x: i, y: 8, width: 6, height: size.height - 16))
                cg.setFillColor(highlight.cgColor)
                cg.fill(CGRect(x: i, y: 8, width: 2, height: size.height - 16))
            }
            for j in stride(from: 32.0, to: 112.0, by: 32.0) {
                cg.setFillColor(steel.cgColor)
                cg.fill(CGRect(x: 8, y: j, width: size.width - 16, height: 5))
            }
        }
    }

    private func carpetImage(accent: UIColor) -> UIImage {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        accent.getRed(&r, green: &g, blue: &b, alpha: &a)
        let key = "carpet_\(Int(r * 255))_\(Int(g * 255))_\(Int(b * 255))"
        return cachedImage(key: key, size: CGSize(width: 128, height: 128)) { cg, size in
            let base = UIColor(red: r * 0.34, green: g * 0.34, blue: b * 0.42, alpha: 1.0)
            cg.setFillColor(base.cgColor)
            cg.fill(CGRect(origin: .zero, size: size))

            // Fine woven stripes
            cg.setFillColor(UIColor.white.withAlphaComponent(0.05).cgColor)
            for y in stride(from: 0.0, to: 128.0, by: 6.0) {
                cg.fill(CGRect(x: 0, y: y, width: size.width, height: 2))
            }
            // Subtle trim border
            cg.setStrokeColor(accent.withAlphaComponent(0.45).cgColor)
            cg.setLineWidth(4.0)
            cg.stroke(CGRect(x: 6, y: 6, width: size.width - 12, height: size.height - 12))
        }
    }

    private func walnutWoodImage() -> UIImage {
        cachedImage(key: "walnut_wood", size: CGSize(width: 256, height: 256)) { cg, size in
            cg.setFillColor(UIColor(red: 0.32, green: 0.21, blue: 0.14, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))
            for y in stride(from: 0.0, to: 256.0, by: 16.0) {
                let dark = (Int(y / 16) % 2 == 0)
                let col = dark
                    ? UIColor(red: 0.27, green: 0.17, blue: 0.11, alpha: 1.0)
                    : UIColor(red: 0.36, green: 0.24, blue: 0.16, alpha: 1.0)
                cg.setFillColor(col.cgColor)
                cg.fill(CGRect(x: 0, y: y, width: size.width, height: 14))
                cg.setFillColor(UIColor(red: 0.16, green: 0.10, blue: 0.07, alpha: 0.85).cgColor)
                cg.fill(CGRect(x: 0, y: y + 14, width: size.width, height: 2))
            }
        }
    }

    private func serverRackImage(ledColor: UIColor) -> UIImage {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        ledColor.getRed(&r, green: &g, blue: &b, alpha: &a)
        let key = "server_\(Int(r * 255))_\(Int(g * 255))_\(Int(b * 255))"
        return cachedImage(key: key, size: CGSize(width: 128, height: 256)) { cg, size in
            cg.setFillColor(UIColor(red: 0.10, green: 0.115, blue: 0.145, alpha: 1.0).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))
            for row in 0..<8 {
                let y = CGFloat(row) * 30 + 10
                cg.setFillColor(UIColor(red: 0.16, green: 0.18, blue: 0.22, alpha: 1.0).cgColor)
                cg.fill(CGRect(x: 10, y: y, width: size.width - 20, height: 22))
                // Vent slits
                cg.setFillColor(UIColor(red: 0.05, green: 0.06, blue: 0.08, alpha: 1.0).cgColor)
                for s in 0..<4 {
                    cg.fill(CGRect(x: 16 + CGFloat(s) * 16, y: y + 7, width: 11, height: 8))
                }
                // Status LEDs
                cg.setFillColor(ledColor.cgColor)
                cg.fillEllipse(in: CGRect(x: size.width - 30, y: y + 8, width: 6, height: 6))
                if row % 2 == 0 {
                    cg.setFillColor(UIColor(red: 1.0, green: 0.78, blue: 0.28, alpha: 1.0).cgColor)
                    cg.fillEllipse(in: CGRect(x: size.width - 20, y: y + 8, width: 5, height: 5))
                }
            }
        }
    }

    private func serverRackEmissionImage(ledColor: UIColor) -> UIImage {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        ledColor.getRed(&r, green: &g, blue: &b, alpha: &a)
        let key = "server_em_\(Int(r * 255))_\(Int(g * 255))_\(Int(b * 255))"
        return cachedImage(key: key, size: CGSize(width: 128, height: 256)) { cg, size in
            cg.setFillColor(UIColor.black.cgColor)
            cg.fill(CGRect(origin: .zero, size: size))
            for row in 0..<8 {
                let y = CGFloat(row) * 30 + 10
                cg.setFillColor(ledColor.cgColor)
                cg.fillEllipse(in: CGRect(x: size.width - 31, y: y + 7, width: 8, height: 8))
            }
        }
    }
}
