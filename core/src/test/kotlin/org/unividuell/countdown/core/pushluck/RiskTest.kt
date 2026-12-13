package org.unividuell.countdown.core.pushluck

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

class RiskTest {

    @Test
    fun `the first click never blows`() {
        Risk.blows(roll = 0, stage = 0, stepPercent = 1) shouldBe false
    }

    @Test
    fun `roll equal to the risk survives`() {
        Risk.blows(roll = 5, stage = 5, stepPercent = 1) shouldBe false
        Risk.blows(roll = 4, stage = 5, stepPercent = 1) shouldBe true
    }

    @Test
    fun `the risk grows by the step`() {
        Risk.blows(roll = 9, stage = 5, stepPercent = 2) shouldBe true
        Risk.blows(roll = 10, stage = 5, stepPercent = 2) shouldBe false
    }

    @Test
    fun `from click 100 on every roll blows`() {
        Risk.blows(roll = 99, stage = 100, stepPercent = 1) shouldBe true
    }

    @Test
    fun `the target window is three wide and moves with difficulty`() {
        Risk.targetRange(difficulty = 0.0) shouldBe 6..8
        Risk.targetRange(difficulty = 0.5) shouldBe 10..12
        Risk.targetRange(difficulty = 1.0) shouldBe 14..16
    }
}
