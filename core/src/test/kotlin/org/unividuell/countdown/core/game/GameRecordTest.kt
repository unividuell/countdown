package org.unividuell.countdown.core.game

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.game.internal.DedusterParams
import org.unividuell.countdown.core.game.internal.EchoLocateParams
import org.unividuell.countdown.core.game.internal.PushLuckParams
import org.unividuell.countdown.core.game.internal.SongSnippetParams
import tools.jackson.databind.ObjectMapper
import java.util.UUID

/** What each game calls a personal best, read from a stored play. */
@Import(TestcontainersConfiguration::class)
@SpringBootTest
class GameRecordTest(@Autowired val catalog: GameCatalog, @Autowired val mapper: ObjectMapper) {

    private fun recordOf(
        game: String, params: Any, qualifies: Boolean = true, deviation: Double = 0.0, stage: Int = 0,
        outcome: String = "{}",
    ): Double? = requireNotNull(catalog.handle(game)).recordOf(
        params = mapper.valueToTree(params),
        play = FinishedPlay(
            qualifies = qualifies, deviation = deviation, stage = stage, outcome = mapper.readTree(outcome),
        ),
    )

    @Test
    fun `echo-locate takes the distance, also where the round scored on time`() {
        val params = EchoLocateParams(
            clipIds = emptyList(), grid = 20, reach = 1.0, speed = 1.0, pings = 1, bedDb = 0.0, noiseDb = 0.0,
            targets = emptyList(), noises = emptyList(), toleranceRadius = 1.0, timed = true,
        )

        recordOf(
            game = "echo-locate", params = params, deviation = 33_802.0, outcome = """{"distance":0.46}""",
        ) shouldBe 0.46
    }

    @Test
    fun `deduster takes complete runs only`() {
        val params = DedusterParams(imageId = UUID.randomUUID(), cols = 1, rows = 1, intervalMs = 800, order = listOf(0))

        recordOf(game = "deduster", params = params, deviation = 512.0) shouldBe 512.0
        recordOf(game = "deduster", params = params, deviation = 400.0, qualifies = false) shouldBe null
    }

    @Test
    fun `song-snippet takes the seconds heard, when solved`() {
        val params = SongSnippetParams(trackId = 1, artist = "a", title = "t", coverUrl = null, link = "l")

        recordOf(game = "song-snippet", params = params, stage = 1) shouldBe 0.5
        recordOf(game = "song-snippet", params = params, stage = 1, qualifies = false) shouldBe null
    }

    @Test
    fun `push-luck takes the clicks of a run that did not blow`() {
        val params = PushLuckParams(stepPercent = 5, target = null)

        recordOf(game = "push-luck", params = params, deviation = -8.0, outcome = """{"clicks":8,"blown":false}""") shouldBe 8.0
        recordOf(game = "push-luck", params = params, qualifies = false, outcome = """{"clicks":9,"blown":true}""") shouldBe null
    }
}
