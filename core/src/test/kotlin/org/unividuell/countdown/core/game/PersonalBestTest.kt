package org.unividuell.countdown.core.game

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.unividuell.countdown.core.game.internal.JudgedPlay
import org.unividuell.countdown.core.game.internal.PersonalBest
import org.unividuell.countdown.core.game.internal.personalBestOf
import tools.jackson.databind.json.JsonMapper
import java.util.UUID

/** What counts as a personal best in each game, read from a stored play. */
class PersonalBestTest {

    private val mapper = JsonMapper()

    private fun bestOf(
        game: String, qualifies: Boolean = true, deviation: Double = 0.0, stage: Int = 0, outcome: String = "{}",
        timed: Boolean = false,
    ): PersonalBest? = personalBestOf(
        gameType = game,
        play = JudgedPlay(
            roundGameId = UUID.randomUUID(), userId = UUID.randomUUID(), qualifies = qualifies,
            deviation = deviation, stage = stage, outcome = mapper.readTree(outcome),
        ),
        timed = timed,
    )

    private fun lowest(value: Double) = PersonalBest(value = value, higherIsBetter = false)

    private fun highest(value: Double) = PersonalBest(value = value, higherIsBetter = true)

    @Test
    fun `guess-hue takes the distance, also outside the tolerance`() {
        bestOf(game = "guess-hue", qualifies = false, deviation = 38.0) shouldBe lowest(38.0)
    }

    @Test
    fun `spot-object takes the time of a hit in a timed round`() {
        bestOf(game = "spot-object", deviation = 9_000.0, timed = true) shouldBe lowest(9_000.0)
        bestOf(game = "spot-object", deviation = 9_000.0, timed = true, qualifies = false) shouldBe null
        bestOf(game = "spot-object", timed = false) shouldBe null
    }

    @Test
    fun `echo-locate takes the distance, also where the round scored on time`() {
        bestOf(
            game = "echo-locate", deviation = 33_802.0, outcome = """{"distance":0.46}""", timed = true,
        ) shouldBe lowest(0.46)
    }

    @Test
    fun `deduster takes complete runs only`() {
        bestOf(game = "deduster", deviation = 512.0) shouldBe lowest(512.0)
        bestOf(game = "deduster", deviation = 400.0, qualifies = false) shouldBe null
    }

    @Test
    fun `song-snippet takes the seconds heard, when solved`() {
        bestOf(game = "song-snippet", stage = 1) shouldBe lowest(0.5)
        bestOf(game = "song-snippet", stage = 1, qualifies = false) shouldBe null
    }

    @Test
    fun `stack-floor takes the height, also below the minimum`() {
        bestOf(game = "stack-floor", qualifies = false, outcome = """{"height":41}""") shouldBe highest(41.0)
    }

    @Test
    fun `push-luck takes the clicks of a run that did not blow`() {
        bestOf(game = "push-luck", deviation = -8.0, outcome = """{"clicks":8,"blown":false}""") shouldBe highest(8.0)
        bestOf(game = "push-luck", qualifies = false, outcome = """{"clicks":9,"blown":true}""") shouldBe null
    }

    @Test
    fun `an unknown game has none`() {
        bestOf(game = "retired-game", deviation = 1.0, timed = true) shouldBe null
    }
}
