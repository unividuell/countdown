package org.unividuell.countdown.core.statistics.internal

import org.unividuell.countdown.core.game.AwardRule
import org.unividuell.countdown.core.game.GameRecords
import org.unividuell.countdown.core.game.GameWins
import org.unividuell.countdown.core.game.PlayedGame
import org.unividuell.countdown.core.game.PointsHistory
import java.util.UUID

/** One game and how many rounds of the running edition it carried so far. */
data class GameShareResponse(val id: String, val displayName: String, val rounds: Int)

fun PlayedGame.toDto() = GameShareResponse(id = id, displayName = displayName, rounds = rounds)

/** One game, its finished rounds so far and how many of them each member scored in. */
data class GameWinsResponse(val id: String, val displayName: String, val rounds: Int, val wins: Map<UUID, Int>)

fun GameWins.toDto() = GameWinsResponse(id = id, displayName = displayName, rounds = rounds, wins = wins)

/** Finished rounds, oldest first, and each member's points at the same index. */
data class PointsHistoryResponse(val rounds: List<ScoredRoundResponse>, val points: Map<UUID, List<Int>>)

data class ScoredRoundResponse(val number: Int, val awardRule: AwardRule, val game: String)

fun PointsHistory.toDto() = PointsHistoryResponse(
    rounds = rounds.map { ScoredRoundResponse(number = it.number, awardRule = it.awardRule, game = it.game) },
    points = points,
)

/** One game and each member's personal best, in the game's own unit. */
data class GameRecordsResponse(
    val id: String,
    val displayName: String,
    val higherIsBetter: Boolean,
    val records: Map<UUID, Double>,
)

fun GameRecords.toDto() = GameRecordsResponse(
    id = id, displayName = displayName, higherIsBetter = higherIsBetter, records = records,
)
