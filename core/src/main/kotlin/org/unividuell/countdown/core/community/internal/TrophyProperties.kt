package org.unividuell.countdown.core.community.internal

import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Configuration

/** The one community that owns the engraved trophy. A slug never changes, so it can name it. */
@ConfigurationProperties(prefix = "countdown.trophy")
data class TrophyProperties(val communitySlug: String = "huettehuette") {

    fun isFor(slug: String): Boolean = slug == communitySlug
}

@Configuration
@EnableConfigurationProperties(TrophyProperties::class)
class TrophyConfiguration
