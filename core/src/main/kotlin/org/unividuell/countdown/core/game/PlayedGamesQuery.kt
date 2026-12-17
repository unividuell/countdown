package org.unividuell.countdown.core.game

import org.unividuell.countdown.core.community.CommunityEdition

interface PlayedGamesQuery {
    /** How often each game came up in [edition]'s rounds up to and including [upToRound], unordered. */
    fun playedGames(edition: CommunityEdition, upToRound: Int): List<PlayedGame>
}

/** One game and the number of rounds it carried; [displayName] falls back to [id] for retired games. */
data class PlayedGame(val id: String, val displayName: String, val rounds: Int)
