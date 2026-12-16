package org.unividuell.countdown.core.statistics

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.community.anEdition
import org.unividuell.countdown.core.community.internal.CommunityEditionRepository
import org.unividuell.countdown.core.community.internal.CommunityService
import org.unividuell.countdown.core.game.Award
import org.unividuell.countdown.core.game.AwardRule
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.game.internal.RoundPlay
import org.unividuell.countdown.core.game.internal.RoundPlayRepository
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import org.unividuell.countdown.core.statistics.internal.StatisticsAccessDeniedException
import org.unividuell.countdown.core.statistics.internal.StatisticsService
import tools.jackson.databind.ObjectMapper
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class StatisticsServiceTest(
    @Autowired val statistics: StatisticsService,
    @Autowired val communities: CommunityService,
    @Autowired val editionRepository: CommunityEditionRepository,
    @Autowired val store: RoundGameStore,
    @Autowired val plays: RoundPlayRepository,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
    @Autowired val clock: Clock,
) {
    private fun aUser() = users.save(User(subject = System.nanoTime().toString(), githubLogin = "creator"))

    private fun announce(edition: CommunityEdition, roundNumber: Int, gameType: String, params: String = "{}") {
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = gameType,
            params = mapper.readTree(params),
            award = Award(rule = AwardRule.ALL_QUALIFYING, points = 1),
            announcedAt = Instant.parse("2026-08-12T10:00:00Z"),
        )
    }

    @Test
    fun `gameShares 404s a non-member`() {
        val owner = aUser()
        val c = communities.create(creatorUserId = owner.id!!, rawName = "Stats Members Only")
        val outsider = aUser()

        shouldThrow<StatisticsAccessDeniedException> {
            statistics.gameShares(slug = c.slug, userId = outsider.id!!, isSuperAdmin = false)
        }
    }

    @Test
    fun `gameShares lets a super-admin in`() {
        val owner = aUser()
        val c = communities.create(creatorUserId = owner.id!!, rawName = "Stats Super Visible")
        val superAdmin = aUser()

        statistics.gameShares(slug = c.slug, userId = superAdmin.id!!, isSuperAdmin = true).shouldBeEmpty()
    }

    @Test
    fun `gameShares is empty without an active edition`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Stats No Edition")

        statistics.gameShares(slug = c.slug, userId = ownerId, isSuperAdmin = false).shouldBeEmpty()
    }

    @Test
    fun `gameShares counts the running round but not the next one`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Stats Running")

        // 10 days ahead of the target: the running round is -9.
        val edition = editionRepository.save(
            anEdition(
                communityId = requireNotNull(c.id),
                targetAt = clock.instant().plus(10, ChronoUnit.DAYS),
            ),
        )
        announce(edition, -10, "guess-hue")
        announce(edition, -9, "guess-hue")
        announce(edition, -8, "guess-hue")

        val shares = statistics.gameShares(slug = c.slug, userId = ownerId, isSuperAdmin = false)

        shares shouldHaveSize 1
        shares.single().id shouldBe "guess-hue"
        shares.single().rounds shouldBe 2
    }

    @Test
    fun `gameWins 404s a non-member`() {
        val c = communities.create(creatorUserId = aUser().id!!, rawName = "Wins Members Only")

        shouldThrow<StatisticsAccessDeniedException> {
            statistics.gameWins(slug = c.slug, userId = aUser().id!!, isSuperAdmin = false)
        }
    }

    @Test
    fun `gameWins leaves the running round out`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Wins Running")

        // 10 days ahead of the target: the running round is -9, its points would be a spoiler.
        val edition = editionRepository.save(
            anEdition(
                communityId = requireNotNull(c.id),
                targetAt = clock.instant().plus(10, ChronoUnit.DAYS),
            ),
        )
        announce(edition, -10, "guess-hue")
        announce(edition, -9, "guess-hue")

        statistics.gameWins(slug = c.slug, userId = ownerId, isSuperAdmin = false).single().rounds shouldBe 1
    }

    @Test
    fun `pointsHistory 404s a non-member`() {
        val c = communities.create(creatorUserId = aUser().id!!, rawName = "Points Members Only")

        shouldThrow<StatisticsAccessDeniedException> {
            statistics.pointsHistory(slug = c.slug, userId = aUser().id!!, isSuperAdmin = false)
        }
    }

    @Test
    fun `pointsHistory is empty without an active edition`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Points No Edition")

        statistics.pointsHistory(slug = c.slug, userId = ownerId, isSuperAdmin = false).rounds.shouldBeEmpty()
    }

    @Test
    fun `pointsHistory leaves the running round out`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Points Running")

        // 10 days ahead of the target: the running round is -9.
        val edition = editionRepository.save(
            anEdition(
                communityId = requireNotNull(c.id),
                targetAt = clock.instant().plus(10, ChronoUnit.DAYS),
            ),
        )
        announce(edition, -10, "guess-hue")
        announce(edition, -9, "guess-hue")

        statistics.pointsHistory(slug = c.slug, userId = ownerId, isSuperAdmin = false)
            .rounds.single().number shouldBe -10
    }

    @Test
    fun `records 404s a non-member`() {
        val c = communities.create(creatorUserId = aUser().id!!, rawName = "Records Members Only")

        shouldThrow<StatisticsAccessDeniedException> {
            statistics.records(slug = c.slug, userId = aUser().id!!, isSuperAdmin = false)
        }
    }

    @Test
    fun `records leaves the running round out`() {
        val ownerId = aUser().id!!
        val c = communities.create(creatorUserId = ownerId, rawName = "Records Running")

        // 10 days ahead of the target: the running round is -9.
        val edition = editionRepository.save(
            anEdition(
                communityId = requireNotNull(c.id),
                targetAt = clock.instant().plus(10, ChronoUnit.DAYS),
            ),
        )
        tipped(edition = edition, roundNumber = -10, userId = ownerId, durationMs = 40_000.0)
        tipped(edition = edition, roundNumber = -9, userId = ownerId, durationMs = 10_000.0)

        statistics.records(slug = c.slug, userId = ownerId, isSuperAdmin = false)
            .single().records shouldBe mapOf(ownerId to 40_000.0)
    }

    private fun tipped(edition: CommunityEdition, roundNumber: Int, userId: UUID, durationMs: Double) {
        announce(edition, roundNumber, "spot-object", params = """{"term":"Windrad","timed":true}""")
        val round = requireNotNull(store.find(edition = edition, roundNumber = roundNumber))
        val at = Instant.parse("2026-08-12T10:00:00Z")

        plays.save(
            RoundPlay(
                roundGameId = requireNotNull(round.id), userId = userId, revealedAt = at, guessedAt = at,
                guess = mapper.readTree("{}"), qualifies = true, deviation = durationMs,
            ),
        )
    }
}
