package org.unividuell.countdown.core.game

import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.Community
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.community.anEdition
import org.unividuell.countdown.core.community.internal.CommunityEditionRepository
import org.unividuell.countdown.core.community.internal.CommunityRepository
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import tools.jackson.databind.ObjectMapper
import java.time.Instant

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class PlayedGamesQueryTest(
    @Autowired val query: PlayedGamesQuery,
    @Autowired val store: RoundGameStore,
    @Autowired val editions: CommunityEditionRepository,
    @Autowired val communities: CommunityRepository,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
) {
    private fun anEdition(slug: String): CommunityEdition {
        val creator = users.save(User(subject = System.nanoTime().toString(), githubLogin = "creator"))
        val community = communities.save(
            Community(name = slug, slug = slug, createdBy = requireNotNull(creator.id)),
        )
        return editions.save(
            anEdition(communityId = requireNotNull(community.id), gamesFromRound = -30, gamesUntilRound = 0),
        )
    }

    private fun announce(edition: CommunityEdition, roundNumber: Int, gameType: String) {
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = gameType,
            params = mapper.readTree("{}"),
            award = Award(rule = AwardRule.ALL_QUALIFYING, points = 1),
            announcedAt = Instant.parse("2026-08-12T10:00:00Z"),
        )
    }

    @Test
    fun `counts each game up to and including the given round`() {
        val edition = anEdition("pg-counts")
        announce(edition, -5, "guess-hue")
        announce(edition, -4, "mix-color")
        announce(edition, -3, "guess-hue")
        announce(edition, -2, "mix-color")

        query.playedGames(edition = edition, upToRound = -3) shouldContainExactlyInAnyOrder listOf(
            PlayedGame(id = "guess-hue", displayName = "Farbgespür", rounds = 2),
            PlayedGame(id = "mix-color", displayName = "Mische", rounds = 1),
        )
    }

    @Test
    fun `leaves out rounds outside the game window`() {
        val edition = anEdition("pg-window")
        announce(edition, -31, "guess-hue")
        announce(edition, -30, "guess-hue")

        query.playedGames(edition = edition, upToRound = 0) shouldContainExactlyInAnyOrder listOf(
            PlayedGame(id = "guess-hue", displayName = "Farbgespür", rounds = 1),
        )
    }

    @Test
    fun `caps the count at the window's upper edge`() {
        val edition = anEdition("pg-upper")
        announce(edition, -1, "guess-hue")
        announce(edition, 1, "mix-color")

        // Round 1 lies after gamesUntilRound = 0, so asking up to round 5 must not reach it.
        query.playedGames(edition = edition, upToRound = 5) shouldContainExactlyInAnyOrder listOf(
            PlayedGame(id = "guess-hue", displayName = "Farbgespür", rounds = 1),
        )
    }

    @Test
    fun `names a game no longer in the catalogue by its id`() {
        val edition = anEdition("pg-retired")
        announce(edition, -5, "retired-game")

        query.playedGames(edition = edition, upToRound = 0) shouldContainExactlyInAnyOrder listOf(
            PlayedGame(id = "retired-game", displayName = "retired-game", rounds = 1),
        )
    }

    @Test
    fun `is empty for an edition without rows`() {
        query.playedGames(edition = anEdition("pg-empty"), upToRound = 0).shouldBeEmpty()
    }
}
