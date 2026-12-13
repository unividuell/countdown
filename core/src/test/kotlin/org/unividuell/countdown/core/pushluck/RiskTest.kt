package org.unividuell.countdown.core.pushluck

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

class RiskTest {

    @Test
    fun `the first click never bursts`() {
        Risk.bursts(roll = 0, stage = 0, stepPercent = 1) shouldBe false
    }

    @Test
    fun `roll equal to the risk survives`() {
        Risk.bursts(roll = 5, stage = 5, stepPercent = 1) shouldBe false
        Risk.bursts(roll = 4, stage = 5, stepPercent = 1) shouldBe true
    }

    @Test
    fun `the risk grows by the step`() {
        Risk.bursts(roll = 9, stage = 5, stepPercent = 2) shouldBe true
        Risk.bursts(roll = 10, stage = 5, stepPercent = 2) shouldBe false
    }

    @Test
    fun `from click 100 on every roll bursts`() {
        Risk.bursts(roll = 99, stage = 100, stepPercent = 1) shouldBe true
    }

    @Test
    fun `the target window is three wide and moves with difficulty`() {
        Risk.targetRange(difficulty = 0.0) shouldBe 6..8
        Risk.targetRange(difficulty = 0.5) shouldBe 10..12
        Risk.targetRange(difficulty = 1.0) shouldBe 14..16
    }
}
