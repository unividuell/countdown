package org.unividuell.countdown.core.game.internal

import org.springframework.stereotype.Component
import org.unividuell.countdown.core.game.GameOutcome
import org.unividuell.countdown.core.game.GamePayload
import org.unividuell.countdown.core.game.GameRandom
import org.unividuell.countdown.core.game.GameSolution
import org.unividuell.countdown.core.game.GameStepAnswer
import org.unividuell.countdown.core.game.GameType
import org.unividuell.countdown.core.game.GuessContext
import org.unividuell.countdown.core.game.InvalidGuessException
import org.unividuell.countdown.core.game.InvalidStepException
import org.unividuell.countdown.core.game.Judgement
import org.unividuell.countdown.core.game.Phase
import org.unividuell.countdown.core.game.RoundContext
import org.unividuell.countdown.core.game.StepContext
import org.unividuell.countdown.core.game.StepRandom
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper

/** The frozen round. [target] is the hidden N of phase one, `null` in phase two. */
data class PushLuckParams(val stepPercent: Int, val target: Int?)

data class PushLuckPayload(val stepPercent: Int, val cashOut: Boolean) : GamePayload

/** What one click did: [burst] ends the run, [reached] is phase one's N. */
data class PushLuckRoll(val burst: Boolean, val reached: Boolean) : GameStepAnswer

/** [clicks] counts the rolls, the bursting one included. */
data class PushLuckOutcome(val clicks: Int, val burst: Boolean) : GameOutcome

data class PushLuckSolution(val target: Int) : GameSolution

/**
 * Drückeberger: one red button. A click from stage `s` bursts iff the server's roll `r` (0..99) is
 * below `s × stepPercent`, so the first click is safe and each one is riskier. Phase one ends by
 * itself at a hidden N; phase two lets the player secure their clicks.
 *
 * The roll is born on the server at the click and stored as the step; [step] and [judge] only read
 * stored rolls, so the client holds nothing that narrows the next one.
 */
@Component
class PushLuckGameType(private val mapper: ObjectMapper) : GameType<PushLuckParams> {

    override val id = "push-luck"
    override val displayName = "Drückeberger"
    override val paramsType = PushLuckParams::class.java

    override fun draw(random: GameRandom, context: RoundContext): PushLuckParams {
        // N is the secret: from the solution stream, never from a published one.
        val target = if (context.phase == Phase.ONE) {
            val range = targetRange(context.difficulty)

            random.solution.nextIntBetween(min = range.first, maxInclusive = range.last)
        } else {
            null
        }

        return PushLuckParams(stepPercent = STEP_PERCENT, target = target)
    }

    override fun present(params: PushLuckParams) =
        PushLuckPayload(stepPercent = params.stepPercent, cashOut = params.target == null)

    override fun requiresReveal(params: PushLuckParams) = false

    override fun scoresOnDuration(params: PushLuckParams) = false

    override fun stages(params: PushLuckParams) = STAGES

    override fun stagesScore(params: PushLuckParams) = false

    override fun solution(params: PushLuckParams) = params.target?.let { PushLuckSolution(target = it) }

    override fun storedStep(
        params: PushLuckParams, stage: Int, input: JsonNode?, context: StepContext, random: StepRandom,
    ): JsonNode? {
        if (input != null) throw InvalidStepException("a click carries no input")

        // The run is over once a roll burst or reached N: no further click.
        val over = context.earlier.withIndex().any { (rolledAt, roll) ->
            rollAnswer(params = params, stage = rolledAt, input = roll).let { it.burst || it.reached }
        }
        if (over) throw InvalidStepException("the run is over")

        return mapper.createObjectNode().put("roll", random.nextInt(100))
    }

    override fun step(params: PushLuckParams, stage: Int, input: JsonNode?): GameStepAnswer =
        rollAnswer(params = params, stage = stage, input = input)

    /**
     * The guess is an empty object: the run is read from the stored rolls.
     * e.g. phase two, rolls survived 7 times -> clicks 7, deviation -7.0
     */
    override fun judge(params: PushLuckParams, guess: JsonNode): Judgement =
        judge(params = params, guess = guess, context = GuessContext(sinceRevealMs = null, playId = null))

    override fun judge(params: PushLuckParams, guess: JsonNode, context: GuessContext): Judgement {
        if (!guess.isObject || guess.size() != 0) throw InvalidGuessException("guess must be an empty object")
        if (context.steps.isEmpty()) throw InvalidGuessException("no click to judge")

        val answers = context.steps.mapIndexed { stage, roll ->
            try {
                rollAnswer(params = params, stage = stage, input = roll)
            } catch (e: InvalidStepException) {
                throw InvalidGuessException("a stored click is corrupt: ${e.message}")
            }
        }

        // Only the last click may have ended the run.
        if (answers.dropLast(1).any { it.burst || it.reached }) throw InvalidGuessException("a click came after the end")

        val last = answers.last()
        if (params.target != null && !last.burst && !last.reached) {
            throw InvalidGuessException("phase one ends at a burst or at N")
        }

        val clicks = answers.size

        return Judgement(
            qualifies = if (params.target != null) last.reached else !last.burst,
            deviation = if (params.target != null || last.burst) 0.0 else -clicks.toDouble(),
            outcome = PushLuckOutcome(clicks = clicks, burst = last.burst),
        )
    }

    /** A roll below the risk bursts; reaching N takes the click that lands on it. */
    private fun rollAnswer(params: PushLuckParams, stage: Int, input: JsonNode?): PushLuckRoll {
        val roll = input?.get("roll")?.takeIf { it.isInt }?.intValue()?.takeIf { it in 0..99 }
            ?: throw InvalidStepException("a stored click needs a roll 0..99")

        val burst = roll < stage * params.stepPercent

        return PushLuckRoll(burst = burst, reached = !burst && params.target != null && stage + 1 == params.target)
    }

    companion object {
        /** Percent of risk each stage adds. */
        const val STEP_PERCENT = 1

        /** Stage 0..101: from stage 100 on a click always bursts. */
        const val STAGES = 102

        /**
         * N from a window three wide that moves with difficulty: 0.0 -> 6..8, 1.0 -> 14..16.
         * Narrow, so difficulty sets N more than luck does. At 14..16 one of five gets there ~86 %.
         */
        fun targetRange(difficulty: Double): IntRange {
            val low = 6 + Math.floor(8 * difficulty).toInt()
            return low..(low + 2)
        }
    }
}
