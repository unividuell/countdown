package org.unividuell.countdown.core.game

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.unividuell.countdown.core.game.internal.PushLuckGameType
import org.unividuell.countdown.core.game.internal.PushLuckOutcome
import org.unividuell.countdown.core.game.internal.PushLuckParams
import org.unividuell.countdown.core.game.internal.PushLuckPayload
import org.unividuell.countdown.core.game.internal.PushLuckRoll
import org.unividuell.countdown.core.game.internal.PushLuckSolution
import org.unividuell.countdown.core.rng.SeededRandom
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.util.UUID

class PushLuckGameTypeTest {

    private val community = UUID.fromString("0190f1b2-0000-7000-8000-00000000c0de")
    private val mapper = JsonMapper.builder().build()
    private val game = PushLuckGameType(mapper = mapper)

    private fun random(solution: Int = 1, presentation: Int = 2, scene: Int = 3) = GameRandom(
        solution = SeededRandom.fromSeed(solution),
        presentation = SeededRandom.fromSeed(presentation),
        scene = SeededRandom.fromSeed(scene),
    )

    private fun draw(random: GameRandom = random(), phase: Phase = Phase.ONE, difficulty: Double = 0.0) = game.draw(
        random = random,
        context = RoundContext(communityId = community, roundNumber = 12, phase = phase, difficulty = difficulty),
    )

    private fun tree(value: Any?): JsonNode = mapper.readTree(mapper.writeValueAsString(value))

    private fun fields(value: Any?): Set<String> = tree(value).propertyNames().toSet()

    private fun roll(value: Int): JsonNode = mapper.readTree("""{"roll":$value}""")

    private fun answer(params: PushLuckParams, stage: Int, roll: Int) =
        game.step(params = params, stage = stage, input = roll(roll)) as PushLuckRoll

    private fun judge(params: PushLuckParams, rolls: List<JsonNode?>, guess: String = "{}") = game.judge(
        params = params, guess = mapper.readTree(guess),
        context = GuessContext(sinceRevealMs = null, playId = null, steps = rolls),
    )

    private val phaseTwo = PushLuckParams(stepPercent = 1, target = null)
    private val phaseOne = PushLuckParams(stepPercent = 1, target = 4)

    /** [n] clicks that survive: stage s survives with roll 99 while s < 99. */
    private fun survived(n: Int) = List(n) { roll(99) }

    @Test
    fun `it is registered under a stable id and a German display name`() {
        game.id shouldBe "push-luck"
        game.displayName shouldBe "Drückeberger"
    }

    @Test
    fun `what leaves the server has exactly these fields`() {
        fields(game.present(phaseOne)) shouldBe setOf("stepPercent", "cashOut")
        fields(PushLuckRoll(burst = false, reached = false)) shouldBe setOf("burst", "reached")
        fields(PushLuckOutcome(clicks = 3, burst = false)) shouldBe setOf("clicks", "burst")
        fields(PushLuckSolution(target = 5)) shouldBe setOf("target")

        game.present(phaseOne) shouldBe PushLuckPayload(stepPercent = 1, cashOut = false)
        game.present(phaseTwo) shouldBe PushLuckPayload(stepPercent = 1, cashOut = true)
        game.scene(phaseOne).shouldBeNull()
        game.solution(phaseOne) shouldBe PushLuckSolution(target = 4)
        game.solution(phaseTwo).shouldBeNull()
    }

    @Test
    fun `target stays in its range`() {
        val low = (0 until 1000).map { draw(random = random(solution = it), difficulty = 0.0).target!! }
        val high = (0 until 1000).map { draw(random = random(solution = it), difficulty = 1.0).target!! }

        low.all { it in 4..8 } shouldBe true
        high.all { it in 10..16 } shouldBe true
        low.toSet() shouldBe (4..8).toSet()
        high.toSet() shouldBe (10..16).toSet()
        (0 until 50).all { draw(random = random(solution = it), phase = Phase.TWO).target == null } shouldBe true
    }

    @Test
    fun `target comes from the solution stream`() {
        val varied = (0 until 50).map { draw(random = random(presentation = 7, solution = it)).target }
        val fixed = (0 until 50).map { draw(random = random(solution = 7, presentation = it)).target }

        (varied.toSet().size > 1) shouldBe true
        fixed.toSet().size shouldBe 1
    }

    @Test
    fun `the first click never bursts`() {
        answer(params = phaseTwo, stage = 0, roll = 0).burst shouldBe false
    }

    @Test
    fun `roll equal to the risk survives`() {
        answer(params = phaseTwo, stage = 5, roll = 5).burst shouldBe false
        answer(params = phaseTwo, stage = 5, roll = 4).burst shouldBe true
    }

    @Test
    fun `the last click always bursts`() {
        answer(params = phaseTwo, stage = 100, roll = 99).burst shouldBe true
    }

    @Test
    fun `reaching N`() {
        answer(params = phaseOne, stage = 3, roll = 99).reached shouldBe true
        answer(params = phaseOne, stage = 2, roll = 99).reached shouldBe false
        answer(params = phaseTwo, stage = 3, roll = 99).reached shouldBe false
    }

    @Test
    fun `no click after burst`() {
        shouldThrow<InvalidStepException> {
            game.storedStep(
                params = phaseTwo, stage = 3, input = null,
                context = StepContext(earlier = listOf(roll(99), roll(99), roll(0))), random = StepRandom { 50 },
            )
        }
    }

    @Test
    fun `no click after reaching N`() {
        shouldThrow<InvalidStepException> {
            game.storedStep(
                params = phaseOne, stage = 4, input = null,
                context = StepContext(earlier = survived(4)), random = StepRandom { 50 },
            )
        }
    }

    @Test
    fun `a click carries no input`() {
        shouldThrow<InvalidStepException> {
            game.storedStep(
                params = phaseTwo, stage = 0, input = roll(1),
                context = StepContext(earlier = emptyList()), random = StepRandom { 50 },
            )
        }
    }

    @Test
    fun `the roll comes from the step random`() {
        val bounds = mutableListOf<Int>()

        val stored = game.storedStep(
            params = phaseTwo, stage = 2, input = null,
            context = StepContext(earlier = survived(2)), random = StepRandom { bounds += it; 37 },
        )

        stored shouldBe roll(37)
        bounds shouldBe listOf(100)
    }

    @Test
    fun `a survived run in phase two qualifies and counts the clicks`() {
        val judgement = judge(params = phaseTwo, rolls = survived(7))

        judgement.qualifies shouldBe true
        judgement.deviation shouldBe -7.0
        judgement.outcome shouldBe PushLuckOutcome(clicks = 7, burst = false)
    }

    @Test
    fun `a burst in phase two does not qualify`() {
        val judgement = judge(params = phaseTwo, rolls = survived(8) + listOf(roll(0)))

        judgement.qualifies shouldBe false
        judgement.deviation shouldBe 0.0
        judgement.outcome shouldBe PushLuckOutcome(clicks = 9, burst = true)
    }

    @Test
    fun `reaching N in phase one qualifies`() {
        val judgement = judge(params = phaseOne, rolls = survived(4))

        judgement.qualifies shouldBe true
        judgement.deviation shouldBe 0.0
        judgement.outcome shouldBe PushLuckOutcome(clicks = 4, burst = false)
    }

    @Test
    fun `a burst in phase one does not qualify`() {
        val judgement = judge(params = phaseOne, rolls = survived(2) + listOf(roll(0)))

        judgement.qualifies shouldBe false
        judgement.outcome shouldBe PushLuckOutcome(clicks = 3, burst = true)
    }

    @Test
    fun `a phase one guess mid-run is refused`() {
        shouldThrow<InvalidGuessException> { judge(params = phaseOne, rolls = survived(2)) }
    }

    @Test
    fun `a guess with content is refused`() {
        shouldThrow<InvalidGuessException> { judge(params = phaseTwo, rolls = survived(2), guess = """{"clicks":5}""") }
    }

    @Test
    fun `no steps are refused`() {
        shouldThrow<InvalidGuessException> { judge(params = phaseTwo, rolls = emptyList()) }
    }

    @Test
    fun `a step without a roll is refused`() {
        shouldThrow<InvalidGuessException> { judge(params = phaseTwo, rolls = listOf(roll(99), mapper.readTree("{}"))) }
        shouldThrow<InvalidGuessException> { judge(params = phaseTwo, rolls = listOf(null)) }
    }

    @Test
    fun `a click after the end is refused`() {
        shouldThrow<InvalidGuessException> { judge(params = phaseTwo, rolls = listOf(roll(99), roll(0), roll(99))) }
    }
}
