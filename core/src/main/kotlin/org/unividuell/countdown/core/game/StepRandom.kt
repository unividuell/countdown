package org.unividuell.countdown.core.game

import org.springframework.stereotype.Component
import java.security.SecureRandom

/**
 * The dice a game rolls in [GameType.storedStep]. Injected, so a test can fix them; not a
 * [GameRandom], which draws a round and is seeded.
 */
fun interface StepRandom {
    /** A number in `0 until bound`. */
    fun nextInt(bound: Int): Int
}

/** Production dice: unpredictable, so a player cannot foresee a roll. One shared instance. */
@Component
class SecureStepRandom : StepRandom {
    private val random = SecureRandom()

    override fun nextInt(bound: Int): Int = random.nextInt(bound)
}
