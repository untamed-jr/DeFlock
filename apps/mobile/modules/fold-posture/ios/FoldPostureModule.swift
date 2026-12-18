import ExpoModulesCore
import UIKit

private let postureChangeEvent = "onPostureChange"

/// The latest posture and dividing-hinge rect, in window points (React Native dp).
private struct PostureSnapshot: Equatable {
  var posture: String
  var hinge: CGRect?

  static let unknown = PostureSnapshot(posture: "unknown", hinge: nil)

  var payload: [String: Any] {
    guard let hinge else {
      return ["posture": posture, "hinge": NSNull()]
    }
    return [
      "posture": posture,
      "hinge": [
        "x": Double(hinge.origin.x),
        "y": Double(hinge.origin.y),
        "width": Double(hinge.width),
        "height": Double(hinge.height),
        // Apple: "To find which direction the fold runs, compare the width and height of the
        // division's frame."
        "orientation": hinge.height >= hinge.width ? "vertical" : "horizontal",
      ] as [String: Any],
    ]
  }
}

/// Reports the fold posture and hinge rect on iPhone Duo.
///
/// - Posture comes from `UIHingeInteraction` / `UIHinge.status` (iOS 27.1).
/// - The hinge rect comes from `UIView.reservedRegions(kind: .division)` on the key window.
///   Apple: a division is active only while the device is partially open or closed, so the
///   rect is reported only when the fold actually divides the window.
///
/// The iOS 27.1 symbols are compiled only with Swift 6.4+ AND an iOS 27.1+ SDK
/// (`FOLD_POSTURE_HINGE_SDK`, set by the podspec). Xcode 27.0 also ships Swift 6.4 but its
/// iOS 27.0 SDK lacks these symbols, so the compiler check alone is not enough. Without them,
/// and on iOS < 27.1 at runtime, the module reports `unknown` with no hinge.
public final class FoldPostureModule: Module {
  private let lock = NSLock()
  private var snapshot = PostureSnapshot.unknown
  private var hingeStatus = "unknown"
  private var hingeInteraction: UIInteraction?
  private weak var observedWindow: UIWindow?

  public func definition() -> ModuleDefinition {
    Name("FoldPosture")

    Events(postureChangeEvent)

    Function("getPosture") { () -> [String: Any] in
      // Runs on the JS thread: answer from the cache, then refresh on the main thread. A changed
      // value arrives as an onPostureChange event.
      Task { @MainActor in self.attachAndRefresh() }
      return self.currentSnapshot().payload
    }

    OnCreate {
      Task { @MainActor in self.attachAndRefresh() }
    }

    OnAppBecomesActive {
      Task { @MainActor in self.attachAndRefresh() }
    }

    OnDestroy {
      Task { @MainActor in self.detach() }
    }
  }

  private func currentSnapshot() -> PostureSnapshot {
    lock.lock()
    defer { lock.unlock() }
    return snapshot
  }

  private func publish(_ next: PostureSnapshot) {
    lock.lock()
    let changed = next != snapshot
    if changed {
      snapshot = next
    }
    lock.unlock()
    if changed {
      sendEvent(postureChangeEvent, next.payload)
    }
  }

  @MainActor
  private func attachAndRefresh() {
    #if compiler(>=6.4) && FOLD_POSTURE_HINGE_SDK
    if #available(iOS 27.1, *) {
      guard let window = appContext?.utilities?.currentViewController()?.view.window else {
        return
      }
      if observedWindow !== window {
        detach()
        let interaction = UIHingeInteraction { [weak self] _, update in
          // UIHingeInteraction is @MainActor; its handler runs on the main thread.
          MainActor.assumeIsolated {
            self?.handle(hinge: update.hinge)
          }
        }
        window.addInteraction(interaction)
        hingeInteraction = interaction
        observedWindow = window
      }
      publish(PostureSnapshot(posture: hingeStatus, hinge: divisionRect(in: window)))
    }
    #endif
  }

  @MainActor
  private func detach() {
    if let interaction = hingeInteraction, let window = observedWindow {
      window.removeInteraction(interaction)
    }
    hingeInteraction = nil
    observedWindow = nil
  }

  #if compiler(>=6.4) && FOLD_POSTURE_HINGE_SDK
  @available(iOS 27.1, *)
  @MainActor
  private func handle(hinge: UIHinge?) {
    // A nil hinge means the interaction left a hierarchy that provides hinge updates.
    if let hinge {
      switch hinge.status {
      case .closed:
        hingeStatus = "closed"
      case .fullyOpen:
        hingeStatus = "flat"
      case .partiallyOpen:
        hingeStatus = "half_open"
      case .unknown:
        hingeStatus = "unknown"
      @unknown default:
        hingeStatus = "unknown"
      }
    } else {
      hingeStatus = "unknown"
    }
    let rect = observedWindow.flatMap { divisionRect(in: $0) }
    publish(PostureSnapshot(posture: hingeStatus, hinge: rect))
  }

  @available(iOS 27.1, *)
  @MainActor
  private func divisionRect(in window: UIWindow) -> CGRect? {
    // Active regions only (the default). The frame already includes the region's margins.
    let regions = window.reservedRegions(kind: .division)
    guard let frame = regions.first?.frame, !frame.isNull, !frame.isInfinite else {
      return nil
    }
    return frame
  }
  #endif
}
