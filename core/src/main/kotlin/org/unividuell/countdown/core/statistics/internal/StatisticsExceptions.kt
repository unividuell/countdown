package org.unividuell.countdown.core.statistics.internal

/** Unknown community, or caller is not an ACTIVE member -> 404 (no info leak between the two cases). */
class StatisticsAccessDeniedException(message: String = "No access") : RuntimeException(message)
