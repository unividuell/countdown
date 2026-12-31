-- A member's tag for the trophy, as strokes in 1/100 mm. Its own table: the roster reads members
-- on every page and never needs the strokes.
CREATE TABLE community.trophy_tags (
    id         UUID PRIMARY KEY DEFAULT uuidv7(),
    member_id  UUID NOT NULL UNIQUE REFERENCES community.community_members(id) ON DELETE CASCADE,
    drawing    JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
