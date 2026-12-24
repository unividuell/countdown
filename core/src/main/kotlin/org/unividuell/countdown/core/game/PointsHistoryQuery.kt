package org.unividuell.countdown.core.game

import org.unividuell.countdown.core.community.CommunityEdition
import java.util.UUID

interface PointsHistoryQuery {
    /**
     * The points of [edition]'s rounds up to and including [upToRound], round by round.
     *
     * Ungated: a caller that includes the running round tells who already scored in it.
     */
    fun pointsHistory(edition: CommunityEdition, upToRound: Int): PointsHistory
}

/**
 * [rounds] oldest first; [points] holds one entry per round, at the same index. Whoever never scored
 * is absent.
 *
 *     rounds   -6  -5  -3       no game on -4: the number carries the gap
 *     fry       1   0   5
 */
data class PointsHistory(val rounds: List<ScoredRound>, val points: Map<UUID, List<Int>>)

/**
 * [awardRule] is the round's own, frozen: an admin may have moved the phase threshold since. [game]
 * is the display name, or the id for a retired game.
 */
data class ScoredRound(val number: Int, val awardRule: AwardRule, val game: String)
