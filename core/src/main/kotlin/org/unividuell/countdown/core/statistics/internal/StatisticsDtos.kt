package org.unividuell.countdown.core.statistics.internal

import org.unividuell.countdown.core.game.PlayedGame

/** One game and how many rounds of the running edition it carried so far. */
data class GameShareResponse(val id: String, val displayName: String, val rounds: Int)

fun PlayedGame.toDto() = GameShareResponse(id = id, displayName = displayName, rounds = rounds)
