package org.unividuell.countdown.core.community.internal

/**
 * A member's tag for the trophy: pen strokes on its upper face, in 1/100 mm, seen from above.
 * Origin is the middle of the field, x to the right, y outward.
 *
 * [strokes] holds centre lines as `x, y, x, y, …`, one point for a dot. [webs] holds the bridges
 * that keep enclosed shapes in the stencil, as `x1, y1, x2, y2`; the browser places them.
 */
data class TagDrawing(val version: Int, val strokes: List<List<Int>>, val webs: List<List<Int>>) {

    fun validate() {
        require(version == 1) { "Unknown drawing version" }

        require(strokes.size in 1..MAX_STROKES) { "A tag has 1 to $MAX_STROKES strokes" }
        require(strokes.all { it.isNotEmpty() && it.size % 2 == 0 }) { "A stroke is a list of points" }
        require(strokes.sumOf { it.size / 2 } <= MAX_POINTS) { "A tag has at most $MAX_POINTS points" }
        require(strokes.all { PEN_FIELD.holds(it) }) { "A stroke leaves the field" }

        require(webs.size <= MAX_WEBS) { "A tag has at most $MAX_WEBS webs" }
        require(webs.all { it.size == 4 && WEB_FIELD.holds(it) }) { "A web leaves the field" }
    }

    /** Part of the ring: straight sides at ±[halfWidth], arcs at [inner] and [outer] around the axis. */
    private class Field(private val halfWidth: Long, private val inner: Long, private val outer: Long) {

        fun holds(points: List<Int>): Boolean = points.chunked(2).all { (x, y) -> holds(x = x.toLong(), y = y.toLong()) }

        private fun holds(x: Long, y: Long): Boolean {
            if (x !in -halfWidth..halfWidth || y !in -outer..outer) return false

            val fromAxis = y + RING_CENTRE
            return x * x + fromAxis * fromAxis in inner * inner..outer * outer
        }
    }

    private companion object {
        const val MAX_STROKES = 200
        const val MAX_POINTS = 4000
        const val MAX_WEBS = 100

        /** From the ring's axis to the middle of the field. */
        const val RING_CENTRE = 4190L

        /** Where the middle of the 2.5 mm pen may go; the frontend's `inField`, one set of vectors. */
        val PEN_FIELD = Field(halfWidth = 1625, inner = 3355, outer = 5025)

        /** Webs reach a little past the strokes they cross. */
        val WEB_FIELD = Field(halfWidth = 1800, inner = 3200, outer = 5200)
    }
}
