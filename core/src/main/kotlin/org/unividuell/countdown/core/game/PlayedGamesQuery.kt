package org.unividuell.countdown.core.game

import org.unividuell.countdown.core.community.CommunityEdition
import java.util.UUID

/** The games of [CommunityEdition]'s rounds up to and including `upToRound`, unordered. */
interface PlayedGamesQuery {
    /** How often each game came up. */
    fun playedGames(edition: CommunityEdition, upToRound: Int): List<PlayedGame>

    /**
     * Who won how many rounds of each game; a win is a round with more than 0 points. Counted, not
     * summed: phase two pays up to dozens of points for one round and would drown phase one.
     *
     * Ungated: a caller that includes the running round tells who already scored in it.
     */
    fun gameWins(edition: CommunityEdition, upToRound: Int): List<GameWins>
}

/** One game and the number of rounds it carried; [displayName] falls back to [id] for retired games. */
data class PlayedGame(val id: String, val displayName: String, val rounds: Int)

/** [PlayedGame] plus [wins] per user; whoever never won is absent. */
data class GameWins(val id: String, val displayName: String, val rounds: Int, val wins: Map<UUID, Int>)
