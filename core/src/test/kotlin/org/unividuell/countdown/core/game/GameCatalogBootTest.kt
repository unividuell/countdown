package org.unividuell.countdown.core.game

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.unividuell.countdown.core.TestcontainersConfiguration

@Import(TestcontainersConfiguration::class)
@SpringBootTest
class GameCatalogBootTest(@Autowired val catalog: GameCatalog) {

    @Test
    fun `the catalogue carries all fourteen real games, sorted`() {
        catalog.ids() shouldBe listOf(
            "copy-blocks", "deduster", "echo-locate", "find-pattern", "guess-hue", "match-scale", "mix-color",
            "paint-ratio", "place-patch", "push-luck", "song-snippet", "spot-object", "stack-floor", "turn-pipes",
        )
    }
}
