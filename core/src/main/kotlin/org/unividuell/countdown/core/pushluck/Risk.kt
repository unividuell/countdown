package org.unividuell.countdown.core.pushluck

/** Drückeberger's rules, pure: when a click bursts, and where phase one's hidden N lies. */
object Risk {

    /** Click [stage] (from 0) bursts on a roll 0..99 below its risk: the first never, from 100 on always. */
    fun bursts(roll: Int, stage: Int, stepPercent: Int): Boolean = roll < stage * stepPercent

    /**
     * N from a window three wide that moves with difficulty: 0.0 -> 6..8, 1.0 -> 14..16.
     * Narrow, so difficulty sets N more than luck does. At 14..16 one of five gets there ~86 %.
     */
    fun targetRange(difficulty: Double): IntRange {
        val low = 6 + Math.floor(8 * difficulty).toInt()
        return low..(low + 2)
    }
}
