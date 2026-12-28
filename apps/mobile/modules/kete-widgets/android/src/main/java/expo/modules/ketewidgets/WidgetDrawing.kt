package expo.modules.ketewidgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * One widget as a picture. A dial cannot be made of the views Android lets a widget
 * have, and drawing the rest beside it keeps all three in the app's own type.
 *
 * Everything is measured in dp, and the canvas is scaled once. A canvas has a `width`,
 * a `height` and a `density` of its own in pixels, so none of these borrow the names.
 */
class WidgetDrawing(
  private val context: Context,
  private val kind: Kind,
  private val page: Page?,
  private val across: Float,
  private val down: Float,
) {
  private val dp = context.resources.displayMetrics.density
  private val pad = 16f
  private val right = across - pad
  private val bottom = down - pad

  private val wide = font(R.font.ketewide_semibold)
  private val bold = font(R.font.ketetext_semibold)
  private val text = font(R.font.ketetext_regular)

  private fun font(id: Int): Typeface = context.resources.getFont(id)

  fun spoken(): String {
    val day = page?.day ?: return context.getString(R.string.kete_widget_open)
    return when (kind) {
      Kind.DIAL -> day.getJSONObject("dial").getString("longLine")
      Kind.NEXT -> day.optJSONObject("next")
        ?.let { "${it.getString("title")}, ${it.getString("left")}" }
        ?: page.nothingDue
      Kind.MONTH -> day.getJSONObject("month").let {
        "${it.getString("title")}, RM${it.getString("rm")}.${it.getString("sen")}"
      }
    }
  }

  fun bitmap(night: Boolean): Bitmap {
    val bitmap = Bitmap.createBitmap(
      (across * dp).toInt(), (down * dp).toInt(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.scale(dp, dp)
    when {
      page == null -> canvas.open(night)
      kind == Kind.DIAL -> canvas.dial(page.day.getJSONObject("dial"), page.face(night))
      kind == Kind.NEXT -> canvas.next(page.day.optJSONObject("next"), page.card(night))
      else -> canvas.month(page.day.getJSONObject("month"), page.card(night))
    }
    return bitmap
  }

  private fun Canvas.panel(color: Int) {
    val radius = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      context.resources.getDimension(android.R.dimen.system_app_widget_background_radius) / dp
    } else {
      22f
    }
    drawRoundRect(0f, 0f, across, down, radius, radius, fill(color))
  }

  private fun Canvas.open(night: Boolean) {
    panel(Color.parseColor(if (night) "#1B1F25" else "#FFFFFF"))
    val off = Color.parseColor(if (night) "#3C434D" else "#CBD0D7")
    val words = paint(bold, 15f, Color.parseColor(if (night) "#A9B1BB" else "#565E68"))
    val wide = min(130f, across - 2 * pad)
    val tall = min(wide / 2 * 1.1f, down - 2 * pad - 30f)
    val top = (down - tall - 30f) / 2
    halfDial(RectF((across - wide) / 2, top, (across + wide) / 2, top + tall), 0f, off, off)
    val label = context.getString(R.string.kete_widget_open)
    drawText(label, (across - words.measureText(label)) / 2, top + tall + 26f, words)
  }

  private fun Canvas.dial(dial: JSONObject, face: Colors) {
    panel(face["panel"])
    // Stretched wide, the words stand beside the dial and not over it.
    val beside = across > down * 1.45f
    val column = if (beside) across * 0.4f else right
    line(dial.getString("label"), pad, pad + 12f, column, paint(bold, 13f, face["ink2"]))
    val number = min(56f, min(across, down) * 0.24f)
    val base = pad + 16f + number * 0.84f
    val unit = paint(wide, number * 0.45f, face["ink2"])
    val space = unit.measureText(dial.getString("unit")) + 3f
    val end = line(
      dial.getString("value"), pad, base, column - space,
      paint(wide, number, face["ink"], tracking = -0.05f))
    drawText(dial.getString("unit"), end + 1f, base, unit)
    val box =
      if (beside) RectF(column + pad, pad, right, bottom)
      else RectF(pad, base + 9f, right, bottom)
    halfDial(box, dial.getDouble("fraction").toFloat(), face["on"], face["off"])
  }

  private fun Canvas.next(next: JSONObject?, colors: Colors) {
    panel(colors["card"])
    if (next == null) {
      val layout = wrapped(page!!.nothingDue, paint(bold, 16f, colors["ink2"]))
      at(pad, bottom - layout.height) { layout.draw(this) }
      return
    }
    val what = next.getString("kind")
    val tone = next.getString("tone")
    drawRoundRect(pad, pad, pad + 38f, pad + 38f, 12.5f, 12.5f, fill(colors["${what}Tile"]))
    val icon = if (what == "cover") R.drawable.kete_widget_cover else R.drawable.kete_widget_care
    context.getDrawable(icon)?.mutate()?.let {
      it.setTint(colors["${what}Ink"])
      it.setBounds(0, 0, 20, 20)
      at(pad + 9f, pad + 9f) { it.draw(this) }
    }

    val left = next.getString("left")
    val words = paint(bold, 13.5f, colors[tone])
    shrink(words, left, right - pad - 38f - 6f - 20f)
    val pill = right - words.measureText(left) - 20f
    drawRoundRect(pill, pad + 5f, right, pad + 33f, 14f, 14f, fill(colors["${tone}Tint"]))
    drawText(left, pill + 10f, pad + 24f, words)

    val lit = next.getInt("ticks")
    val total = next.getInt("total")
    row(RectF(pad, bottom - 15f, right, bottom), total, colors["off"]) {
      if (it < lit) colors["tick"] else null
    }
    // A little smaller on one line reads better than "60,000" and "km service" on two.
    val title = next.getString("title")
    val ink = paint(bold, 16f, colors["ink"], tracking = -0.02f)
    val room = (right - pad) / ink.measureText(title)
    if (room in 0.9f..1f) ink.textSize *= room * 0.99f
    val layout = wrapped(title, ink)
    at(pad, bottom - 15f - 7f - layout.height) { layout.draw(this) }
  }

  private fun Canvas.month(month: JSONObject, colors: Colors) {
    panel(colors["card"])
    val support = paint(text, 14f, colors["ink2"])
    val perKm = if (month.isNull("perKm")) "" else month.getString("perKm")
    val start = right - support.measureText(perKm)
    drawText(perKm, start, pad + 13f, support)
    line(month.getString("title"), pad, pad + 13f, start - 8f, paint(bold, 16f, colors["ink"]))

    val small = paint(wide, 21f, colors["ink2"])
    val base = pad + 13f + 38f
    drawText("RM", pad, base, small)
    val sen = ".${month.getString("sen")}"
    val end = line(
      month.getString("rm"), pad + small.measureText("RM") + 1f, base,
      right - small.measureText(sen), paint(wide, 36f, colors["ink"], tracking = -0.045f))
    drawText(sen, end + 1f, base, small)

    val groups = month.getJSONArray("groups").let { all ->
      List(all.length()) { all.getJSONObject(it) }
    }
    val runs = groups.flatMap { g -> List(g.getInt("ticks")) { colors[g.getString("group")] } }
    val floor = bottom - 16f - 9f
    val tall = min(30f, floor - base - 10f)
    row(RectF(pad, floor - tall, right, floor), month.getInt("total"), colors["off"]) {
      runs.getOrNull(it)
    }

    val legend = paint(text, 13f, colors["ink"])
    val gaps = groups.size * 8.5f + (groups.size - 1).coerceAtLeast(0) * 12f
    shrink(legend, groups.joinToString("") { it.getString("label") }, right - pad - gaps)
    var x = pad
    for (group in groups) {
      val color = fill(colors[group.getString("group")])
      drawRoundRect(x, bottom - 12f, x + 3.5f, bottom, 1.75f, 1.75f, color)
      drawText(group.getString("label"), x + 8.5f, bottom - 1.5f, legend)
      x += 8.5f + legend.measureText(group.getString("label")) + 12f
    }
  }

  /** As large as the box lets it be, standing on its floor. After `HalfDial` in Pieces.swift. */
  private fun Canvas.halfDial(box: RectF, fraction: Float, on: Int, off: Int) {
    val ticks = 40
    val radius = min(box.width() / 2 - 1.2f, (box.height() - 1.2f) / 1.1f)
    if (radius < 12f) return
    val hub = radius * 0.1f
    val lit = if (fraction > 0) (fraction * ticks + 0.001f).toInt() + 1 else 0
    val pen = stroke(on, 2.4f)
    at(box.centerX(), box.bottom - hub) {
      for (i in 0..ticks) {
        val angle = PI + i.toDouble() / ticks * PI
        val x = cos(angle).toFloat()
        val y = sin(angle).toFloat()
        val inner = radius * (1 - if (i % (ticks / 2) == 0) 0.23f else 0.14f)
        pen.color = if (i < lit) on else off
        drawLine(radius * x, radius * y, inner * x, inner * y, pen)
      }
      rotate(fraction * 180f)
      drawPath(
        Path().apply {
          moveTo(-hub * 0.94f, -hub * 0.36f)
          lineTo(-radius * 0.7f, -0.9f)
          lineTo(-radius * 0.7f, 0.9f)
          lineTo(-hub * 0.94f, hub * 0.36f)
          close()
        },
        fill(on),
      )
      drawCircle(0f, 0f, hub * 0.68f, stroke(on, hub * 0.64f))
    }
  }

  private fun Canvas.row(box: RectF, total: Int, off: Int, color: (Int) -> Int?) {
    val pen = stroke(off, 2.6f)
    val step = (box.width() - 2.6f) / (total - 1)
    for (i in 0 until total) {
      pen.color = color(i) ?: off
      val x = box.left + 1.3f + i * step
      drawLine(x, box.top + 1.3f, x, box.bottom - 1.3f, pen)
    }
  }

  /** Draws text no wider than it may be, and says where it ended. */
  private fun Canvas.line(words: String, x: Float, y: Float, end: Float, paint: TextPaint): Float {
    shrink(paint, words, end - x)
    drawText(words, x, y, paint)
    return x + paint.measureText(words)
  }

  private fun shrink(paint: TextPaint, words: String, room: Float) {
    val needs = paint.measureText(words)
    if (needs > room && room > 0) paint.textSize *= room / needs
  }

  private fun wrapped(words: String, paint: TextPaint): StaticLayout =
    StaticLayout.Builder.obtain(words, 0, words.length, paint, (right - pad).toInt())
      .setAlignment(Layout.Alignment.ALIGN_NORMAL)
      .setIncludePad(false)
      .setMaxLines(2)
      .setEllipsize(TextUtils.TruncateAt.END)
      .build()

  private inline fun Canvas.at(x: Float, y: Float, draw: Canvas.() -> Unit) {
    save()
    translate(x, y)
    draw()
    restore()
  }

  private fun paint(font: Typeface, size: Float, ink: Int, tracking: Float = 0f) =
    TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
      typeface = font
      textSize = size
      color = ink
      letterSpacing = tracking
    }

  private fun fill(ink: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink }

  private fun stroke(ink: Int, thick: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = thick
    strokeCap = Paint.Cap.ROUND
    color = ink
  }
}
