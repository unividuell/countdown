package org.unividuell.countdown.core.game

import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.JsonNodeFactory
import java.util.concurrent.atomic.AtomicInteger

/**
 * A game whose step stores a server-side roll instead of the client's input. Four stages that do not
 * score. A client input is refused, and so is a step once an earlier roll was 0 — that is how a test
 * reaches a refusal. Shared by the real round's and the lab's tests.
 */
class RollingStepGame : GameType<RollingStepGame.Params> {
    data class Params(val answer: String)
    data class Payload(val stages: Int) : GamePayload
    data class RollAnswer(val roll: Int) : GameStepAnswer

    override val id = "rolling-step-fake"
    override val displayName = "Würfelwurf"
    override val paramsType = Params::class.java
    override fun draw(random: GameRandom, context: RoundContext) = Params(answer = "42")
    override fun present(params: Params) = Payload(stages = 4)
    override fun requiresReveal(params: Params) = false
    override fun scoresOnDuration(params: Params) = false
    override fun stages(params: Params) = 4
    override fun stagesScore(params: Params) = false

    override fun judge(params: Params, guess: JsonNode): Judgement =
        Judgement(qualifies = true, deviation = 0.0, outcome = null)

    override fun storedStep(
        params: Params, stage: Int, input: JsonNode?, context: StepContext, random: StepRandom,
    ): JsonNode? {
        if (input != null) throw InvalidStepException("this game rolls for you")
        if (context.earlier.any { it?.get("roll")?.asInt() == 0 }) throw InvalidStepException("rolled out")

        return JsonNodeFactory.instance.objectNode().put("roll", random.nextInt(100))
    }

    override fun step(params: Params, stage: Int, input: JsonNode?): GameStepAnswer =
        RollAnswer(roll = requireNotNull(input).get("roll").asInt())

    @TestConfiguration
    class Configuration {
        @Bean
        fun rollingStepGame() = RollingStepGame()

        @Bean
        @Primary
        fun stepRandom() = CountingRandom()
    }

    /** Always 0, so a test can name the stored roll; counts its draws, so a test can see none spent. */
    class CountingRandom : StepRandom {
        val draws = AtomicInteger()

        override fun nextInt(bound: Int): Int {
            draws.incrementAndGet()
            return 0
        }
    }
}
