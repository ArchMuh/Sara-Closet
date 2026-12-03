package expo.modules.saravision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * On-device vision for Sara Closet. Every function runs locally with Google ML Kit;
 * images are never uploaded. Functions run on the Expo modules background queue.
 */
class SaraVisionModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SaraVision")

    Function("capabilities") {
      mapOf(
        "engine" to "mlkit",
        "labeling" to true,
        "textRecognition" to true,
        "backgroundRemoval" to true
      )
    }

    AsyncFunction("labelImage") { uri: String ->
      val image = loadInput(uri)
      val labeler = ImageLabeling.getClient(
        ImageLabelerOptions.Builder().setConfidenceThreshold(0.2f).build()
      )
      try {
        val labels = Tasks.await(labeler.process(image), 20, TimeUnit.SECONDS)
        labels.map { mapOf("text" to it.text, "confidence" to it.confidence.toDouble()) }
      } catch (e: Exception) {
        throw CodedException("ERR_LABELING", "Image labeling failed: ${e.message}", e)
      } finally {
        labeler.close()
      }
    }

    AsyncFunction("recognizeText") { uri: String ->
      val image = loadInput(uri)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      try {
        val result = Tasks.await(recognizer.process(image), 20, TimeUnit.SECONDS)
        val lines = result.textBlocks.flatMap { block -> block.lines.map { it.text } }
        mapOf("text" to result.text, "lines" to lines)
      } catch (e: Exception) {
        throw CodedException("ERR_OCR", "Text recognition failed: ${e.message}", e)
      } finally {
        recognizer.close()
      }
    }

    AsyncFunction("removeBackground") { uri: String ->
      val bitmap = loadBitmap(uri, 1600)
      val segmenter = SubjectSegmentation.getClient(
        SubjectSegmenterOptions.Builder().enableForegroundBitmap().build()
      )
      try {
        val result = try {
          Tasks.await(segmenter.process(InputImage.fromBitmap(bitmap, 0)), 60, TimeUnit.SECONDS)
        } catch (e: Exception) {
          // Most common cause: Play services is still downloading the model, or the device has no Play services.
          throw CodedException("ERR_BG_UNAVAILABLE", "Background removal isn't ready on this device: ${e.message}", e)
        }
        val fg = result.foregroundBitmap
          ?: throw CodedException("ERR_NO_SUBJECT", "Couldn't find a single garment to cut out.", null)
        val dir = File(context.cacheDir, "sara-vision").apply { mkdirs() }
        val out = File(dir, "${UUID.randomUUID()}.png")
        FileOutputStream(out).use { fg.compress(Bitmap.CompressFormat.PNG, 100, it) }
        Uri.fromFile(out).toString()
      } finally {
        segmenter.close()
      }
    }
  }

  private fun loadInput(uri: String): InputImage {
    return InputImage.fromBitmap(loadBitmap(uri, 1280), 0)
  }

  /** Decodes a file:// or content:// image, downsampled so the long edge is <= maxEdge. */
  private fun loadBitmap(uri: String, maxEdge: Int): Bitmap {
    val parsed = Uri.parse(uri)
    val resolver = context.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(parsed)?.use { BitmapFactory.decodeStream(it, null, bounds) }
      ?: throw CodedException("ERR_IMAGE", "Couldn't open the photo.", null)
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    return resolver.openInputStream(parsed)?.use { BitmapFactory.decodeStream(it, null, opts) }
      ?: throw CodedException("ERR_IMAGE", "Couldn't read the photo.", null)
  }
}
