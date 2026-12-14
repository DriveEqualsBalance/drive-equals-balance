package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Progress is a member's completion of a content item, one row per (user_id, content_id).
//
// Key choice: this was the edge schema of User.contents with the composite primary key (user_id,
// content_id). ent allows a composite id only on an edge schema, which needs a foreign key on
// both sides, and user_id is now the Neon user id with no foreign key (Neon owns neon_auth). So
// the table gets a surrogate bigint identity "id" that nothing reads (as email_sends has), and the
// unique index progress_user_content keeps one row per pair and is the upsert target.
type Progress struct{ ent.Schema }

func (Progress) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "progress"}}
}

func (Progress) Fields() []ent.Field {
	return []ent.Field{
		field.Int64("id").Immutable(),
		field.Text("user_id").Immutable().NotEmpty(),
		field.Text("content_id").Immutable(),
		field.Bool("completed").Default(false),
		field.Time("updated_at"),
	}
}

func (Progress) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("content", Content.Type).Ref("progress").Field("content_id").Unique().Required().Immutable(),
	}
}

func (Progress) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id", "content_id").Unique().StorageKey("progress_user_content"),
	}
}
