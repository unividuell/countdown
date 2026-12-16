package org.unividuell.countdown.core.game

import tools.jackson.databind.JsonNode
import java.util.UUID

/**
 * What a game shows the player. It carries what is needed to play and **never the solution** — pinned
 * by a serialisation test per game that asserts the exact field set, so a new field cannot slip in
 * unnoticed. A marker interface rather than `Any` so that test has something to hang on.
 */
interface GamePayload

/**
 * What the server computed about a guess, in the game's own words — the only thing the player is
 * told about their result. The framework's own comparison values (`qualifies`, `deviation`) stay
 * inside: a generic "this far off" field would be a third way out of the server next to
 * [GamePayload] and [GameSolution], and those we want countable.
 */
interface GameOutcome

/**
 * What a game may show once the viewer has spent their guess — the solution, and whatever else is
 * only meaningful next to it. A second way out, separate from [GamePayload] on purpose: putting it in
 * the payload would also put it in front of the guess, and the payload's field-set test would lose
 * its meaning.
 */
interface GameSolution

/**
 * What may reach the client **before** the reveal — the scene the game is set up on under the
 * cover, never the puzzle. A third way out next to [GamePayload] and [GameSolution], pinned per
 * game by a field-set test like both of them. Scene, not stage: stage is the rung of a staged game.
 */
interface GameScene

/**
 * What a game answers to one step of a staged round. A fourth way out next to [GamePayload],
 * [GameSolution] and [GameOutcome], pinned per game by a field-set test like them.
 */
interface GameStepAnswer

/**
 * What a game may say about a guess — and only that.
 *
 * **The game judges, the framework awards.** How many points a guess is worth, and whether it takes
 * somebody else's away, is the same for every game and lives in `awardFor` and `pointsFor`.
 */
data class Judgement(
    /** Eligible for points at all: `guess-hue`'s tolerance in phase one, unconditionally true in two. */
    val qualifies: Boolean,
    /**
     * Distance from the solution, smaller is better, `0.0` = perfect. The one value the framework
     * must be able to **compare** without being able to **compute** it. A pure right/wrong game
     * returns `0.0` for every hit — then all hits are level, and that is enough.
     */
    val deviation: Double,
    /**
     * The guess as it must be **stored**, when the game wants a narrower row than the client sent.
     * `null` — the default — persists the client's node verbatim, which is right for every game
     * whose guess is a single scalar and costs no other game a line.
     *
     * The framework cannot narrow it: only the game knows its own fields. `spot-object` rebuilds
     * the four it validated, because a tip is republished to every other player and a coordinate
     * pasted in next to it must never reach the column — see `CountryLookup`.
     */
    val guess: JsonNode? = null,
    val outcome: GameOutcome?,
)

/**
 * What a game may know about the round it is drawing for. [communityId] is whose round it is — the
 * image pool is per community. [previousParams] are the frozen params of this edition's earlier
 * rounds OF THE SAME GAME TYPE — for draws that avoid repetition.
 */
data class RoundContext(
    val communityId: UUID,
    val roundNumber: Int,
    val phase: Phase,
    val previousParams: List<JsonNode> = emptyList(),
    /**
     * How hard the round should be: `0.0` (easiest) to `1.0`. What that means is the game's call.
     * Default `0.0`, the safe direction: a caller that says nothing gets the easiest round. In a
     * real round [GameType.isAvailable] and the game selection run before the type is chosen and
     * see `0.0`.
     */
    val difficulty: Double = 0.0,
)

/**
 * What the framework knows about a guess beyond its content. Example: a run that claims 48 beats of
 * 1000 ms, arriving 16 ms after its reveal.
 */
data class GuessContext(
    /** From the reveal to this guess, on the server's clock; `null` in a lab round that had no reveal. */
    val sinceRevealMs: Long?,
    /** The stored play, to find a log line from its row; `null` in the lab, which stores none. */
    val playId: UUID?,
    /** The stored step inputs, in order; `null` where a step had none. Empty for a game without steps. */
    val steps: List<JsonNode?> = emptyList(),
)

/** What a step may read besides its own input. */
data class StepContext(
    /** The inputs of stages 0 until this one, in order; `null` where a step had none. */
    val earlier: List<JsonNode?>,
)

/** A finished play as far as a personal best is read from it; [deviation] and [stage] as stored. */
data class FinishedPlay(
    /** As peer review and the game master left it. */
    val qualifies: Boolean,
    val deviation: Double,
    val stage: Int,
    val outcome: JsonNode?,
)

/**
 * A game the framework can announce.
 *
 * Exposed rather than `internal`: a second module now runs through these classes instead of beside
 * them — the lab plays a round through the same steps the framework does, so it needs the same
 * contract. The adapters implementing it, though, still live only here: it has a consumer outside
 * this module, but no implementer outside it.
 *
 * A game is a **pure function of its params**, not of a seed: [draw] runs once, at announce time, and
 * everything afterwards reads the frozen result. That is what makes a round unchangeable when the
 * content behind it changes.
 */
interface GameType<P : Any> {
    /** URL segment and column value, e.g. `guess-hue`. Unique across the catalogue. */
    val id: String

    /** German display name, e.g. „Farbgespür“. */
    val displayName: String

    /** For deserialising [params] back out of the round's `params` column. */
    val paramsType: Class<P>

    /**
     * Draw the round, once, at announce time. Everything the player is shown before the reveal comes
     * from [GameRandom.scene], everything shown with or after it from [GameRandom.presentation] —
     * see there for why that is not a stylistic preference.
     */
    fun draw(random: GameRandom, context: RoundContext): P

    /**
     * Whether this game can draw for this round at all. `true` by default — and here the default is
     * the safe direction, because a game that says nothing does not switch itself off.
     *
     * The selection draws from the filtered list; a game without content never comes up.
     */
    fun isAvailable(context: RoundContext): Boolean = true

    /**
     * What the player sees. Must never carry the solution, and must be drawn from
     * [GameRandom.presentation] — a payload value from the solution's stream narrows the answer even
     * when it does not resemble it.
     */
    fun present(params: P): GamePayload

    /**
     * What may be with the client before the reveal. `null` — the default — is a game whose scene
     * is its code alone, and the default is the safe direction: a game that says nothing hands out
     * nothing early.
     *
     * Drawn from [GameRandom.scene] or not drawn at all — never from the other two streams. Both are
     * invertible: a scene value taken from [GameRandom.presentation] would let a client rebuild the
     * still-sealed payload before the reveal, and one from [GameRandom.solution] the solution.
     */
    fun scene(params: P): GameScene? = null

    /**
     * Whether this round needs a **deliberate** reveal before the player may play it.
     *
     * `false` means the client may show the playable game straight away; the clock (`revealed_at`)
     * then starts when the card appears, and a reload costs nothing — pure statistics. `true` means
     * the player opens the round with an explicit action, and may do so **exactly once**.
     *
     * **No default on purpose.** Every game answers it, because the convenient direction is the
     * unsafe one: inheriting `false` would start somebody's clock without their consent. Contrast
     * the deleted `revealsOthersBeforeGuess`, which was a bug *because* its right answer was the
     * same everywhere — here the answers genuinely differ per game, so the switch earns its place.
     *
     * Takes [params] rather than a phase: the phase is already in there (`guess-hue`'s
     * `toleranceDeg` shows how), and a game may just as well decide from its own content.
     */
    fun requiresReveal(params: P): Boolean

    /**
     * Whether the span from the reveal to the guess IS this game's score.
     *
     * Separate from [requiresReveal] because the two questions part ways: `deduster` needs the one
     * deliberate reveal, but scores on reaction times its own judge computes. When `true`, the
     * framework replaces [Judgement.deviation] with that span and publishes it as `durationMs`.
     *
     * No default, for the same reason as [requiresReveal]: the convenient answer is not the safe one.
     */
    fun scoresOnDuration(params: P): Boolean

    /**
     * Whether this game's tips may be confirmed or flagged by the other players afterwards.
     *
     * **With** a default, unlike [requiresReveal] — and that is the same rule, not an exception:
     * the default has to be the safe direction. For [requiresReveal] the convenient `false` is the
     * unsafe one (it would start somebody's clock unasked); here `false` is simply today's
     * behaviour. A game that says nothing gets nothing new, and a game whose solution is
     * machine-checkable has nothing to vote about anyway.
     */
    fun allowsPeerReview(params: P): Boolean = false

    /**
     * Judge [guess] against the frozen params. Throws [InvalidGuessException] on a malformed or
     * out-of-range guess — **before** anything is written, so a typo does not consume the one
     * attempt the player has.
     */
    fun judge(params: P, guess: JsonNode): Judgement

    /**
     * [judge] with [context]. Only a game whose client measures what it scores needs it: to check
     * that claim against the one span the client cannot fake. Every other game ignores it.
     */
    fun judge(params: P, guess: JsonNode, context: GuessContext): Judgement = judge(params = params, guess = guess)

    /**
     * What may be shown once the viewer has guessed. `null` — the default — is a game that reveals
     * nothing *through this exit*, and the default is right here because it is the safe direction: a
     * game that implements nothing gives nothing away here. That guarantee stops at this function's
     * return value, though: once the viewer has guessed, `RoundResponses` sends every other player's
     * `guess` and [Judgement.outcome] unconditionally, so a `null` solution is no protection if that
     * outcome itself carries a distance (or anything else the target can be reconstructed from) —
     * see [Judgement.deviation] and the withholding rule in `game-rounds.md`.
     */
    fun solution(params: P): GameSolution? = null

    /** How many stages this game's rounds have. 1 — the default — means: no staged progression. */
    fun stages(params: P): Int = 1

    /**
     * Whether the reached stage is the score: a wrong guess in phase one costs a stage, and the
     * deviation is the stage (`song-snippet`). `false`: stages only count steps; the guess is scored as
     * in a single-stage game.
     */
    fun stagesScore(params: P): Boolean = stages(params) > 1

    /**
     * A step from [stage] to `stage + 1`, with the player's input. Pure: the same arguments give the
     * same answer, so it is not stored but recomputed for every response. `null`: this step has no
     * answer (`song-snippet`). An invalid input throws [InvalidStepException] → 400, before anything is
     * written.
     */
    fun step(params: P, stage: Int, input: JsonNode?): GameStepAnswer? {
        if (input != null) throw InvalidStepException("this game takes no step input")
        return null
    }

    /**
     * [step] with [context]. Only a game whose answer depends on earlier steps needs it.
     */
    fun step(params: P, stage: Int, input: JsonNode?, context: StepContext): GameStepAnswer? =
        step(params = params, stage = stage, input = input)

    /**
     * What `round_plays.steps` keeps for the step from [stage], given the player's [input]. By default
     * the input itself; a game may store something else, e.g. a roll drawn with [random] (`push-luck`).
     * Validated by [step] and stored as is. May throw [InvalidStepException] → 400, before anything is
     * written.
     */
    fun storedStep(params: P, stage: Int, input: JsonNode?, context: StepContext, random: StepRandom): JsonNode? =
        input

    /**
     * The round's binary assets, each named and with its [AssetVisibility]; none by default. Plain
     * bytes: the framework seals what opens by stage. Expensive — may perform network I/O — and
     * called once per round: at materialisation for a real round, on first need for a lab round.
     */
    fun produceAssets(params: P): List<RoundAsset> = emptyList()

    /**
     * What this play is worth as a personal best, comparable across rounds and phases; `null` when it
     * is none. The default covers the games that are right or wrong and score on time: the duration
     * of a hit in milliseconds, nothing in an untimed round.
     */
    fun recordOf(params: P, play: FinishedPlay): Double? =
        play.deviation.takeIf { play.qualifies && scoresOnDuration(params) }

    /** Whether a larger [recordOf] is the better one, e.g. `stack-floor`'s floors. */
    val higherRecordIsBetter: Boolean get() = false
}

/**
 * The game rejected the guess's shape or range → 400. Thrown by [GameType.judge] before anything is
 * persisted: a typo must not consume the player's single attempt. Part of the contract, and therefore
 * exposed — the round's controller and the lab's both map it.
 */
class InvalidGuessException(message: String) : RuntimeException(message)

/** The game rejected a step's input → 400. Thrown by [GameType.step] before the step is written. */
class InvalidStepException(message: String) : RuntimeException(message)
