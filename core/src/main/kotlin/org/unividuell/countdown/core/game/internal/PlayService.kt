package org.unividuell.countdown.core.game.internal

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.game.AssetViewer
import org.unividuell.countdown.core.game.GuessAction
import org.unividuell.countdown.core.game.GuessContext
import org.unividuell.countdown.core.game.StepRandom
import org.unividuell.countdown.core.game.StoredAsset
import org.unividuell.countdown.core.game.guessActionFor
import org.unividuell.countdown.core.game.mayFetch
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.NullNode
import java.time.Clock
import java.util.UUID

/**
 * Playing the current round: reveal, then guess. **Only the running round is playable** — whoever
 * missed a round has zero points for it, and past rounds are display only.
 */
@Service
class PlayService(
    private val announcements: AnnouncementService,
    private val store: RoundGameStore,
    private val plays: RoundPlayRepository,
    private val scoring: RoundScoring,
    private val responses: RoundResponses,
    private val mapper: ObjectMapper,
    private val clock: Clock,
    private val history: HistoryService,
    private val assets: RoundAssetStore,
    private val stepRandom: StepRandom,
) {
    private val logger = KotlinLogging.logger {}

    /**
     * Which statement runs depends on the game: `GameType.requiresReveal` decides.
     *
     * A game that requires a deliberate reveal gets exactly one — the second attempt is a 409. A game
     * that does not stays idempotent: the first call writes the clock, every later one only counts up.
     * No hard lockout there — `guess-hue` has no time scoring, so a refresh buys a trickster nothing
     * while a lockout would only punish bad wifi. The threshold at which repeated reveals become a
     * signal arrives with the first time-scored game; inventing it now would mean inventing it
     * without data.
     */
    @Transactional
    fun reveal(slug: String, userId: UUID, isSuperAdmin: Boolean, roundNumber: Int): RoundResponse {
        val current = playable(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
        // Before any write: a hold that ends just after the round switch must not spend the next
        // round's one reveal and start its clock unseen.
        if (current.round.number != roundNumber) throw RoundMovedOnException(current.round.number)
        val roundGameId = requireNotNull(current.roundGame.id)
        val revealedAt = clock.instant()
        if (current.handle.requiresReveal(current.roundGame.params)) {
            // Exactly once, decided by the statement rather than by a check — see revealOnce().
            val opened = plays.revealOnce(
                roundGameId = roundGameId, userId = userId, revealedAt = revealedAt,
            )
            if (opened == 0) throw AlreadyRevealedException()
        } else {
            // Idempotent, no lockout: this game does not score on time, so a refresh is free. The
            // counter still records that somebody looked again.
            plays.revealOrCount(
                roundGameId = roundGameId, userId = userId, revealedAt = revealedAt,
            )
        }
        return responses.of(current = current, viewerId = userId)
    }

    @Transactional
    fun guess(
        slug: String,
        userId: UUID,
        isSuperAdmin: Boolean,
        roundNumber: Int,
        guess: JsonNode,
    ): RoundResponse {
        val current = playable(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
        // Checked before the lock and before judging: a guess meant for another round must not touch
        // this one at all.
        if (current.round.number != roundNumber) throw RoundMovedOnException(current.round.number)
        val play = plays.findByRoundGameIdAndUserId(
            roundGameId = requireNotNull(current.roundGame.id),
            userId = userId,
        ) ?: throw NotRevealedException()
        // A spent guess never reaches judge(): it may be the round's most expensive call, and a
        // repeat must not buy it again. A shortcut only — recordGuess() below stays the guard.
        if (play.guessedAt != null) throw AlreadyGuessedException()

        // judge() before any write: an invalid guess must not consume the one attempt.
        //
        // And before the lock, the way `LabService.guess` already judges outside its `synchronized`:
        // a `judge` may do network I/O — `spot-object` asks Google for the panorama's country — and
        // the round's row lock is what every guess, give-up, vote and override of the round queues
        // behind. Held across a foreign call, one stalled service serialises the whole round and
        // pins a pooled JDBC connection for the length of its timeouts.
        //
        // Reading the play row unlocked is safe for the same reason it always was: the round's lock
        // never protected it. Every write below is a conditional statement that fails on a stale
        // read (`expectedStage`, `guessed_at IS NULL`), and `skip` already writes that row without
        // taking the round at all.
        //
        // Params are safe to read from the unlocked row: they are written once, at announce time,
        // and no statement ever updates them.

        // The span is the server's own, from this player's reveal: for a game that checks what its
        // client claims about time against it.
        val context = GuessContext(
            sinceRevealMs = durationMsBetween(revealedAt = play.revealedAt, guessedAt = clock.instant()),
            playId = play.id,
            steps = play.steps.toList().map { it.takeUnless(JsonNode::isNull) },
        )
        val judgement = current.handle.judge(params = current.roundGame.params, guess = guess, context = context)

        // Locked from here on: the re-evaluation below reads and rewrites every guess of this round.
        val round = store.lock(current.roundGame)
        val stages = current.handle.stages(round.params)
        val stagesScore = current.handle.stagesScore(round.params)
        val action = guessActionFor(
            rule = round.awardRule,
            qualifies = judgement.qualifies,
            stage = play.stage,
            stages = stages,
            stagesScore = stagesScore,
        )
        if (action == GuessAction.ADVANCE_STAGE) {
            // Judged and discarded on purpose: in phase one a wrong guess below the last stage only
            // burns the stage. The terminal write below stays the only guess the row ever keeps.
            val advanced = plays.advanceStage(
                roundGameId = requireNotNull(round.id), userId = userId, expectedStage = play.stage,
                input = NullNode.instance,
            )
            if (advanced == 0) throw StageMovedOnException()
            return responses.of(current = current.copy(roundGame = round), viewerId = userId)
        }
        // Framework state the game cannot know, in both branches. Where stages score, the distance
        // IS the stage. For a game that scores on duration it is the time since that reveal
        // started: the clock belongs to the server, and `judge(params, guess)` has no way to reach
        // it — which is exactly why the game returns a meaningless 0.0 and this line decides.
        val guessedAt = clock.instant()
        val deviation = when {
            stagesScore -> play.stage.toDouble()
            current.handle.scoresOnDuration(round.params) ->
                durationMsBetween(revealedAt = play.revealedAt, guessedAt = guessedAt).toDouble()
            else -> judgement.deviation
        }
        val recorded = plays.recordGuess(
            id = requireNotNull(play.id),
            // The game's own narrowing wins where it offers one: the column is republished to
            // every player who has guessed, so what the client sent is not automatically what
            // belongs in it. Without one, the raw node — the shape every other game relies on.
            guess = judgement.guess ?: guess,
            guessedAt = guessedAt,
            qualifies = judgement.qualifies,
            deviation = deviation,
            // Stored as the game shaped it — the framework never looks inside.
            outcome = judgement.outcome?.let { mapper.valueToTree(it) },
        )
        // Zero rows means guessed_at was already set. "One guess per round" is this UPDATE, not a
        // read-then-check.
        if (recorded == 0) throw AlreadyGuessedException()

        val written = scoring.reevaluate(round)
        logger.debug { "round ${round.roundNumber}: guess by $userId rewrote $written rows" }
        return responses.of(current = current.copy(roundGame = round), viewerId = userId)
    }

    /**
     * Voluntary stage advance, carrying the step's [input]. Own row only — no round lock needed, the
     * guard is the statement.
     */
    @Transactional
    fun skip(
        slug: String,
        userId: UUID,
        isSuperAdmin: Boolean,
        roundNumber: Int,
        fromStage: Int,
        input: JsonNode?,
    ): RoundResponse {
        val current = playable(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
        if (current.round.number != roundNumber) throw RoundMovedOnException(current.round.number)
        val stages = current.handle.stages(current.roundGame.params)
        // No skip off the top: the exits up there are the terminal guess, or giving up.
        if (fromStage < 0 || fromStage >= stages - 1) throw StageMovedOnException()
        val roundGameId = requireNotNull(current.roundGame.id)
        val play = plays.findByRoundGameIdAndUserId(roundGameId = roundGameId, userId = userId)
            ?: throw NotRevealedException()

        // The steps read must be the ones before fromStage: a request for another stage would judge a
        // snapshot that may lack a blow-out, and draw a roll the write then throws away.
        if (play.stage != fromStage) throw StageMovedOnException()

        // What the game chose to store is validated before the write: an invalid step must not spend
        // the stage. The answer itself is recomputed for the response.
        val earlier = play.steps.toList()
        val stored = current.handle.storedStep(
            params = current.roundGame.params, stage = fromStage, input = input, earlier = earlier,
            random = stepRandom,
        )
        current.handle.step(params = current.roundGame.params, stage = fromStage, input = stored, earlier = earlier)
        val advanced = plays.advanceStage(
            roundGameId = roundGameId, userId = userId, expectedStage = fromStage, input = stored,
        )
        if (advanced == 0) {
            plays.findByRoundGameIdAndUserId(roundGameId = roundGameId, userId = userId)
                ?: throw NotRevealedException()
            throw StageMovedOnException()
        }
        return responses.of(current = current, viewerId = userId)
    }

    /** The explicit exit without an answer: spends the guess, scores 0, opens the solution gate. */
    @Transactional
    fun giveUp(slug: String, userId: UUID, isSuperAdmin: Boolean, roundNumber: Int): RoundResponse {
        val current = playable(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
        if (current.round.number != roundNumber) throw RoundMovedOnException(current.round.number)
        // Locked like a guess: the re-evaluation below reads and rewrites every guess of this round.
        val round = store.lock(current.roundGame)
        val roundGameId = requireNotNull(round.id)
        plays.findByRoundGameIdAndUserId(roundGameId = roundGameId, userId = userId)
            ?: throw NotRevealedException()
        val spent = plays.giveUp(roundGameId = roundGameId, userId = userId, guessedAt = clock.instant())
        if (spent == 0) throw AlreadyGuessedException()
        scoring.reevaluate(round)
        return responses.of(current = current.copy(roundGame = round), viewerId = userId)
    }

    /**
     * One stored asset of a round, under the rule in `RoundAssets.kt`.
     *
     * The number picks the round: the running one, or a closed one from the history — nothing gates
     * a round nobody can play any more. [roundGameId] must name that round: numbers restart with
     * every run, and a URL of last run's round must not reach this run's.
     *
     * Resolved with the caller's own super-admin flag, unlike [playable]: fetching bytes is a read,
     * and the read bypass exists so an admin may look without joining. Consequence: an admin
     * without a membership row gets a 409 on the RUNNING round's after-guess asset (no play row)
     * rather than a 404 (no membership) — the more honest of the two.
     *
     * Not `readOnly`: like [AnnouncementService.currentRound], the first fetch of an un-materialised
     * round inserts.
     */
    @Transactional
    fun asset(
        slug: String,
        userId: UUID,
        isSuperAdmin: Boolean,
        roundNumber: Int,
        roundGameId: UUID,
        name: String,
    ): StoredAsset {
        val current = announcements.resolve(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
        val currentNumber = current.round?.number ?: throw RoundNotFoundException()
        // A smaller number is earlier: anything below the running round is history.
        val round = when {
            roundNumber < currentNumber ->
                history.resolve(current = current, roundNumber = roundNumber) as? ResolvedRound.Announced
                    ?: throw AssetNotFoundException()
            roundNumber > currentNumber -> throw RoundNotFoundException()
            else -> when (current) {
                is ResolvedRound.NoGame -> throw NoGameToPlayException(current.reason)
                is ResolvedRound.Announced -> current
            }
        }
        val id = requireNotNull(round.roundGame.id)
        if (id != roundGameId) throw AssetNotFoundException()
        val asset = assets.find(roundGameId = id, name = name) ?: throw AssetNotFoundException()

        val play = plays.findByRoundGameIdAndUserId(roundGameId = id, userId = userId)
        val viewer = AssetViewer(
            closed = round.closed,
            revealed = play != null,
            stage = play?.stage ?: 0,
            guessed = play?.guessedAt != null,
        )
        if (!asset.header.visibility.mayFetch(viewer)) {
            throw if (play == null) NotRevealedException() else AssetForbiddenException()
        }
        return asset
    }

    /**
     * The same gate for every action: resolved, inside the window, and carrying a playable game.
     *
     * Always resolved as a plain member, never as a super-admin. [AnnouncementService.resolve]'s
     * bypass exists so an admin may *look* without joining — a read. Revealing, guessing, skipping
     * and giving up are all writes: `game.round_plays` carries no membership FK, and under
     * `CLOSEST_ONLY` an outsider's guess would move every real member's points to zero without ever
     * showing up in the standings.
     * So [isSuperAdmin] never reaches [AnnouncementService] from here, unlike the announcement
     * endpoint, which still passes its own flag through unchanged.
     */
    private fun playable(slug: String, userId: UUID, isSuperAdmin: Boolean): ResolvedRound.Announced =
        when (val current = announcements.resolve(slug = slug, userId = userId, isSuperAdmin = false)) {
            is ResolvedRound.Announced -> current
            is ResolvedRound.NoGame -> throw NoGameToPlayException(current.reason)
        }
}
