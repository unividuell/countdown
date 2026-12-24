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
import org.unividuell.countdown.core.community.MemberPointsQuery
import org.unividuell.countdown.core.community.anEdition
import org.unividuell.countdown.core.community.internal.CommunityEditionRepository
import org.unividuell.countdown.core.community.internal.CommunityRepository
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.game.internal.RoundPlay
import org.unividuell.countdown.core.game.internal.RoundPlayRepository
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import tools.jackson.databind.ObjectMapper
import java.time.Instant
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class PointsHistoryQueryTest(
    @Autowired val query: PointsHistoryQuery,
    @Autowired val memberPoints: MemberPointsQuery,
    @Autowired val store: RoundGameStore,
    @Autowired val plays: RoundPlayRepository,
    @Autowired val editions: CommunityEditionRepository,
    @Autowired val communities: CommunityRepository,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
) {
    private val at = Instant.parse("2026-08-12T10:00:00Z")

    private fun aPlayer(): UUID =
        requireNotNull(users.save(User(subject = System.nanoTime().toString(), githubLogin = "player")).id)

    private fun anEdition(slug: String): CommunityEdition {
        val community = communities.save(Community(name = slug, slug = slug, createdBy = aPlayer()))
        return editions.save(
            anEdition(communityId = requireNotNull(community.id), gamesFromRound = -30, gamesUntilRound = 0),
        )
    }

    private fun played(
        edition: CommunityEdition,
        roundNumber: Int,
        vararg points: Pair<UUID, Int?>,
        rule: AwardRule = AwardRule.ALL_QUALIFYING,
        game: String = "guess-hue",
    ) {
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = game,
            params = mapper.readTree("{}"),
            award = Award(rule = rule, points = 1),
            announcedAt = at,
        )
        val round = requireNotNull(store.find(edition = edition, roundNumber = roundNumber))
        points.forEach { (userId, value) ->
            plays.save(
                RoundPlay(
                    roundGameId = requireNotNull(round.id),
                    userId = userId,
                    revealedAt = at,
                    points = value,
                ),
            )
        }
    }

    @Test
    fun `lines the points up with the rounds, oldest first`() {
        val edition = anEdition("ph-lines")
        val fry = aPlayer()
        val leela = aPlayer()
        // Announced out of order, and -4 has no game: the number carries the gap.
        played(edition, -3, fry to 5, rule = AwardRule.CLOSEST_ONLY, game = "retired-game")
        played(edition, -6, fry to 1, leela to 1)
        played(edition, -5, leela to 1, fry to 0)

        val history = query.pointsHistory(edition = edition, upToRound = -3)

        history.rounds shouldContainExactly listOf(
            ScoredRound(number = -6, awardRule = AwardRule.ALL_QUALIFYING, game = "Farbgespür"),
            ScoredRound(number = -5, awardRule = AwardRule.ALL_QUALIFYING, game = "Farbgespür"),
            // Dropped from the catalogue: its id is the only name left.
            ScoredRound(number = -3, awardRule = AwardRule.CLOSEST_ONLY, game = "retired-game"),
        )
        history.points shouldBe mapOf(fry to listOf(1, 0, 5), leela to listOf(1, 1, 0))
    }

    @Test
    fun `stays within the window and the given round`() {
        val edition = anEdition("ph-window")
        val fry = aPlayer()
        played(edition, -31, fry to 1)
        played(edition, -5, fry to 1)
        played(edition, -4, fry to 1)

        val history = query.pointsHistory(edition = edition, upToRound = -5)

        history.rounds.map { it.number } shouldContainExactly listOf(-5)
        history.points shouldBe mapOf(fry to listOf(1))
    }

    /** The line's end is the number in the roster. The two filter the window apart: SQL here, Kotlin there. */
    @Test
    fun `adds up to the standings`() {
        val fry = aPlayer()
        val leela = aPlayer()
        val edition = editions.save(anEdition("ph-standings").copy(targetAt = Instant.parse("2026-08-12T10:00:00Z")))
        // Both edges of the window, and a round beyond each.
        played(edition, -31, fry to 100)
        played(edition, -30, fry to 1, leela to 1)
        played(edition, -5, fry to 0, leela to 1)
        played(edition, 0, fry to 7, rule = AwardRule.CLOSEST_ONLY)
        played(edition, 1, leela to 100)

        val history = query.pointsHistory(edition = edition, upToRound = 10)
        val standings = memberPoints.standings(
            communityId = edition.communityId, viewerId = fry, userIds = listOf(fry, leela),
        )

        history.points.mapValues { (_, points) -> points.sum() } shouldBe standings.mapValues { it.value.stable }
        standings.getValue(fry).stable shouldBe 8
    }

    @Test
    fun `keeps a round nobody scored in, and leaves out who never scored`() {
        val edition = anEdition("ph-zero")
        played(edition, -5, aPlayer() to 0, aPlayer() to null)

        val history = query.pointsHistory(edition = edition, upToRound = 0)

        history.rounds.map { it.number } shouldContainExactly listOf(-5)
        history.points shouldBe emptyMap()
    }

    @Test
    fun `is empty for an edition without rows`() {
        val history = query.pointsHistory(edition = anEdition("ph-empty"), upToRound = 0)

        history.rounds.shouldBeEmpty()
        history.points shouldBe emptyMap()
    }
}
