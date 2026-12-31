package org.unividuell.countdown.core.game

import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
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
import org.unividuell.countdown.core.game.internal.JudgedPlay
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.game.internal.RoundPlay
import org.unividuell.countdown.core.game.internal.RoundPlayRepository
import org.unividuell.countdown.core.game.internal.RoundPlayVoteRepository
import org.unividuell.countdown.core.game.internal.personalBestOf
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import tools.jackson.databind.ObjectMapper
import java.time.Instant
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class RecordsQueryTest(
    @Autowired val query: RecordsQuery,
    @Autowired val catalog: GameCatalog,
    @Autowired val store: RoundGameStore,
    @Autowired val plays: RoundPlayRepository,
    @Autowired val votes: RoundPlayVoteRepository,
    @Autowired val editions: CommunityEditionRepository,
    @Autowired val communities: CommunityRepository,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
) {
    private val at = Instant.parse("2026-08-12T10:00:00Z")
    private val hue = """{"description":"d","hue":10.0,"saturation":50.0,"lightness":50.0,"initHue":0.0,"toleranceDeg":null}"""
    private val timed = """{"term":"Windrad","timed":true}"""
    private val untimed = """{"term":"Windrad","timed":false}"""

    private fun aPlayer(): UUID =
        requireNotNull(users.save(User(subject = System.nanoTime().toString(), githubLogin = "player")).id)

    private fun anEdition(slug: String): CommunityEdition {
        val community = communities.save(Community(name = slug, slug = slug, createdBy = aPlayer()))
        return editions.save(
            anEdition(communityId = requireNotNull(community.id), gamesFromRound = -30, gamesUntilRound = 0),
        )
    }

    private fun announced(edition: CommunityEdition, roundNumber: Int, game: String, params: String): UUID {
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = game,
            params = mapper.readTree(params),
            award = Award(rule = AwardRule.CLOSEST_ONLY, points = 1),
            announcedAt = at,
        )
        return requireNotNull(requireNotNull(store.find(edition = edition, roundNumber = roundNumber)).id)
    }

    private fun played(
        round: UUID,
        userId: UUID,
        deviation: Double,
        qualifies: Boolean = true,
        outcome: String? = null,
        guess: String? = "{}",
        adminOverride: Boolean? = null,
    ): UUID = requireNotNull(
        plays.save(
            RoundPlay(
                roundGameId = round,
                userId = userId,
                revealedAt = at,
                guess = guess?.let { mapper.readTree(it) },
                guessedAt = at,
                qualifies = qualifies,
                deviation = deviation,
                outcome = outcome?.let { mapper.readTree(it) },
                points = 0,
                adminOverride = adminOverride,
            ),
        ).id,
    )

    private fun strike(playId: UUID) = repeat(2) {
        votes.castVote(roundPlayId = playId, voterUserId = aPlayer(), value = Vote.FLAG, createdAt = at)
    }

    @Test
    fun `keeps each player's best of all rounds`() {
        val edition = anEdition("rec-best")
        val fry = aPlayer()
        val leela = aPlayer()
        val first = announced(edition, -6, "guess-hue", hue)
        val second = announced(edition, -5, "guess-hue", hue)
        played(round = first, userId = fry, deviation = 12.5)
        played(round = second, userId = fry, deviation = 2.5)
        // Outside the tolerance is still their best.
        played(round = first, userId = leela, deviation = 38.0, qualifies = false)

        val records = query.records(edition = edition, upToRound = -5)

        records.single() shouldBe GameRecords(
            id = "guess-hue", displayName = "Farbgespür", higherIsBetter = false,
            records = mapOf(fry to 2.5, leela to 38.0),
        )
    }

    @Test
    fun `keeps the highest where more is better`() {
        val edition = anEdition("rec-high")
        val fry = aPlayer()
        val params = """
            {"fieldWidth":1,"startWidth":1,"speedNum":1,"speedDen":1,"pauseMs":1,"maxFloors":1,"hueStart":1,
             "target":null,"accelPercent":1,"perfectTolerance":1}
        """
        played(announced(edition, -6, "stack-floor", params), fry, deviation = -41.0, outcome = """{"height":41}""")
        played(announced(edition, -5, "stack-floor", params), fry, deviation = -49.0, outcome = """{"height":49}""")

        val records = query.records(edition = edition, upToRound = -5).single()

        records.higherIsBetter shouldBe true
        records.records shouldBe mapOf(fry to 49.0)
    }

    @Test
    fun `every game of the catalogue says what its best is`() {
        // A play any rule finds its value in: a hit on time, with each field a game reads.
        val play = JudgedPlay(
            roundGameId = UUID.randomUUID(), userId = UUID.randomUUID(), qualifies = true, deviation = 1.0, stage = 0,
            outcome = mapper.readTree("""{"distance":1.0,"height":1,"clicks":1}"""),
        )

        catalog.ids().filter { personalBestOf(gameType = it, play = play, timed = true) != null } shouldContainExactly
            catalog.ids()
    }

    @Test
    fun `leaves out a game nobody has a record in`() {
        val edition = anEdition("rec-none")
        // Untimed: a hit says nothing about how good it was, and the game's absence nothing about phase two.
        played(announced(edition, -6, "spot-object", untimed), aPlayer(), deviation = 0.0)
        // Given up.
        played(announced(edition, -5, "guess-hue", hue), aPlayer(), deviation = 1.0, guess = null)

        query.records(edition = edition, upToRound = -5).shouldBeEmpty()
    }

    @Test
    fun `counts a tip as the review left it`() {
        val edition = anEdition("rec-review")
        val fry = aPlayer()
        val leela = aPlayer()
        val amy = aPlayer()
        val round = announced(edition, -6, "spot-object", timed)
        strike(played(round = round, userId = fry, deviation = 10_000.0))
        strike(played(round = round, userId = leela, deviation = 20_000.0, adminOverride = true))
        played(round = round, userId = amy, deviation = 30_000.0)

        query.records(edition = edition, upToRound = -6).single().records shouldBe
            mapOf(leela to 20_000.0, amy to 30_000.0)
    }

    @Test
    fun `stays within the window, the given round and the catalogue`() {
        val edition = anEdition("rec-window")
        val fry = aPlayer()
        played(announced(edition, -31, "guess-hue", hue), fry, deviation = 1.0)
        played(announced(edition, -6, "guess-hue", hue), fry, deviation = 3.0)
        played(announced(edition, -5, "guess-hue", hue), fry, deviation = 2.0)
        // Dropped from the catalogue: nobody left to say what its record is.
        played(announced(edition, -7, "retired-game", "{}"), fry, deviation = 2.0)

        query.records(edition = edition, upToRound = -6).single().records shouldBe mapOf(fry to 3.0)
    }
}
