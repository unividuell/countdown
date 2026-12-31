package org.unividuell.countdown.core.game.internal

import org.unividuell.countdown.core.songsnippet.SongSnippetStages

/** A play's worth as a personal best, in the game's own unit (degrees, milliseconds, floors …). */
data class PersonalBest(val value: Double, val higherIsBetter: Boolean)

/**
 * What [play] is worth as a personal best, comparable across rounds and phases; `null` when it is
 * none. [timed]: the round scored on time, so the deviation is the duration in milliseconds.
 *
 * Kept here and not in the games: only the statistics read it, no game needs it to be played.
 */
fun personalBestOf(gameType: String, play: JudgedPlay, timed: Boolean): PersonalBest? = when (gameType) {
    // Also outside the tolerance: how close they came is theirs either way.
    "guess-hue", "match-scale", "mix-color", "paint-ratio" -> lowest(play.deviation)

    // A miss has no time, and an untimed hit says nothing about how good it was.
    "copy-blocks", "find-pattern", "place-patch", "spot-object", "turn-pipes" ->
        lowest(play.deviation.takeIf { play.qualifies && timed })

    // A run cut short averages fewer, easier tiles.
    "deduster" -> lowest(play.deviation.takeIf { play.qualifies })

    // The distance in both phases: a timed round keeps it in the outcome only.
    "echo-locate" -> lowest(play.outcomeNumber("distance"))

    // The seconds heard.
    "song-snippet" -> lowest(SongSnippetStages.DURATIONS_SECONDS.getOrNull(play.stage).takeIf { play.qualifies })

    // The height in both phases: phase one only asks for a minimum.
    "stack-floor" -> highest(play.outcomeNumber("height"))

    // The clicks of a run that was secured or reached N.
    "push-luck" -> highest(play.outcomeNumber("clicks").takeIf { play.qualifies })

    // A test asks for a line for every game in the catalogue.
    else -> null
}

private fun lowest(value: Double?) = value?.let { PersonalBest(value = it, higherIsBetter = false) }

private fun highest(value: Double?) = value?.let { PersonalBest(value = it, higherIsBetter = true) }

private fun JudgedPlay.outcomeNumber(field: String): Double? =
    outcome?.get(field)?.takeIf { it.isNumber }?.doubleValue()
