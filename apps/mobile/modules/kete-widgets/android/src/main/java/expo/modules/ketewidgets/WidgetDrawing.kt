package expo.modules.ketewidgets

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.graphics.PathParser
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** Where the system's own countdown goes, in dp from the start and the bottom. */
class ClockPlace(val until: Long, val x: Float, val fromBottom: Float, val size: Float)

private const val YELLOW = 0xFFFFCB05.toInt()
private const val INK = 0xFF15181D.toInt()
private const val ASPHALT = 0xFF343A43.toInt()

/**
 * One widget as a picture. A dial or a road cannot be made of the views Android lets a
 * widget have, and drawing the rest beside it keeps them all in the app's own type. The
 * same nine as modules/kete-widgets/ios/drawing, stretched to whatever the launcher gives.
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
  /** On a home screen that runs the countdown itself, so its place is left empty. */
  private val live: Boolean,
) {
  /**
   * As sharp as the screen, until day and night together would be more picture than
   * Android lets a widget hold: one and a half screens.
   */
  private val dp = context.resources.displayMetrics.let {
    min(it.density, sqrt(0.6f * it.widthPixels * it.heightPixels / (across * down)))
  }
  private val pad = 16f
  private val right = across - pad
  private val bottom = down - pad
  private val beside = across > down * 1.45f
  private val large = !beside && across > 230f && down > 250f
  /** Pressed flat, it keeps the figure and lets go of what is around it. */
  private val flat = down < 140f

  private val wide = font(R.font.ketewide_semibold)
  private val bold = font(R.font.ketetext_semibold)
  private val text = font(R.font.ketetext_regular)
  private val narrow = font(R.font.ketenarrow_medium)
  private val narrowBold = font(R.font.ketenarrow_semibold)
  private val badge = font(R.font.keteplate_bold)

  private fun font(id: Int): Typeface = context.resources.getFont(id)

  private val bays get() =
    if (beside) min(across * 0.51f, 220f) else min(across * 0.37f, 86f)
  private val until: Long? = page?.takeIf { kind == Kind.PARKED && !it.locked }?.parked
    ?.takeIf { !it.isNull("until") }?.getLong("until")
  private val over = until != null && until <= page!!.at
  /** Null unless there is a time to count down to. */
  val clock: ClockPlace? =
    // Seven figures and colons are about four times as wide as they are tall.
    until?.takeIf { !over && live }
      ?.let { ClockPlace(it, pad, pad + 17f, min(18f, (across - bays - 8f - pad) / 4f)) }

  fun spoken(): String {
    val day = page?.day ?: return context.getString(R.string.kete_widget_open)
    if (page.locked) return "Kete Pro"
    val said: List<String?> = when (kind) {
      Kind.DIAL -> listOf(day.getJSONObject("dial").getString("longLine"))
      Kind.NEXT -> day.optJSONObject("next")
        ?.let { listOf(it.getString("title"), it.getString("left")) } ?: listOf(page.nothingDue)
      Kind.MONTH -> day.getJSONObject("month").let {
        listOf(it.getString("title"), "RM${it.getString("rm")}.${it.getString("sen")}")
      }
      Kind.CAR -> listOf(page.vehicle.getString("name")) + figure(day.optJSONObject("car"))
      Kind.TANK -> day.optJSONObject("tank").let { figure(it) + it?.text("also") }
      Kind.ODOMETER -> day.optJSONObject("odometer")
        .let { listOf(it?.text("label"), it?.text("value"), it?.text("line")) }
      Kind.PRICES -> day.optJSONObject("prices").let { prices ->
        (prices?.optJSONArray("rows")?.objects() ?: emptyList())
          .map { "${it.getString("name")} RM${it.getString("price")}" } + prices?.text("note")
      }
      Kind.PARKED -> page.parked
        ?.let { listOf(it.text("title"), it.text("where"), it.text("untilLine") ?: it.text("since")) }
        ?: page.document.optJSONObject("notParked").let { listOf(it?.text("title"), it?.text("line")) }
      Kind.LOG -> listOf(context.getString(R.string.kete_widget_log))
    }
    return said.filterNotNull().joinToString(", ")
  }

  private fun figure(of: JSONObject?): List<String?> =
    listOf(of?.text("label"), of?.let { "${it.getString("value")} ${it.getString("unit")}" })

  fun bitmap(night: Boolean): Bitmap {
    val bitmap = Bitmap.createBitmap(
      (across * dp).toInt(), (down * dp).toInt(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.scale(dp, dp)
    // A road and a parking bay run to the edge, and stop at its corners.
    val radius = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      context.resources.getDimension(android.R.dimen.system_app_widget_background_radius) /
        context.resources.displayMetrics.density
    } else {
      22f
    }
    canvas.draw(night)
    // Cut off last and not clipped first, because the edge of a clip is not smoothed.
    canvas.drawPath(
      Path().apply {
        fillType = Path.FillType.EVEN_ODD
        addRect(-1f, -1f, across + 1f, down + 1f, Path.Direction.CW)
        addRoundRect(RectF(0f, 0f, across, down), radius, radius, Path.Direction.CW)
      },
      fill(Color.BLACK).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) },
    )
    return bitmap
  }

  private fun Canvas.draw(night: Boolean) {
    val skin = page?.skin(night)
    // A page left before a widget existed has nothing for it, and says to open the app.
    if (page == null || skin == null) return open(night)
    drawColor(skin.panel)
    val day = page.day
    val what = day.optJSONObject(kind.key)
    when {
      page.locked -> locked(skin)
      kind == Kind.DIAL -> dial(day.getJSONObject("dial"), skin)
      kind == Kind.NEXT -> next(what, skin)
      kind == Kind.MONTH ->
        if (page.receipt) receipt(day.getJSONObject("month"), skin)
        else month(day.getJSONObject("month"), skin)
      kind == Kind.CAR -> car(what, skin)
      kind == Kind.PARKED -> parked(skin)
      kind == Kind.LOG -> log(skin)
      what == null -> open(night)
      kind == Kind.TANK -> tank(what, skin)
      kind == Kind.ODOMETER -> odometer(what, skin)
      else -> prices(what, skin)
    }
  }

  // Pieces ------------------------------------------------------------------------------

  private fun Canvas.open(night: Boolean) {
    drawColor(Color.parseColor(if (night) "#1B1F25" else "#FFFFFF"))
    val off = Color.parseColor(if (night) "#3C434D" else "#CBD0D7")
    val words = paint(bold, 15f, Color.parseColor(if (night) "#A9B1BB" else "#565E68"))
    val wide = min(130f, across - 2 * pad)
    val tall = min(wide / 2 * 1.1f, down - 2 * pad - 30f)
    val top = (down - tall - 30f) / 2
    halfDial(RectF((across - wide) / 2, top, (across + wide) / 2, top + tall), 0f, off, off)
    val label = context.getString(R.string.kete_widget_open)
    drawText(label, (across - words.measureText(label)) / 2, top + tall + 26f, words)
  }

  /** A Pro widget on the phone of somebody without it: their vehicle under a cover. */
  private fun Canvas.locked(skin: Skin) {
    page!!.picture("side")?.let {
      val wide = min(across - 24f, 230f)
      picture(it, across - 12f - wide, down - 12f, wide, faint = true)
    }
    tile(page.icon("lock"), null, skin, pad, pad, 34f)
    line("Kete Pro", pad, pad + 34f + 22f, right, paint(bold, 16f, skin.ink))
  }

  /** Stands on `floor`, `wide` across. Returns how tall it is. */
  private fun Canvas.picture(
    image: Bitmap, x: Float, floor: Float, wide: Float, faint: Boolean = false,
  ): Float {
    val tall = wide * image.height / image.width
    val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    if (faint) {
      paint.colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
      paint.alpha = 60
    }
    drawBitmap(image, null, RectF(x, floor - tall, x + wide, floor), paint)
    return tall
  }

  /** The plate off the vehicle (src/ui/Plate.tsx), without the flag. */
  private fun Canvas.plate(x: Float, top: Float, tall: Float, most: Float, end: Boolean = false) {
    val electric = page!!.vehicle.optBoolean("evPlate")
    val black = 0xFF0B0C0E.toInt()
    val words = page.vehicle.getString("plate")
    val ink = paint(
      font(if (electric) R.font.keteplate_electric else R.font.keteplate_road), tall * 0.8f,
      if (electric) black else Color.WHITE)
    val strip = if (electric) tall * 0.36f else 0f
    shrink(ink, words, most - strip - tall * 0.6f)
    val wide = strip + tall * 0.6f + ink.measureText(words)
    val left = if (end) x - wide else x
    val box = RectF(left, top, left + wide, top + tall)
    val round = tall * 0.19f
    drawRoundRect(box, round, round, fill(if (electric) Color.WHITE else black))
    save()
    clipPath(Path().apply { addRoundRect(box, round, round, Path.Direction.CW) })
    drawRect(left, top, left + strip, top + tall, fill(0xFF8DBF22.toInt()))
    restore()
    drawRoundRect(
      box, round, round,
      if (electric) stroke(black, 1.2f) else stroke(0x33FFFFFF, 0.8f))
    // Capitals are 70% of the size, and stand in the middle.
    drawText(words, left + strip + tall * 0.3f, top + tall / 2 + ink.textSize * 0.35f, ink)
  }

  @SuppressLint("RestrictedApi")
  private fun Canvas.icon(path: String?, x: Float, y: Float, size: Float, ink: Int) {
    val shape = path?.let { runCatching { PathParser.createPathFromPathData(it) }.getOrNull() }
      ?: return
    at(x, y) {
      scale(size / 256f, size / 256f)
      drawPath(shape, fill(ink))
    }
  }

  private fun Canvas.tile(
    icon: String?, group: String?, skin: Skin, x: Float, y: Float, size: Float,
    wide: Float = size, round: Float = size * 0.33f, mark: Float = size * 0.53f,
  ) {
    val colored = group != null && skin.colorful
    drawRoundRect(
      x, y, x + wide, y + size, round, round,
      fill(if (colored) skin.card["${group}Tile"] else skin.quiet))
    icon(
      icon, x + (wide - mark) / 2, y + (size - mark) / 2, mark,
      if (colored) skin.card["${group}Ink"] else skin.ink)
  }

  /** A figure with its unit beside it. Returns where it ended. */
  private fun Canvas.figure(
    value: String, unit: String, x: Float, base: Float, end: Float, size: Float, skin: Skin,
    ink: Int = skin.ink,
  ): Float {
    val small = paint(wide, size * 0.45f, skin.ink2)
    val big = paint(wide, size, ink, tracking = -0.05f)
    val gap = size * 0.08f
    val needs = big.measureText(value) + gap + small.measureText(unit)
    if (needs > end - x) {
      val by = (end - x) / needs
      big.textSize *= by
      small.textSize *= by
    }
    drawText(value, x, base, big)
    val at = x + big.measureText(value) + gap
    drawText(unit, at, base, small)
    return at + small.measureText(unit)
  }

  // Dial --------------------------------------------------------------------------------

  private fun Canvas.dial(dial: JSONObject, skin: Skin) {
    val column = if (beside) pad + min(130f, across * 0.36f) else right
    line(dial.getString("label"), pad, pad + 12f, column, paint(bold, 13f, skin.ink2))
    val number = min(56f, min(across, down) * 0.24f)
    val base = pad + 16f + number * 0.84f
    figure(dial.getString("value"), dial.getString("unit"), pad, base, column, number, skin)
    val car = if (beside) page!!.picture("side") else null
    val fraction = dial.getDouble("fraction").toFloat()
    if (!beside) return halfDial(RectF(pad, base + 9f, right, bottom), fraction, skin.on, skin.off)
    dial.text("detail")?.let { line(it, pad, base + 19f, column, paint(text, 13.5f, skin.ink2)) }
    if (!flat) plate(pad, bottom - 23f, 23f, column - pad)
    dash(RectF(column + 10f, pad - 2f, right, down - 14f), fraction, skin, car, 1.62f)
  }

  /** The dash: a dial with the vehicle parked in front of it (src/features/dash/DialPanel.tsx). */
  private fun Canvas.dash(box: RectF, fraction: Float, skin: Skin, car: Bitmap?, share: Float) {
    val radius = min(box.width() / 2, box.height() - 12f)
    if (radius < 20f) return
    scale(box.centerX(), box.bottom - 12f, radius, fraction, skin)
    if (car == null) return
    // From the front it is as tall as it is wide, and stays under the dial.
    val wide = min(radius * share, radius * 0.86f * car.width / car.height)
    picture(car, box.centerX() - wide / 2, box.bottom, wide)
  }

  private fun Canvas.scale(x: Float, y: Float, radius: Float, fraction: Float, skin: Skin) {
    val ticks = 60
    val lit = lit(fraction, ticks)
    val pen = stroke(skin.on, max(1.6f, radius * 0.019f))
    val r = radius - 2f
    at(x, y) {
      for (i in 0..ticks) {
        val angle = PI + i.toDouble() / ticks * PI
        val inner = r * (1 - if (i % (ticks / 2) == 0) 0.132f else 0.076f)
        val (dx, dy) = cos(angle).toFloat() to sin(angle).toFloat()
        pen.color = if (i < lit) skin.on else skin.off
        drawLine(r * dx, r * dy, inner * dx, inner * dy, pen)
      }
      rotate(fraction * 180f)
      drawPath(
        Path().apply {
          moveTo(-r * 0.42f, -1.7f)
          lineTo(-r * 0.8f, -0.8f)
          lineTo(-r * 0.8f, 0.8f)
          lineTo(-r * 0.42f, 1.7f)
          close()
        },
        fill(skin.on),
      )
    }
  }

  private fun lit(fraction: Float, ticks: Int): Int =
    if (fraction > 0) (fraction * ticks + 0.001f).toInt() + 1 else 0

  /** As large as the box lets it be, standing on its floor. After `HalfDial` in Pieces.swift. */
  private fun Canvas.halfDial(box: RectF, fraction: Float, on: Int, off: Int) {
    val ticks = 40
    val radius = min(box.width() / 2 - 1.2f, (box.height() - 1.2f) / 1.1f)
    if (radius < 12f) return
    val hub = radius * 0.1f
    val lit = lit(fraction, ticks)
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

  // Next up -----------------------------------------------------------------------------

  private fun Canvas.next(next: JSONObject?, skin: Skin) {
    val car = page!!.picture("side")
    if (next == null) {
      if (car != null) {
        val wide = min(across - 24f, if (beside) 190f else 180f)
        picture(car, across - 12f - wide, down - 12f, wide)
      }
      val layout = wrapped(page.nothingDue, paint(bold, 16f, skin.ink2))
      at(pad, pad) { layout.draw(this) }
      return
    }
    val what = next.getString("kind")
    val tone = next.getString("tone")
    val icon = page.icon(what)
    val left = next.getString("left")
    val words = paint(bold, 13.5f, if (skin.colorful) skin.card[tone] else skin.ink)
    // Pressed flat there is no room for the icon, and how long is left takes its place.
    val bare = flat && !beside
    shrink(words, left, if (bare) right - pad - 20f else (right - pad - 64f) * if (beside) 0.45f else 1f)
    val long = words.measureText(left) + 20f
    val pill = if (bare) pad else right - long
    val size = if (beside) 34f else 38f
    val top = if (bare) pad else pad + (size - 28f) / 2
    if (!bare) tile(icon, what, skin, pad, pad, size)
    drawRoundRect(
      pill, top, pill + long, top + 28f, 14f, 14f,
      fill(if (skin.colorful) skin.card["${tone}Tint"] else skin.quiet))
    drawText(left, pill + 10f, top + 19f, words)
    val title = next.getString("title")
    val lit = next.getInt("ticks")
    val total = max(1, next.getInt("total"))

    if (beside) {
      line(title, pad + size + 10f, pad + 23f, pill - 10f, paint(bold, 17f, skin.ink, -0.02f))
      // The way there, with the vehicle as far along it as it has come.
      val road = down - 30f
      drawRect(0f, road, across, down, fill(ASPHALT))
      drawLine(-6f, road + 18.6f, across, road + 18.6f, stroke(0xBFFFFFFF.toInt(), 2.2f).apply {
        strokeCap = Paint.Cap.BUTT
        pathEffect = DashPathEffect(floatArrayOf(15f, 11f), 0f)
      })
      milestone(icon, across - 45f, road + 6f)
      if (car != null) {
        val wide = min(across * 0.36f, (road - pad - size - 8f + 14f) * car.width / car.height)
        val way = across - wide - 31f - 30f
        picture(car, 10f + way * lit / total, road + 17f, wide)
      }
      return
    }

    row(RectF(pad, bottom - 15f, right, bottom), total, skin.off) {
      if (it < lit) skin.on else null
    }
    if (bare) {
      line(title, pad, bottom - 24f, right, paint(bold, 16f, skin.ink))
      return
    }
    // A little smaller on one line reads better than "60,000" and "km service" on two.
    val ink = paint(bold, 16f, skin.ink, tracking = -0.02f)
    val room = (right - pad) / ink.measureText(title)
    if (room in 0.9f..1f) ink.textSize *= room * 0.99f
    val layout = wrapped(title, ink)
    at(pad, bottom - 15f - 7f - layout.height) { layout.draw(this) }
  }

  /** The stone at the roadside, 31 wide and 40 tall: a yellow top, and white under it. */
  private fun Canvas.milestone(icon: String?, x: Float, floor: Float) {
    val (w, h) = 31f to 40f
    val stone = Path().apply {
      addRoundRect(
        RectF(x, floor - h, x + w, floor),
        floatArrayOf(w / 2, w / 2, w / 2, w / 2, 0f, 0f, 0f, 0f), Path.Direction.CW)
    }
    drawPath(stone, fill(YELLOW))
    drawRect(x, floor - h + w * 0.86f, x + w, floor, fill(Color.WHITE))
    drawPath(stone, stroke(Skin.fade(INK, 0.14f), 1f))
    icon(icon, x + w * 0.22f, floor - h + w * 0.18f, w * 0.56f, INK)
  }

  // This month --------------------------------------------------------------------------

  private fun Canvas.month(month: JSONObject, skin: Skin) {
    val small = !beside && !large
    val support = paint(text, if (small) 13f else 14f, skin.ink2)
    val perKm = month.text("perKm") ?: ""
    val start = if (small) right else right - support.measureText(perKm)
    if (!small) drawText(perKm, start, pad + 13f, support)
    line(
      month.getString("title"), pad, pad + 13f, start - 8f,
      if (small) paint(bold, 14f, skin.ink2) else paint(bold, 16f, skin.ink))

    val size = if (large) 44f else min(36f, min(down * 0.22f, across * 0.18f))
    val base = pad + 15f + size
    amount(month, base, size, skin)

    val groups = month.getJSONArray("groups").objects()
    val full = month.getInt("total")
    val total = if (small) full / 2 else full
    val runs = groups.flatMapIndexed { i, g ->
      val lit = g.getInt("ticks")
      val some = if (lit == 0) 0 else max(1, (lit * total / full.toFloat()).roundToInt())
      List(some) { skin.group(g.getString("group"), i) }
    }
    if (large) {
      row(RectF(pad, base + 16f, right, base + 48f), total, skin.off) { runs.getOrNull(it) }
      val top = base + 60f
      val each = min(50f, (bottom - top) / max(1, groups.size))
      val electric = page!!.vehicle.optBoolean("electric")
      groups.forEachIndexed { i, g ->
        val group = g.getString("group")
        val middle = bottom - each * (groups.size - i - 0.5f)
        val mark = min(32f, each - 5f)
        val icon = page.icon(if (electric && group == "fuel") "charge" else group)
        tile(icon, group, skin, pad, middle - mark / 2, mark)
        val ink = paint(bold, 15f, skin.ink)
        val paid = g.text("amount") ?: ""
        val at = right - ink.measureText(paid)
        drawText(paid, at, middle + 5f, ink)
        line(g.getString("label"), pad + mark + 10f, middle + 5f, at - 8f, paint(bold, 15f, skin.ink))
      }
      return
    }

    if (small) line(perKm, pad, bottom - 2f, right, support)
    val floor = if (small) bottom - 22f else if (flat) bottom else bottom - 16f - 9f
    val tall = min(30f, floor - base - 10f)
    row(RectF(pad, floor - tall, right, floor), total, skin.off) { runs.getOrNull(it) }
    if (small || flat) return
    val legend = paint(text, 13f, skin.ink)
    val gaps = groups.size * 8.5f + (groups.size - 1).coerceAtLeast(0) * 12f
    shrink(legend, groups.joinToString("") { it.getString("label") }, right - pad - gaps)
    var x = pad
    groups.forEachIndexed { i, group ->
      val color = fill(skin.group(group.getString("group"), i))
      drawRoundRect(x, bottom - 12f, x + 3.5f, bottom, 1.75f, 1.75f, color)
      drawText(group.getString("label"), x + 8.5f, bottom - 1.5f, legend)
      x += 8.5f + legend.measureText(group.getString("label")) + 12f
    }
  }

  private fun Canvas.amount(month: JSONObject, base: Float, size: Float, skin: Skin) {
    val small = paint(wide, size * 0.58f, skin.ink2)
    val big = paint(wide, size, skin.ink, tracking = -0.045f)
    val rm = month.getString("rm")
    val sen = ".${month.getString("sen")}"
    val needs = small.measureText("RM") + big.measureText(rm) + small.measureText(sen) + 2f
    if (needs > right - pad) {
      small.textSize *= (right - pad) / needs
      big.textSize *= (right - pad) / needs
    }
    drawText("RM", pad, base, small)
    val x = pad + small.measureText("RM") + 1f
    drawText(rm, x, base, big)
    drawText(sen, x + big.measureText(rm) + 1f, base, small)
  }

  /** The month as the app prints it (src/ui/Receipt.tsx), feeding out of the top. */
  private fun Canvas.receipt(month: JSONObject, skin: Skin) {
    val small = !beside && !large
    val side = if (small) 10f else 22f
    val foot = down - 12f
    val teeth = max(1, ((across - 2 * side) / 12f).toInt())
    val step = (across - 2 * side) / teeth / 2
    drawPath(
      Path().apply {
        moveTo(across - side, 0f)
        lineTo(side, 0f)
        lineTo(side, foot - 6f)
        for (i in 0 until teeth) {
          lineTo(side + (i * 2 + 1) * step, foot)
          lineTo(side + (i * 2 + 2) * step, foot - 6f)
        }
        close()
      },
      fill(skin.card["paper"]),
    )
    drawRect(0f, 0f, across, 5f, fill(0x29000000))
    val dark = skin.card["paperInk"]
    val faint = skin.card["paperInk2"]
    val size = if (large) 17f else 14f
    val (x, end) = side + 14f to across - side - 14f
    var y = 14f + size * 0.86f
    fun pair(left: String, value: String, face: Typeface = narrow, ink: Int = dark) {
      val paint = paint(narrow, size, ink)
      val at = end - paint.measureText(value)
      drawText(value, at, y, paint)
      line(left, x, y, at - 6f, paint(face, size, dark))
    }
    pair(
      month.getString("title").uppercase(),
      if (small) "" else page!!.vehicle.getString("plate"), narrowBold, faint)
    val dashes = stroke(Skin.fade(faint, 0.5f), 1.2f).apply {
      strokeCap = Paint.Cap.BUTT
      pathEffect = DashPathEffect(floatArrayOf(4f, 4f), 0f)
    }
    y += if (large) 14f else 8f
    drawLine(x, y, end, y, dashes)
    val rows = if (large) {
      month.getJSONArray("groups").objects().map { it.getString("label") to (it.text("amount") ?: "") }
    } else {
      month.getJSONArray("short").getJSONArray(if (small) 0 else 1).objects()
        .map { it.getString("label") to it.getString("value") }
    }
    val bars = if (large) 42f else 0f
    val sum = if (large) 32f else 23f
    val last = foot - 16f - bars
    val each = min(size * if (large) 1.9f else 1.2f, (last - sum - 6f - y) / max(1, rows.size))
    y += if (large) size * 0.3f else 0f
    for ((label, value) in rows) {
      y += each
      pair(label, value)
    }
    drawLine(x, last - sum - 3f, end, last - sum - 3f, dashes)
    val rm = "RM${month.getString("rm")}.${month.getString("sen")}"
    val bigInk = paint(narrowBold, sum, dark)
    shrink(bigInk, rm, end - x)
    val at = end - bigInk.measureText(rm)
    drawText(rm, at, last, bigInk)
    if (!small) month.text("perKm")?.let { line(it, x, last, at - 8f, paint(narrow, size, faint)) }
    if (large) barcode(page!!.vehicleId, RectF(x, last + 10f, end, last + 42f), dark)
  }

  /** Bars from an id. Decoration: nothing reads it. */
  private fun Canvas.barcode(seed: String, box: RectF, ink: Int) {
    val bars = mutableListOf<Pair<Int, Int>>()
    var x = 0
    for (i in 0 until 64) {
      val code = seed[i % seed.length].code + i * 7
      val thick = 1 + code % 3
      bars += x to thick
      x += thick + 1 + (code shr 2) % 3
    }
    val unit = box.width() / x
    for ((at, thick) in bars) {
      val left = box.left + at * unit
      drawRect(left, box.top, left + thick * unit, box.bottom, fill(ink))
    }
  }

  // My vehicle --------------------------------------------------------------------------

  private fun Canvas.car(car: JSONObject?, skin: Skin) {
    val vehicle = page!!.vehicle
    val picture = page.picture("turned")
    val name = vehicle.getString("name")
    if (large) {
      val dial = page.day.getJSONObject("dial")
      line(dial.getString("label"), pad, pad + 13f, right - 110f, paint(bold, 14f, skin.ink2))
      figure(dial.getString("value"), dial.getString("unit"), pad, pad + 52f, right, 42f, skin)
      plate(right, pad, 25f, 100f, end = true)
      dash(
        RectF(pad, pad + 40f, right, bottom - 46f), dial.getDouble("fraction").toFloat(), skin,
        picture, 1.56f)
      val facts = page.day.optJSONArray("facts")?.objects() ?: emptyList()
      val column = (right - pad + 12f) / max(1, facts.size)
      facts.forEachIndexed { i, fact ->
        val x = pad + i * column
        line(fact.getString("value"), x, bottom - 18f, x + column - 12f, paint(bold, 15f, skin.ink))
        line(fact.getString("label"), x, bottom - 1f, x + column - 12f, paint(text, 12f, skin.ink2))
      }
      return
    }
    val aspect = picture?.let { it.width / it.height.toFloat() } ?: 2f
    if (beside) {
      val wide = min(across * 0.64f, down * 0.78f * aspect)
      picture?.let { picture(it, across - wide - 4f, down - 12f, wide) }
      val column = pad + max(116f, across - wide - 36f)
      line(name, pad, pad + 14f, column, paint(bold, 16f, skin.ink))
      if (car != null) {
        line(car.getString("label"), pad, pad + 31f, column, paint(text, 13.5f, skin.ink2))
        figure(car.getString("value"), car.getString("unit"), pad, pad + 66f, column, 34f, skin)
      }
      if (!flat) plate(pad, bottom - 23f, 23f, column - pad)
      return
    }
    // On the floor of the widget, and a little off its edge when it is larger than it.
    val top = if (car == null) pad + 18f else pad + 50f
    val wide = min(across * 1.08f, (down - 12f - top) * aspect)
    val x = if (wide > across) 6f else (across - wide) / 2
    picture?.let { picture(it, x, down - 12f, wide) }
    line(car?.getString("label") ?: name, pad, pad + 12f, right, paint(bold, 13f, skin.ink2))
    if (car != null)
      figure(car.getString("value"), car.getString("unit"), pad, pad + 41f, right, 29f, skin)
  }

  // Tank --------------------------------------------------------------------------------

  /** The vehicle is the gauge: its paint runs out as the tank or the battery does. */
  private fun Canvas.tank(tank: JSONObject, skin: Skin) {
    val low = tank.getBoolean("low")
    val ink = if (low && skin.colorful) skin.card["late"] else skin.ink
    val column = if (beside) pad + min(120f, across * 0.32f) else right
    line(tank.getString("label"), pad, pad + 12f, column, paint(bold, 13f, skin.ink2))
    val size = if (beside) 38f else min(38f, across * 0.18f)
    val base = pad + 15f + size * 0.88f
    figure(tank.getString("value"), tank.getString("unit"), pad, base, column, size, skin, ink)
    if (beside) {
      line(tank.getString("also"), pad, base + 18f, column, paint(text, 13.5f, skin.ink2))
      if (!flat) plate(pad, bottom - 23f, 23f, column - pad)
    }
    val left = if (beside) column + 16f else pad
    val fraction = tank.getDouble("fraction").toFloat()
    val floor = bottom - 18f
    page!!.picture("side")?.let {
      val room = floor - if (beside) pad else base + 6f
      val wide = min(right - left, room * it.width / it.height)
      val x = left + (right - left - wide) / 2
      picture(it, x, floor, wide, faint = true)
      save()
      clipRect(x, 0f, x + wide * fraction, down)
      picture(it, x, floor, wide)
      restore()
    }
    val ends = paint(badge, 11f, skin.ink2)
    drawText("E", left, bottom - 1f, if (low) paint(badge, 11f, ink) else ends)
    drawText("F", right - ends.measureText("F"), bottom - 1f, ends)
    val ticks = if (beside) 37 else 25
    val lit = min(ticks, lit(fraction, ticks - 1))
    row(RectF(left + 13f, bottom - 10f, right - 13f, bottom), ticks, skin.off, 2f) {
      if (it < lit) (if (low) ink else skin.on) else null
    }
  }

  // Odometer ----------------------------------------------------------------------------

  /** The drums behind the glass, with the vehicle they belong to standing on them. */
  private fun Canvas.odometer(odometer: JSONObject, skin: Skin) {
    val under = if (beside) 0f else 22f
    val digits = odometer.text("digits") ?: "------"
    // As tall as they may be while each still stands up.
    val tall = min(min(if (beside) 58f else 46f, down * 0.34f), (right - pad) / digits.length * 1.55f)
    val floor = bottom - under
    val top = floor - tall
    val car = page!!.picture("side")
    val room = top + 5f - if (beside) pad else pad + 16f
    val wide = car?.let {
      min(if (beside) 170f else (right - pad) * 0.86f, room * it.width / it.height)
    } ?: 0f
    val x = if (beside) right - 6f - wide else (across - wide) / 2
    val end = if (beside) x - 8f else right
    line(
      odometer.getString("label"), pad, pad + 12f, end,
      if (beside) paint(bold, 16f, skin.ink) else paint(bold, 13f, skin.ink2))
    odometer.text("line")?.let {
      if (beside) line(it, pad, pad + 31f, end, paint(text, 13.5f, skin.ink2))
      else line(it, pad, bottom - 1f, right, paint(text, 12.5f, skin.ink2))
    }
    val guess = odometer.getBoolean("guess") && odometer.text("digits") != null
    drums(digits, guess, RectF(pad, top, right, floor))
    if (car != null) picture(car, x, top + 4f, wide)
  }

  private fun Canvas.drums(digits: String, guess: Boolean, box: RectF) {
    drawRoundRect(box, 7f, 7f, fill(0xFF07080A.toInt()))
    val each = (box.width() - 4f - 2f * (digits.length - 1)) / digits.length
    val first = digits.indexOfFirst { it != '0' }.let { if (it < 0) digits.length - 1 else it }
    digits.forEachIndexed { i, digit ->
      val last = i == digits.length - 1
      val x = box.left + 2f + i * (each + 2f)
      val drum = RectF(x, box.top + 2f, x + each, box.bottom - 2f)
      val h = drum.height()
      val ink = paint(wide, h * 0.62f, if (last) INK else Color.WHITE)
      if (i < first) ink.alpha = 82
      save()
      clipPath(Path().apply { addRoundRect(drum, 3.5f, 3.5f, Path.Direction.CW) })
      drawRect(drum, fill(if (last) YELLOW else 0xFF23272E.toInt()))
      // Between two numbers while it is a guess.
      val turn = if (last && guess) h * 0.24f else 0f
      for (by in -1..1) {
        val shown = if (digit.isDigit()) ((digit.digitToInt() + by + 10) % 10).toString()
          else if (by == 0) digit.toString() else continue
        drawText(
          shown, drum.centerX() - ink.measureText(shown) / 2,
          drum.centerY() + h * 0.22f + by * h * 0.74f - turn, ink)
      }
      // Round, so it darkens towards the slot it turns in.
      drawRect(drum, Paint().apply {
        shader = LinearGradient(
          0f, drum.top, 0f, drum.bottom,
          intArrayOf(0x9E000000.toInt(), 0, 0x12FFFFFF, 0, 0x9E000000.toInt()),
          floatArrayOf(0f, 0.34f, 0.46f, 0.62f, 1f), Shader.TileMode.CLAMP)
      })
      restore()
    }
    drawRoundRect(box, 7f, 7f, stroke(0x24FFFFFF, 1f))
  }

  // Pump prices -------------------------------------------------------------------------

  /** This week's price in a pump's own digits (src/ui/Pump.tsx). */
  private fun Canvas.prices(prices: JSONObject, skin: Skin) {
    val rows = prices.getJSONArray("rows").objects()
    val note = prices.getString("note")
    if (!beside) {
      val main = rows.find { it.getString("grade") == prices.getString("main") } ?: rows[0]
      nozzle(main.getString("grade"), pad, pad, 30f)
      line(main.getString("name"), pad + 37f, pad + 20f, right, paint(bold, 14f, skin.ink))
      val foot = if (flat) 18f else 34f
      val room = down - 2 * pad - 30f - foot
      val tall = min(60f, min(room - 8f, (right - pad) * 0.4f)).coerceAtLeast(14f)
      val top = pad + 30f + (room - tall) / 2
      display(main.getString("price"), pad, top, tall, skin)
      if (flat) Unit
      else if (main.isNull("change"))
        line(prices.getString("unit"), pad, bottom - 18f, right, paint(text, 13f, skin.ink2))
      else moved(main, pad, bottom - 18f, right, skin)
      line(note, pad, bottom - 1f, right, paint(text, 12.5f, skin.ink2))
      return
    }
    val small = paint(text, 13f, skin.ink2)
    if (!flat) {
      val start = right - small.measureText(note)
      drawText(note, start, pad + 13f, small)
      line(prices.getString("title"), pad, pad + 13f, start - 8f, paint(bold, 16f, skin.ink))
    }
    val column = (right - pad + 14f) / rows.size
    val tall = min(min(48f, down - 122f), (column - 14f) * 0.38f).coerceAtLeast(20f)
    val top = bottom - 24f - tall
    rows.forEachIndexed { i, row ->
      val x = pad + i * column
      nozzle(row.getString("grade"), x, top - 35f, 24f)
      line(row.getString("name"), x + 30f, top - 18f, x + column - 14f, paint(bold, 12.5f, skin.ink))
      display(row.getString("price"), x, top, tall, skin)
      moved(row, x, bottom - 3f, x + column - 14f, skin)
    }
  }

  private fun Canvas.moved(row: JSONObject, x: Float, base: Float, end: Float, skin: Skin) {
    val change = row.text("change")
    if (change == null) {
      drawRoundRect(x, base - 6f, x + 10f, base - 3.5f, 1.25f, 1.25f, fill(skin.off))
      return
    }
    val up = row.getBoolean("up")
    val (tip, foot) = if (up) base - 8f to base - 1f else base - 1f to base - 8f
    drawPath(
      Path().apply {
        moveTo(x + 4f, tip)
        lineTo(x + 8f, foot)
        lineTo(x, foot)
        close()
      },
      fill(skin.ink),
    )
    line(change, x + 13f, base, end, paint(bold, 12.5f, skin.ink))
  }

  private fun Canvas.nozzle(grade: String, x: Float, y: Float, size: Float) {
    val (label, color, ink) = when (grade) {
      "95" -> Triple("95", YELLOW, INK)
      "97" -> Triple("97", 0xFF008055.toInt(), Color.WHITE)
      else -> Triple("D", INK, Color.WHITE)
    }
    val middle = size / 2
    drawCircle(x + middle, y + middle, middle, fill(color))
    if (grade != "95")
      drawCircle(x + middle, y + middle, middle - 0.7f, stroke(0x4DFFFFFF, 1.4f))
    val words = paint(badge, size * 0.42f, ink)
    drawText(
      label, x + middle - words.measureText(label) / 2, y + middle + words.textSize * 0.35f, words)
  }

  private fun Canvas.display(price: String, x: Float, y: Float, tall: Float, skin: Skin) {
    at(x, y) {
      scale(tall / 36f, tall / 36f)
      translate(4f, 0f)
      skew(-0.105f, 0f)
      var at = 0f
      for (digit in price) {
        if (digit == '.') {
          drawRect(at - 3.4f, 32.2f, at, 35.6f, fill(skin.ink))
          at += 7f
          continue
        }
        for ((name, place) in SEGMENTS) {
          val (left, top, flat) = place
          val on = name in (LIT[digit] ?: "")
          val shape = Path()
          ALONG.forEachIndexed { i, (along, off) ->
            val px = at + left + if (flat) along else off
            val py = top + if (flat) off else along * 12.7f / 14.7f
            if (i == 0) shape.moveTo(px, py) else shape.lineTo(px, py)
          }
          shape.close()
          drawPath(shape, fill(if (on) skin.ink else Skin.fade(skin.ink, 0.07f)))
        }
        at += 26f
      }
    }
  }

  // Parked ------------------------------------------------------------------------------

  /** Where it was left, seen from above in its bay, and how long there is. */
  private fun Canvas.parked(skin: Skin) {
    val spot = page!!.parked
    val none = page.document.optJSONObject("notParked")
    val left = across - bays
    bays(left, if (beside) 3 else 1, spot != null)
    val end = left - 8f
    val title = spot?.text("title") ?: none?.text("title") ?: ""
    line(title, pad, pad + 12f, end, paint(bold, 13f, skin.ink2))
    if (spot == null) {
      val layout = wrapped(none?.text("line") ?: "", paint(bold, 15f, skin.ink), end)
      at(pad, bottom - layout.height) { layout.draw(this) }
      return
    }
    spot.text("where")?.let {
      val layout = wrapped(it, paint(wide, if (beside) 24f else 21f, skin.ink, -0.035f), end)
      at(pad, pad + 18f) { layout.draw(this) }
    }
    val support = paint(text, 12.5f, skin.ink2)
    if (until == null) {
      line(spot.getString("since"), pad, bottom - 1f, end, support)
      return
    }
    line(spot.text("untilLine") ?: "", pad, bottom - 1f, end, support)
    if (over) {
      val late = if (skin.colorful) skin.card["late"] else skin.ink
      line(spot.getString("over"), pad, bottom - 19f, end, paint(bold, 15f, late))
    } else if (!live) {
      // A picture of it cannot count, so it says when it was left.
      line(spot.getString("since"), pad, bottom - 19f, end, paint(bold, 14f, skin.ink))
    }
  }

  private fun Canvas.bays(left: Float, count: Int, here: Boolean) {
    val vehicle = page!!.vehicle
    val bay = (across - left) / count
    drawRect(left, 0f, across, down, fill(ASPHALT))
    val white = stroke(0xD9FFFFFF.toInt(), 2.6f).apply { strokeCap = Paint.Cap.BUTT }
    for (i in 0..count) {
      val x = left + i * bay + if (count > 1) 0f else if (i == 0) 5f else -5f
      drawLine(x, 12f, x, down, white)
    }
    val middle = left + (count / 2 + 0.5f) * bay
    if (!here) {
      val words = paint(wide, min(bay * 0.62f, 44f), 0x57FFFFFF)
      drawText("P", middle - words.measureText("P") / 2, down / 2 + words.textSize * 0.4f, words)
      return
    }
    val cycle = vehicle.optBoolean("cycle")
    val image = page.picture(if (cycle) "side" else "top") ?: return
    if (cycle) {
      val long = min(down * 0.62f, 130f)
      at(middle, down / 2 + 6f) {
        rotate(-90f)
        val tall = long * image.height / image.width
        picture(image, -long / 2, tall / 2, long)
      }
      return
    }
    val wide = min(bay * 0.78f, down * 0.86f * image.width / image.height)
    val tall = wide * image.height / image.width
    picture(image, middle - wide / 2, (down + tall) / 2 + 6f, wide)
  }

  // Quick log ---------------------------------------------------------------------------

  /** Four buttons across the lower part. `res/layout/kete_widget.xml` puts the taps over them. */
  private fun Canvas.log(skin: Skin) {
    val actions = page!!.vehicle.optJSONArray("actions")?.objects() ?: emptyList()
    val floor = down * BUTTONS_FROM - 6f
    plate(14f, floor - 10f - 25f, 25f, across * 0.4f)
    page.picture("side")?.let {
      val wide = min(across * 0.42f, (floor - 8f) * it.width / it.height)
      picture(it, across - 20f - wide, floor + 1f, wide)
    }
    drawRoundRect(14f, floor - 1f, across - 14f, floor + 1f, 1f, 1f, fill(skin.off))
    val gap = 8f
    val wide = (across - 28f - gap * 3) / 4
    val top = floor + 11f
    val tall = min(66f, down - 13f - 20f - top)
    actions.forEachIndexed { i, action ->
      val x = 14f + i * (wide + gap)
      val name = if (action.getString("path") == "log/charge") "charge"
        else action.getString("action")
      tile(page.icon(name), action.text("group"), skin, x, top, tall, wide, 14f, 21f)
      val words = paint(bold, 12f, skin.ink)
      val label = action.getString("label")
      shrink(words, label, wide)
      drawText(label, x + (wide - words.measureText(label)) / 2, top + tall + 16f, words)
    }
  }

  // Drawing -----------------------------------------------------------------------------

  private fun Canvas.row(box: RectF, total: Int, off: Int, thick: Float = 2.6f, color: (Int) -> Int?) {
    if (box.height() < thick) return
    val pen = stroke(off, thick)
    val step = (box.width() - thick) / (total - 1)
    for (i in 0 until total) {
      pen.color = color(i) ?: off
      val x = box.left + thick / 2 + i * step
      drawLine(x, box.top + thick / 2, x, box.bottom - thick / 2, pen)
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

  private fun wrapped(words: String, paint: TextPaint, end: Float = right): StaticLayout =
    StaticLayout.Builder.obtain(words, 0, words.length, paint, max(1, (end - pad).toInt()))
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

  private companion object {
    /** How far down the buttons begin: 45 parts to 55 in the layout. */
    const val BUTTONS_FROM = 0.45f
    val LIT = mapOf(
      '0' to "abcdef", '1' to "bc", '2' to "abged", '3' to "abgcd", '4' to "fgbc",
      '5' to "afgcd", '6' to "afgedc", '7' to "abc", '8' to "abcdefg", '9' to "abcdfg")
    /** Where each segment starts, and whether it lies flat. */
    val SEGMENTS = mapOf(
      'a' to Triple(2.65f, 2.1f, true), 'b' to Triple(17.9f, 2.65f, false),
      'c' to Triple(17.9f, 20.65f, false), 'd' to Triple(2.65f, 33.9f, true),
      'e' to Triple(2.1f, 20.65f, false), 'f' to Triple(2.1f, 2.65f, false),
      'g' to Triple(2.65f, 18f, true))
    /** Along a segment, and across it. */
    val ALONG = listOf(
      0f to 0f, 1.55f to -1.55f, 13.15f to -1.55f, 14.7f to 0f, 13.15f to 1.55f, 1.55f to 1.55f)
  }
}
