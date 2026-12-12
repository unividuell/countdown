package org.unividuell.countdown.core.game

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.Community
import org.unividuell.countdown.core.community.anEdition
import org.unividuell.countdown.core.community.internal.CommunityEditionRepository
import org.unividuell.countdown.core.community.internal.CommunityService
import org.unividuell.countdown.core.countdown.CountdownEngine
import org.unividuell.countdown.core.game.internal.PlayService
import org.unividuell.countdown.core.game.internal.RoundGame
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.game.internal.RoundPlayRepository
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.ConcurrentLinkedQueue

/** Drückeberger through the real [PlayService]: rolls come from the step random and are stored. */
@Import(TestcontainersConfiguration::class, PlayServicePushLuckTest.Dice::class)
@SpringBootTest
@Transactional
class PlayServicePushLuckTest(
    @Autowired val play: PlayService,
    @Autowired val communities: CommunityService,
    @Autowired val editions: CommunityEditionRepository,
    @Autowired val store: RoundGameStore,
    @Autowired val plays: RoundPlayRepository,
    @Autowired val engine: CountdownEngine,
    @Autowired val clock: Clock,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
) {
    @TestConfiguration
    class Dice {
        /** The next rolls, in order; an empty queue rolls 99. */
        @Bean
        @Primary
        fun stepRandom(): QueueRandom = QueueRandom()
    }

    class QueueRandom : StepRandom {
        val rolls = ConcurrentLinkedQueue<Int>()

        override fun nextInt(bound: Int): Int = rolls.poll() ?: (bound - 1)
    }

    private fun aCommunity(name: String): Pair<Community, UUID> {
        val ownerId = requireNotNull(users.save(User(subject = System.nanoTime().toString(), githubLogin = "owner")).id)
        val community = communities.create(creatorUserId = ownerId, rawName = name)
        editions.save(
            anEdition(
                communityId = requireNotNull(community.id),
                targetAt = Instant.parse("2099-01-01T10:00:00Z"),
                targetTimezone = "Europe/Berlin",
                gamesFromRound = -36500,
            ),
        )
        return community to ownerId
    }

    /** Announces the current round as push-luck, phase two (no N). */
    private fun announce(community: Community): RoundGame {
        val edition = requireNotNull(editions.findActiveByCommunityId(requireNotNull(community.id)))
        val roundNumber = engine.roundAt(
            now = clock.instant(),
            targetAt = requireNotNull(edition.targetAt),
            zone = ZoneId.of(edition.targetTimezone),
        ).number

        return store.announce(
            edition = edition, roundNumber = roundNumber,
            gameType = "push-luck", params = mapper.readTree("""{"stepPercent":1,"target":null}"""),
            award = Award(rule = AwardRule.ALL_QUALIFYING, points = 1), announcedAt = clock.instant(),
        )
    }

    private fun json(raw: String): JsonNode = mapper.readTree(raw)

    @Test
    fun `a click past the burst is refused and a guess judges the stored rolls`(@Autowired dice: QueueRandom) {
        val (community, viewer) = aCommunity("Push Luck")
        val round = announce(community)
        play.reveal(slug = community.slug, userId = viewer, isSuperAdmin = false, roundNumber = round.roundNumber)
        // Stage 2 bursts on a roll below 2.
        dice.rolls.addAll(listOf(50, 50, 1))

        val answers = (0..2).map { stage ->
            play.skip(
                slug = community.slug, userId = viewer, isSuperAdmin = false,
                roundNumber = round.roundNumber, fromStage = stage, input = null,
            )
        }

        answers.last().me.shouldNotBeNull().steps.last().answer shouldBe
            org.unividuell.countdown.core.game.internal.PushLuckRoll(burst = true, reached = false)

        shouldThrow<InvalidStepException> {
            play.skip(
                slug = community.slug, userId = viewer, isSuperAdmin = false,
                roundNumber = round.roundNumber, fromStage = 3, input = null,
            )
        }
        plays.findByRoundGameIdAndUserId(roundGameId = requireNotNull(round.id), userId = viewer)
            .shouldNotBeNull().steps.size() shouldBe 3

        val res = play.guess(
            slug = community.slug, userId = viewer, isSuperAdmin = false,
            roundNumber = round.roundNumber, guess = json("{}"),
        )

        res.me.shouldNotBeNull().outcome shouldBe json("""{"clicks":3,"burst":true}""")
        res.me.shouldNotBeNull().points shouldBe 0
    }
}
