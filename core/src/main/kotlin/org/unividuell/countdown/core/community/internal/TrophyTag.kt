package org.unividuell.countdown.core.community.internal

import org.springframework.data.annotation.Id
import org.springframework.data.relational.core.mapping.Table
import tools.jackson.databind.JsonNode
import java.time.Instant
import java.util.UUID

/** One member's stored [TagDrawing]. Written by [TrophyTagRepository.store] only. */
@Table(schema = "community", name = "trophy_tags")
data class TrophyTag(
    @Id
    val id: UUID? = null,
    val memberId: UUID,
    val drawing: JsonNode,
    val createdAt: Instant,
    val updatedAt: Instant,
)
