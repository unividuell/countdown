package org.unividuell.countdown.core.game

import org.unividuell.countdown.core.community.CommunityEdition
import java.util.UUID

interface RecordsQuery {
    /**
     * Every player's personal best per game in [edition]'s rounds up to and including [upToRound],
     * unordered. A game nobody has a record in is absent, and so is a retired one: only the game knows
     * what its record is.
     *
     * Ungated: a caller that includes the running round tells how others did in it.
     */
    fun records(edition: CommunityEdition, upToRound: Int): List<GameRecords>
}

/** [records] in the game's own unit (degrees, milliseconds, floors …) per user. */
data class GameRecords(
    val id: String,
    val displayName: String,
    val higherIsBetter: Boolean,
    val records: Map<UUID, Double>,
)
