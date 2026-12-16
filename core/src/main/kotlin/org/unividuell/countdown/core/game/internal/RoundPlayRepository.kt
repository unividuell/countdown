package org.unividuell.countdown.core.game.internal

import org.springframework.data.jdbc.repository.query.Modifying
import org.springframework.data.jdbc.repository.query.Query
import org.springframework.data.repository.CrudRepository
import tools.jackson.databind.JsonNode
import java.time.Instant
import java.util.UUID

interface RoundPlayRepository : CrudRepository<RoundPlay, UUID> {

    fun findByRoundGameIdAndUserId(roundGameId: UUID, userId: UUID): RoundPlay?

    /**
     * Every play of one round, at most as many rows as the community has members.
     *
     * A derived `findBy…` carries **no** `ORDER BY`, so the order is not stable between calls —
     * anything user-visible sorts in code (see persistence.md).
     */
    fun findByRoundGameId(roundGameId: UUID): List<RoundPlay>

    /**
     * Reveal, idempotently: create the row on the first call, count up on every later one.
     *
     * One statement rather than read-then-write, and `DO UPDATE` rather than `DO NOTHING`, because
     * the counter is the point: `revealed_at` stays the first timestamp — it is the round's clock —
     * while `reveal_count` records that somebody looked again. No lockout: `guess-hue` has no time
     * scoring, so a refresh buys a trickster nothing, while a lockout would only punish bad wifi.
     *
     * Inside `ON CONFLICT DO UPDATE` the existing row is addressed by the **table name without its
     * schema** (`round_plays.reveal_count`); `game.round_plays.reveal_count` is not a valid
     * reference there.
     */
    @Modifying
    @Query(
        """
        INSERT INTO game.round_plays (round_game_id, user_id, revealed_at)
        VALUES (:roundGameId, :userId, :revealedAt)
        ON CONFLICT (round_game_id, user_id)
            DO UPDATE SET reveal_count = round_plays.reveal_count + 1
        """,
    )
    fun revealOrCount(roundGameId: UUID, userId: UUID, revealedAt: Instant): Int

    /**
     * Reveal **exactly once**, for a game that requires a deliberate one.
     *
     * `DO NOTHING` rather than `DO UPDATE`: zero affected rows means the row already existed, which
     * the caller turns into a 409. The same atomic shape as the single guess, and for the same
     * reason — two clicks arriving together must not both win, and a read-then-check would let them.
     */
    @Modifying
    @Query(
        """
        INSERT INTO game.round_plays (round_game_id, user_id, revealed_at)
        VALUES (:roundGameId, :userId, :revealedAt)
        ON CONFLICT (round_game_id, user_id) DO NOTHING
        """,
    )
    fun revealOnce(roundGameId: UUID, userId: UUID, revealedAt: Instant): Int

    /**
     * Record the one guess. **This statement is the rule "one guess per player and round"** — not a
     * check in a service: `WHERE guessed_at IS NULL` makes a second attempt affect zero rows, and
     * zero rows is what the caller turns into a 409.
     *
     * `points` is deliberately not written here. It is a function of *all* verdicts of the round and
     * is written by the re-evaluation that follows, for every guessed row at once.
     */
    @Modifying
    @Query(
        """
        UPDATE game.round_plays
        SET guess = :guess, guessed_at = :guessedAt, qualifies = :qualifies,
            deviation = :deviation, outcome = :outcome
        WHERE id = :id AND guessed_at IS NULL
        """,
    )
    fun recordGuess(
        id: UUID,
        guess: JsonNode,
        guessedAt: Instant,
        qualifies: Boolean,
        deviation: Double,
        outcome: JsonNode?,
    ): Int

    /**
     * Advance the staged reveal by one, guarded like the guess: `stage = :expectedStage` makes a
     * raced second click affect zero rows, and zero rows is the caller's 409. `guessed_at IS NULL`
     * keeps a finished play frozen.
     *
     * Appends [input] to `steps` in the same statement — both or neither. `NullNode` for a step
     * without input. `jsonb_build_array` keeps an array input one entry instead of splicing it.
     */
    @Modifying
    @Query(
        """
        UPDATE game.round_plays
        SET stage = stage + 1, steps = steps || jsonb_build_array(CAST(:input AS jsonb))
        WHERE round_game_id = :roundGameId AND user_id = :userId
          AND stage = :expectedStage AND guessed_at IS NULL
        """,
    )
    fun advanceStage(roundGameId: UUID, userId: UUID, expectedStage: Int, input: JsonNode): Int

    /**
     * Spend the round without an answer: `guessed_at` set, `guess` and the verdict columns stay
     * NULL — the re-evaluation reads that as "not qualifying" and writes 0 points.
     */
    @Modifying
    @Query(
        """
        UPDATE game.round_plays SET guessed_at = :guessedAt
        WHERE round_game_id = :roundGameId AND user_id = :userId AND guessed_at IS NULL
        """,
    )
    fun giveUp(roundGameId: UUID, userId: UUID, guessedAt: Instant): Int

    /**
     * Write only [points], nothing else. `RoundScoring.reevaluate` reads every guessed row of a round
     * and rewrites just this column for whichever rows changed — a targeted `UPDATE`, not the
     * full-row `save()` its `CrudRepository` supertype would use. The round lock serialises guesses,
     * but not reveals: `revealOrCount` can bump `reveal_count` on any row at any time, so a `save()`
     * from the snapshot `reevaluate` read at its start would overwrite a concurrent reveal's
     * increment with the stale count it captured. `points` is the only column this statement may
     * touch precisely so that race stays impossible instead of merely unlikely.
     */
    @Modifying
    @Query("UPDATE game.round_plays SET points = :points WHERE id = :id")
    fun updatePoints(id: UUID, points: Int): Int

    /**
     * Write only the override. A targeted `UPDATE` rather than `save()`, for the same reason
     * [updatePoints] is one: a full-row write from a stale snapshot would clobber a concurrent
     * `revealOrCount`'s counter increment.
     */
    @Modifying
    @Query("UPDATE game.round_plays SET admin_override = :adminOverride WHERE id = :id")
    fun updateAdminOverride(id: UUID, adminOverride: Boolean?): Int

    /**
     * Points per player and round for one run — the **input** of a standings sum, not the sum.
     *
     * Grouping and window filtering happen in Kotlin on purpose: whether a round counts is
     * `windowReasonOf`, one predicate shared with the announcement, and duplicating those two
     * comparisons in SQL is exactly how the two would drift apart. The row count is bounded by
     * members × rounds of one run — a few hundred tiny rows.
     *
     * `points IS NOT NULL` is precisely "has guessed": the re-evaluation writes a number for every
     * guessed row of a round, `0` included.
     *
     * `award_rule` rides along because whether a number can still move is the round's own frozen
     * property. Reading it here costs nothing — the join is already there — and asking `awardFor`
     * again instead would answer for the *thresholds of today*, which an admin may have moved under
     * a round that was announced long before.
     *
     * `IN (:userIds)` renders `IN ()` for an empty collection, which is a syntax error — the caller
     * guards that.
     */
    @Query(
        """
        SELECT p.user_id AS user_id, g.round_number AS round_number, p.points AS points,
               g.award_rule AS award_rule
        FROM game.round_plays p
        JOIN game.round_games g ON g.id = p.round_game_id
        WHERE g.edition_id = :editionId AND p.points IS NOT NULL AND p.user_id IN (:userIds)
        """,
    )
    fun pointsOf(editionId: UUID, userIds: Collection<UUID>): List<PlayPoints>

    /**
     * Rounds with points per game and player within the window [[notOlderThan], [notNewerThan]] —
     * the bounds of [RoundGameRepository.countByGameType], which counts the rounds themselves.
     */
    @Query(
        """
        SELECT g.game_type AS game_type, p.user_id AS user_id, COUNT(*) AS wins
        FROM game.round_plays p
        JOIN game.round_games g ON g.id = p.round_game_id
        WHERE g.edition_id = :editionId AND p.points > 0
            AND g.round_number >= :notOlderThan AND g.round_number <= :notNewerThan
        GROUP BY g.game_type, p.user_id
        """,
    )
    fun countWins(editionId: UUID, notOlderThan: Int, notNewerThan: Int): List<GameTypeWins>

    /** Every play with points in the window [[notOlderThan], [notNewerThan]], whoever made it. */
    @Query(
        """
        SELECT p.user_id AS user_id, g.round_number AS round_number, p.points AS points,
               g.award_rule AS award_rule
        FROM game.round_plays p
        JOIN game.round_games g ON g.id = p.round_game_id
        WHERE g.edition_id = :editionId AND p.points > 0
            AND g.round_number >= :notOlderThan AND g.round_number <= :notNewerThan
        """,
    )
    fun scoredPlays(editionId: UUID, notOlderThan: Int, notNewerThan: Int): List<PlayPoints>

    /**
     * Every guess in the window [[notOlderThan], [notNewerThan]] with its stored verdict, without the
     * guess itself. Whoever gave up has none and is absent.
     */
    @Query(
        """
        SELECT p.id AS id, p.round_game_id AS round_game_id, p.user_id AS user_id, p.stage AS stage,
               p.qualifies AS qualifies, p.deviation AS deviation, p.outcome AS outcome,
               p.admin_override AS admin_override
        FROM game.round_plays p
        JOIN game.round_games g ON g.id = p.round_game_id
        WHERE g.edition_id = :editionId AND p.guess IS NOT NULL
            AND p.qualifies IS NOT NULL AND p.deviation IS NOT NULL
            AND g.round_number >= :notOlderThan AND g.round_number <= :notNewerThan
        """,
    )
    fun guessedPlays(editionId: UUID, notOlderThan: Int, notNewerThan: Int): List<GuessedPlay>

    /**
     * Every round of one run that has a game, played or not — the streak's yardstick: a round
     * nobody opened is a gap the member did not cause, so only these can break a streak.
     */
    @Query("SELECT round_number FROM game.round_games WHERE edition_id = :editionId")
    fun roundNumbersOf(editionId: UUID): List<Int>
}
