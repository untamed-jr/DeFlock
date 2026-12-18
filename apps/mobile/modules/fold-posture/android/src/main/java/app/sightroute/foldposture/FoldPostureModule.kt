package app.sightroute.foldposture

import android.app.Activity
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import androidx.window.layout.WindowLayoutInfo
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.lang.ref.WeakReference

private const val EVENT_POSTURE_CHANGE = "onPostureChange"

/**
 * Reports the fold posture and the dividing hinge of the current Activity window using
 * Jetpack WindowManager (WindowInfoTracker / FoldingFeature).
 *
 * - posture: FLAT -> "flat", HALF_OPENED -> "half_open". No FoldingFeature -> "unknown"
 *   (a folded device on its outer screen, or a regular phone: WindowManager can't tell them apart).
 * - hinge: only when FoldingFeature.isSeparating is true, converted from window pixels to dp so it
 *   matches React Native's useWindowDimensions.
 */
class FoldPostureModule : Module() {
  // Guarded by `this`: `getPosture` runs on the JS thread, the lifecycle callbacks on others.
  private var job: Job? = null
  private var trackedActivity: WeakReference<Activity>? = null

  @Volatile
  private var latest: Map<String, Any?> = unknownPayload()

  override fun definition() =
    ModuleDefinition {
      Name("FoldPosture")

      Events(EVENT_POSTURE_CHANGE)

      Function("getPosture") {
        startTracking()
        latest
      }

      OnCreate { startTracking() }

      OnActivityEntersForeground { startTracking() }

      OnActivityDestroys { stopTracking() }

      OnDestroy { stopTracking() }
    }

  /** Starts one collector for the current Activity. Idempotent and safe from any thread. */
  @Synchronized
  private fun startTracking() {
    val activity = appContext.currentActivity ?: return
    if (job?.isActive == true && trackedActivity?.get() === activity) return
    stopTracking()
    trackedActivity = WeakReference(activity)
    job =
      appContext.mainQueue.launch {
        WindowInfoTracker
          .getOrCreate(activity)
          .windowLayoutInfo(activity)
          .collect { info -> publish(toPayload(activity, info)) }
      }
  }

  /** Reentrant from `startTracking` (same monitor). Idempotent and safe from any thread. */
  @Synchronized
  private fun stopTracking() {
    job?.cancel()
    job = null
    trackedActivity = null
  }

  private fun publish(payload: Map<String, Any?>) {
    if (payload == latest) return
    latest = payload
    sendEvent(EVENT_POSTURE_CHANGE, payload)
  }

  private fun toPayload(
    activity: Activity,
    info: WindowLayoutInfo,
  ): Map<String, Any?> {
    val fold =
      info.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
        ?: return unknownPayload()
    val posture =
      when (fold.state) {
        FoldingFeature.State.HALF_OPENED -> "half_open"
        FoldingFeature.State.FLAT -> "flat"
        else -> "unknown"
      }
    if (!fold.isSeparating) {
      return mapOf("posture" to posture, "hinge" to null)
    }
    val density = activity.resources.displayMetrics.density
    val bounds = fold.bounds
    val orientation =
      if (fold.orientation == FoldingFeature.Orientation.VERTICAL) {
        "vertical"
      } else {
        "horizontal"
      }
    val hinge =
      mapOf(
        "x" to (bounds.left / density).toDouble(),
        "y" to (bounds.top / density).toDouble(),
        "width" to (bounds.width() / density).toDouble(),
        "height" to (bounds.height() / density).toDouble(),
        "orientation" to orientation,
      )
    return mapOf("posture" to posture, "hinge" to hinge)
  }

  private fun unknownPayload(): Map<String, Any?> = mapOf("posture" to "unknown", "hinge" to null)
}
