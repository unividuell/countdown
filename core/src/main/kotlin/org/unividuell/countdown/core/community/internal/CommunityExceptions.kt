package org.unividuell.countdown.core.community.internal

/** Derived slug is already taken → 409. */
class SlugUnavailableException(message: String) : RuntimeException(message)

/** Would leave a community with zero admins → 409. */
class LastAdminException(message: String = "A community must keep at least one admin") : RuntimeException(message)

/** Caller is not an ACTIVE member of the community → 404 (no info leak). */
class CommunityAccessDeniedException(message: String = "No access") : RuntimeException(message)

/** Caller is an ACTIVE member but not an admin where admin is required → 403. */
class NotAdminException(message: String = "Admin required") : RuntimeException(message)

/** Invite token does not exist → 404. */
class InviteNotFoundException(message: String = "Invalid invite") : RuntimeException(message)

/** Invite token exists but has expired → 410. */
class InviteExpiredException(message: String = "Invite expired") : RuntimeException(message)

/** An admin removed the caller, so no invite lets them in → 403. */
class RemovedFromCommunityException(val communityName: String) : RuntimeException("Removed from this community")

/** Caller is not cleared to create communities → 403. */
class CommunityCreationNotAllowedException(message: String = "Not allowed to create communities") : RuntimeException(message)

/** A community already has an active edition → 409. */
class EditionConflictException(message: String, cause: Throwable? = null) : RuntimeException(message, cause)

/** The run's grid is fixed because its first game round has begun → 409. */
class EditionFrozenException(message: String) : RuntimeException(message)

/** The community has no active edition to replace → 404. */
class EditionNotFoundException(message: String = "No active edition") : RuntimeException(message)
