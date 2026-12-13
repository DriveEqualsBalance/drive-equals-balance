package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

// Progress is a user's completion of a content item. Its primary key is (user_id, content_id),
// as before: ent models it as the edge schema of User.contents, which allows a composite id.
type Progress struct{ ent.Schema }

func (Progress) Annotations() []schema.Annotation {
	return []schema.Annotation{
		entsql.Annotation{Table: "progress"},
		field.ID("user_id", "content_id"),
	}
}

func (Progress) Fields() []ent.Field {
	return []ent.Field{
		field.Text("user_id").Immutable(),
		field.Text("content_id").Immutable(),
		field.Bool("completed").Default(false),
		field.Time("updated_at"),
	}
}

func (Progress) Edges() []ent.Edge {
	cascade := entsql.OnDelete(entsql.Cascade)
	return []ent.Edge{
		edge.To("user", User.Type).Field("user_id").Unique().Required().Immutable().Annotations(cascade),
		edge.To("content", Content.Type).Field("content_id").Unique().Required().Immutable().Annotations(cascade),
	}
}
