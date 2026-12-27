package org.unividuell.countdown.core.community

import io.kotest.assertions.throwables.shouldNotThrowAny
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.assertions.withClue
import org.junit.jupiter.api.Test
import org.unividuell.countdown.core.community.internal.TagDrawing
import tools.jackson.module.kotlin.jacksonObjectMapper
import java.io.File

class TagDrawingTest {

    data class Vectors(val inside: List<List<Int>>, val outside: List<List<Int>>)

    /** Relative to the module directory, Maven's working directory. */
    private val vectors =
        jacksonObjectMapper().readValue(File("../shared/trophy-tag/field-vectors.json"), Vectors::class.java)

    private val dot = listOf(0, 0)

    private fun drawing(
        version: Int = 1,
        strokes: List<List<Int>> = listOf(dot),
        webs: List<List<Int>> = emptyList(),
    ) = TagDrawing(version = version, strokes = strokes, webs = webs)

    private fun refuses(drawing: TagDrawing) {
        shouldThrow<IllegalArgumentException> { drawing.validate() }
    }

    @Test
    fun `strokes stay in the field`() {
        vectors.inside.forEach { withClue(it) { shouldNotThrowAny { drawing(strokes = listOf(it)).validate() } } }
        vectors.outside.forEach { withClue(it) { refuses(drawing(strokes = listOf(it))) } }
    }

    @Test
    fun `a coordinate near the integer limit does not overflow into the field`() {
        refuses(drawing(strokes = listOf(listOf(0, Int.MAX_VALUE))))
        refuses(drawing(strokes = listOf(listOf(Int.MIN_VALUE, 0))))
    }

    @Test
    fun `only version 1 is known`() = refuses(drawing(version = 2))

    @Test
    fun `strokes are 1 to 200 lists of whole points`() {
        refuses(drawing(strokes = emptyList()))
        refuses(drawing(strokes = List(201) { dot }))
        refuses(drawing(strokes = listOf(emptyList())))
        refuses(drawing(strokes = listOf(listOf(0, 0, 1))))
    }

    @Test
    fun `points are counted over all strokes`() {
        refuses(drawing(strokes = listOf(List(2 * 2000) { 0 }, List(2 * 2001) { 0 })))
    }

    @Test
    fun `webs are at most 100 lines close to the field`() {
        refuses(drawing(webs = List(101) { listOf(0, 0, 0, 100) }))
        refuses(drawing(webs = listOf(listOf(0, 0, 0))))
        refuses(drawing(webs = listOf(listOf(0, 0, 1805, 0))))
        refuses(drawing(webs = listOf(listOf(0, 0, 1350, -1100))))
        refuses(drawing(webs = listOf(listOf(0, 0, 0, 1011))))
        refuses(drawing(webs = listOf(listOf(0, 0, 0, -991))))
    }

    @Test
    fun `a drawing at every limit passes`() {
        shouldNotThrowAny {
            drawing(
                strokes = List(200) { List(2 * 20) { 0 } },
                webs = List(100) { listOf(0, -990, 1804, 0) },
            ).validate()
        }
    }
}
