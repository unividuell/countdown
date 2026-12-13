package org.unividuell.countdown.core.gamelab

import com.ninjasquad.springmockk.MockkBean
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import io.mockk.every
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.anEdition
import org.unividuell.countdown.core.community.Community
import org.unividuell.countdown.core.community.CommunityMember
import org.unividuell.countdown.core.community.MemberStatus
import org.unividuell.countdown.core.community.internal.CommunityEditionRepository
import org.unividuell.countdown.core.community.internal.CommunityMemberRepository
import org.unividuell.countdown.core.community.internal.CommunityService
import org.unividuell.countdown.core.countdown.CountdownEngine
import org.unividuell.countdown.core.game.AwardRule
import org.unividuell.countdown.core.game.GameCatalog
import org.unividuell.countdown.core.game.GameRandom
import org.unividuell.countdown.core.game.Phase
import org.unividuell.countdown.core.game.RoundContext
import org.unividuell.countdown.core.game.Vote
import org.unividuell.countdown.core.game.awardFor
import org.unividuell.countdown.core.game.internal.AnnouncementService
import org.unividuell.countdown.core.game.internal.GuessHueSolution
import org.unividuell.countdown.core.game.internal.PlayService
import org.unividuell.countdown.core.game.internal.ResolvedRound
import org.unividuell.countdown.core.game.internal.ReviewService
import org.unividuell.countdown.core.game.internal.RoundGameStore
import org.unividuell.countdown.core.game.internal.RoundPlayRepository
import org.unividuell.countdown.core.gamelab.internal.LAB_ROUND_NUMBER
import org.unividuell.countdown.core.gamelab.internal.LabService
import org.unividuell.countdown.core.gamelab.internal.labPhaseTwoStart
import org.unividuell.countdown.core.gamelab.internal.labStake
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import org.unividuell.countdown.core.spotobject.CountryLookup
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import java.security.SecureRandom
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

/**
 * The test that makes the consolidation worth its diff.
 *
 * The lab and the real round now share `awardFor` and `pointsFor`, so this cannot drift **as long as
 * nobody re-implements one of them locally** — and that is exactly the regression worth a test: a
 * future "small fix" in either place has to keep this equal.
 *
 * Both halves play the *first* round of phase two — the round for which the threshold sits directly on
 * the current round number, wherever that number itself comes from. That is the only way to compare a
 * calendar-derived round (the real half) against the lab's synthetic one: not by their round numbers,
 * which differ on purpose, but by the stake `awardFor` pays at that shared position, 2 points.
 *
 * A **sanctioned, test-only exception** to `gamelab → game`, never `game.internal`: unlike
 * `LabServiceTest`, this file imports `AnnouncementService`, `PlayService`, `ReviewService` and
 * `GuessHueSolution` straight from `game.internal`. Proving parity means driving the real round's own
 * services and reading its stored `points` — no exposed API produces either, and mocking them the way
 * `LabServiceTest` mocks `CommunityQuery`/`MembershipQuery`/`UserQuery` would defeat the point, since
 * the real award path *is* what this test exists to run. It stays test-only: `ModularityTests.verify()`
 * scans production sources, not tests, so the constraint this appears to break is a production
 * constraint, and production code keeps obeying it without exception. `LabServiceTest`'s way — mock the
 * surrounding modules, never reach into `game.internal` — remains the rule for lab tests generally;
 * this file is the one exception, because parity cannot be shown from one side alone.
 *
 * The real half's guess-hue shapes (`{"hue":...}`, [GuessHueSolution]) are hard-coded on purpose — this
 * is a parity test for `awardFor`/`pointsFor`, not a test of game selection — so [announceGuessHue]
 * pins the real half's round directly via [RoundGameStore.announce], the same documented pattern
 * [PlayServiceTest] uses, rather than letting the now two-game catalogue's selection choose.
 */
@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class LabPointsParityTest(
    @Autowired val lab: LabService,
    @Autowired val play: PlayService,
    @Autowired val review: ReviewService,
    @Autowired val announcements: AnnouncementService,
    @Autowired val communities: CommunityService,
    @Autowired val members: CommunityMemberRepository,
    @Autowired val editions: CommunityEditionRepository,
    @Autowired val plays: RoundPlayRepository,
    @Autowired val engine: CountdownEngine,
    @Autowired val clock: Clock,
    @Autowired val users: UserRepository,
    @Autowired val mapper: ObjectMapper,
    @Autowired val store: RoundGameStore,
    @Autowired val catalog: GameCatalog,
) {

    // `spot-object`'s judge resolves a country through this on every guess — mocked so the struck-tip
    // case below does not reach out to Google for real.
    @MockkBean lateinit var countries: CountryLookup

    private fun aUser(login: String): UUID =
        requireNotNull(users.save(User(subject = System.nanoTime().toString(), githubLogin = login)).id)

    private fun guess(hue: Double): JsonNode = mapper.readTree("""{"hue":$hue}""")

    /**
     * A second ACTIVE member, added directly through the repository — shorter than the
     * generate-invite / accept / approve round trip, and this is a fixture, not the thing under test.
     * Mirrors `PlayServiceTest.aMember`.
     */
    private fun aMember(community: Community, login: String): UUID {
        val userId = aUser(login)
        members.save(
            CommunityMember(
                communityId = requireNotNull(community.id), userId = userId, status = MemberStatus.ACTIVE,
            ),
        )
        return userId
    }

    /**
     * A community whose countdown starts in 2099 — so the current round is a large negative number — with its
     * creator as first ACTIVE member, and `phaseTwoStartRound` pinned to exactly that current round
     * number. Unlike `PlayServiceTest.aCommunity(phaseTwo = true)`, which sets the threshold ten rounds
     * below the current one, this pins it directly on top: the current round becomes phase two's
     * **first** round, the one `awardFor` pays least for. That is what makes its stake comparable to
     * the lab's own first-phase-two-round stake at all — both numbers are then "current round minus
     * threshold plus two", with the "current round minus threshold" part cancelling out to zero on both sides.
     *
     * Returns the threshold alongside the community: rounds are a daily grid, so the round number "now"
     * is not necessarily the round number by the time the test plays through reveal/guess/resolve —
     * the caller must compare against *this* pinned threshold, not against whatever round happens to be
     * current later.
     */
    private fun aPhaseTwoCommunity(name: String): Triple<Community, UUID, Int> {
        val ownerId = aUser("owner")
        val community = communities.create(creatorUserId = ownerId, rawName = name)
        val communityId = requireNotNull(community.id)
        editions.save(
            anEdition(
                communityId = requireNotNull(community.id),
                targetAt = Instant.parse("2099-01-01T10:00:00Z"),
                targetTimezone = "Europe/Berlin",
                gamesFromRound = -36500,
            ),
        )
        val edition = requireNotNull(editions.findActiveByCommunityId(communityId))
        val currentRoundNumber = engine.roundAt(
            now = clock.instant(),
            targetAt = requireNotNull(edition.targetAt),
            zone = ZoneId.of(edition.targetTimezone),
        ).number
        editions.save(edition.copy(phaseTwoStartRound = currentRoundNumber))
        return Triple(community, ownerId, currentRoundNumber)
    }

    /** Pins the community's current round to "guess-hue", bypassing GameSelection — see the class doc. */
    private fun announceGuessHue(community: Community, phaseTwoStartRound: Int?) {
        val edition = requireNotNull(editions.findActiveByCommunityId(requireNotNull(community.id)))
        val roundNumber = engine.roundAt(
            now = clock.instant(),
            targetAt = requireNotNull(edition.targetAt),
            zone = ZoneId.of(edition.targetTimezone),
        ).number
        val phase = Phase.of(roundNumber = roundNumber, phaseTwoStartRound = phaseTwoStartRound)
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = "guess-hue",
            params = requireNotNull(catalog.handle("guess-hue")).draw(
                random = GameRandom.independent(SecureRandom()),
                context = RoundContext(communityId = edition.communityId, roundNumber = roundNumber, phase = phase),
            ),
            award = awardFor(roundNumber = roundNumber, phaseTwoStartRound = phaseTwoStartRound),
            announcedAt = clock.instant(),
        )
    }

    /** Pins the community's current round to "spot-object" — the one game peer review can drive. */
    private fun announceSpotObject(community: Community, phaseTwoStartRound: Int?) {
        val edition = requireNotNull(editions.findActiveByCommunityId(requireNotNull(community.id)))
        val roundNumber = engine.roundAt(
            now = clock.instant(),
            targetAt = requireNotNull(edition.targetAt),
            zone = ZoneId.of(edition.targetTimezone),
        ).number
        val phase = Phase.of(roundNumber = roundNumber, phaseTwoStartRound = phaseTwoStartRound)
        store.announce(
            edition = edition,
            roundNumber = roundNumber,
            gameType = "spot-object",
            params = requireNotNull(catalog.handle("spot-object")).draw(
                random = GameRandom.independent(SecureRandom()),
                context = RoundContext(communityId = edition.communityId, roundNumber = roundNumber, phase = phase),
            ),
            award = awardFor(roundNumber = roundNumber, phaseTwoStartRound = phaseTwoStartRound),
            announcedAt = clock.instant(),
        )
    }

    private val spotObjectGuess: JsonNode =
        mapper.readTree("""{"panoId":"abc","heading":12.0,"pitch":0.0,"zoom":1.0}""")

    @Test
    fun `a lab round in phase two awards what a real round in phase two awards`() {
        // The lab's stake, straight out of the function both sides call: seed 42 puts phase two's
        // start where `awardFor` pays 4.
        awardFor(roundNumber = LAB_ROUND_NUMBER, phaseTwoStartRound = labPhaseTwoStart(42)).points shouldBe 4

        // --- the lab half: two testers, phase two, the second guessing exactly the target ---------
        val labEarlyId = aUser("lab-early")
        val labCommunity = communities.create(creatorUserId = labEarlyId, rawName = "Lab Parity Round")
        val labLateId = aMember(community = labCommunity, login = "lab-late")

        val labFirstGuess = lab.guess(
            slug = labCommunity.slug, gameId = "guess-hue", seed = 42, phase = Phase.TWO,
            userId = labEarlyId, isSuperAdmin = false, guess = guess(0.0),
        )
        // Read the target off the response rather than guessing it, exactly like the real half below.
        val labTargetHue = (labFirstGuess.solution.shouldNotBeNull() as GuessHueSolution).targetHue

        val labSecondGuess = lab.guess(
            slug = labCommunity.slug, gameId = "guess-hue", seed = 42, phase = Phase.TWO,
            userId = labLateId, isSuperAdmin = false, guess = guess(labTargetHue),
        )
        val labWinnerPoints = labSecondGuess.me.shouldNotBeNull().points
        val labLoserPoints = labSecondGuess.others.single().points

        // --- the real half: same shape, on round_games/round_plays, threshold pinned to "now" -----
        val (realCommunity, realEarlyId, realThreshold) = aPhaseTwoCommunity("Real Parity Round")
        val realLateId = aMember(community = realCommunity, login = "real-late")
        announceGuessHue(community = realCommunity, phaseTwoStartRound = realThreshold)

        val realEarlyRevealed = play.reveal(
            slug = realCommunity.slug, userId = realEarlyId, isSuperAdmin = false, roundNumber = realThreshold,
        )
        val realRoundNumber = realEarlyRevealed.round.shouldNotBeNull().number
        val realFirstGuess = play.guess(
            slug = realCommunity.slug, userId = realEarlyId, isSuperAdmin = false,
            roundNumber = realRoundNumber, guess = guess(0.0),
        )
        val realTargetHue = (realFirstGuess.solution.shouldNotBeNull() as GuessHueSolution).targetHue

        play.reveal(slug = realCommunity.slug, userId = realLateId, isSuperAdmin = false, roundNumber = realRoundNumber)
        play.guess(
            slug = realCommunity.slug, userId = realLateId, isSuperAdmin = false,
            roundNumber = realRoundNumber, guess = guess(realTargetHue),
        )

        val resolved = announcements.resolve(
            slug = realCommunity.slug, userId = realEarlyId, isSuperAdmin = false,
        ) as ResolvedRound.Announced
        val roundGameId = requireNotNull(resolved.roundGame.id)
        // Read through the repository, as PlayServiceTest does — not through the response DTO, which
        // this test does not otherwise touch, to keep the source of the real half's numbers explicit.
        val realRows = plays.findByRoundGameId(roundGameId).associateBy { it.userId }
        val realWinnerPoints = requireNotNull(realRows.getValue(realLateId).points)
        val realLoserPoints = requireNotNull(realRows.getValue(realEarlyId).points)

        // --- compare: same rule on both sides, and the same winner/loser split -------------------
        labSecondGuess.awardRule shouldBe AwardRule.CLOSEST_ONLY
        resolved.roundGame.awardRule shouldBe AwardRule.CLOSEST_ONLY

        labWinnerPoints shouldBe 4
        labLoserPoints shouldBe 0
        // Derived from the round the real half actually resolved to, not the literal 2: a day
        // boundary between pinning `realThreshold` and this `resolve()` call would move the current
        // round without anything being wrong, and a literal here would then fail for no reason.
        val realExpectedPoints = awardFor(
            roundNumber = resolved.roundGame.roundNumber, phaseTwoStartRound = realThreshold,
        ).points
        realWinnerPoints shouldBe realExpectedPoints
        realLoserPoints shouldBe 0
    }

    /**
     * The case the spec names: re-evaluation is exactly where the lab and the real round could drift,
     * since both now build their `Verdict` through the same [org.unividuell.countdown.core.game.effectiveQualifies]
     * rather than a second, lab-local copy of the rule.
     *
     * One tip, struck by the other two testers who guessed alongside it — spot-object is the only
     * catalogue game that allows peer review, so it stands in for "a game with review switched on"
     * here the way guess-hue stands in for the plain award path above.
     */
    @Test
    fun `a struck tip in phase two pays nothing, in both worlds`() {
        every { countries.countryOf(any()) } returns null

        // --- the lab half: three testers, phase two, two of them flag the third's tip ------------
        val labTargetId = aUser("lab-target")
        val labCommunity = communities.create(creatorUserId = labTargetId, rawName = "Lab Struck Round")
        val labVoter1Id = aMember(community = labCommunity, login = "lab-voter1")
        val labVoter2Id = aMember(community = labCommunity, login = "lab-voter2")
        // The voters reveal first and guess last, so their reveal-to-guess duration is unambiguously
        // the longer one — CLOSEST_ONLY needs a single, deterministic closest tip before any vote is
        // cast, and three reveal/guess pairs fired back-to-back would otherwise tie at "0ms" on a
        // clock no finer than the millisecond.
        lab.reveal(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labVoter1Id, isSuperAdmin = false,
        )
        lab.reveal(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labVoter2Id, isSuperAdmin = false,
        )
        lab.reveal(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labTargetId, isSuperAdmin = false,
        )
        lab.guess(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labTargetId, isSuperAdmin = false, guess = spotObjectGuess,
        )
        Thread.sleep(50)
        lab.guess(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labVoter1Id, isSuperAdmin = false, guess = spotObjectGuess,
        )
        lab.guess(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labVoter2Id, isSuperAdmin = false, guess = spotObjectGuess,
        )
        // Before the strike: the shortest reveal-to-guess duration, so it holds the whole stake.
        lab.open(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labTargetId, isSuperAdmin = false,
        ).me.shouldNotBeNull().points shouldBe labStake(42)

        lab.vote(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            voterUserId = labVoter1Id, isSuperAdmin = false, targetUserId = labTargetId, value = Vote.FLAG,
        )
        lab.vote(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            voterUserId = labVoter2Id, isSuperAdmin = false, targetUserId = labTargetId, value = Vote.FLAG,
        )
        val labPointsAfter = lab.open(
            slug = labCommunity.slug, gameId = "spot-object", seed = 42, phase = Phase.TWO,
            userId = labTargetId, isSuperAdmin = false,
        ).me.shouldNotBeNull().points

        // --- the real half: same shape, on round_games/round_plays -------------------------------
        val (realCommunity, realTargetId, realThreshold) = aPhaseTwoCommunity("Real Struck Round")
        val realVoter1Id = aMember(community = realCommunity, login = "real-voter1")
        val realVoter2Id = aMember(community = realCommunity, login = "real-voter2")
        announceSpotObject(community = realCommunity, phaseTwoStartRound = realThreshold)

        // Same staggering as the lab half, and for the same reason: a deterministic closest tip
        // before any vote is cast.
        play.reveal(slug = realCommunity.slug, userId = realVoter1Id, isSuperAdmin = false, roundNumber = realThreshold)
        play.reveal(slug = realCommunity.slug, userId = realVoter2Id, isSuperAdmin = false, roundNumber = realThreshold)
        val realTargetRevealed = play.reveal(
            slug = realCommunity.slug, userId = realTargetId, isSuperAdmin = false, roundNumber = realThreshold,
        )
        val realRoundNumber = realTargetRevealed.round.shouldNotBeNull().number
        play.guess(
            slug = realCommunity.slug, userId = realTargetId, isSuperAdmin = false,
            roundNumber = realRoundNumber, guess = spotObjectGuess,
        )
        Thread.sleep(50)
        for (voterId in listOf(realVoter1Id, realVoter2Id)) {
            play.guess(
                slug = realCommunity.slug, userId = voterId, isSuperAdmin = false,
                roundNumber = realRoundNumber, guess = spotObjectGuess,
            )
        }

        fun realTargetPoints(): Int? {
            val resolved = announcements.resolve(
                slug = realCommunity.slug, userId = realTargetId, isSuperAdmin = false,
            ) as ResolvedRound.Announced
            return plays.findByRoundGameIdAndUserId(
                roundGameId = requireNotNull(resolved.roundGame.id), userId = realTargetId,
            )?.points
        }

        // Before the strike: same stake as the lab half, straight out of `awardFor`.
        realTargetPoints() shouldBe awardFor(
            roundNumber = realRoundNumber, phaseTwoStartRound = realThreshold,
        ).points

        review.vote(
            slug = realCommunity.slug, voterId = realVoter1Id, isSuperAdmin = false,
            roundNumber = realRoundNumber, targetUserId = realTargetId, value = Vote.FLAG,
        )
        review.vote(
            slug = realCommunity.slug, voterId = realVoter2Id, isSuperAdmin = false,
            roundNumber = realRoundNumber, targetUserId = realTargetId, value = Vote.FLAG,
        )

        // --- compare: struck out, so nothing is closest to anything any more, on both sides ------
        labPointsAfter shouldBe 0
        realTargetPoints() shouldBe 0
    }
}
