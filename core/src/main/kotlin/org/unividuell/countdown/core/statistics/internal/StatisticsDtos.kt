package org.unividuell.countdown.core.statistics.internal

import org.unividuell.countdown.core.game.GameWins
import org.unividuell.countdown.core.game.PlayedGame
import java.util.UUID

/** One game and how many rounds of the running edition it carried so far. */
data class GameShareResponse(val id: String, val displayName: String, val rounds: Int)

fun PlayedGame.toDto() = GameShareResponse(id = id, displayName = displayName, rounds = rounds)

/** One game, its finished rounds so far and how many of them each member scored in. */
data class GameWinsResponse(val id: String, val displayName: String, val rounds: Int, val wins: Map<UUID, Int>)

fun GameWins.toDto() = GameWinsResponse(id = id, displayName = displayName, rounds = rounds, wins = wins)
