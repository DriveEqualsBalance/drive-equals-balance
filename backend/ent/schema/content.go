package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

// Content is a catalogue item. published_at NULL means draft.
type Content struct{ ent.Schema }

func (Content) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{
		Table:  "content",
		Checks: map[string]string{"content_kind_check": "kind IN ('article', 'video', 'download')"},
	}}
}

func (Content) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("slug").Unique().NotEmpty(),
		field.Text("title"),
		field.Text("summary").Default(""),
		field.Enum("kind").Values("article", "video", "download"),
		field.Text("required_tier"),
		field.Text("body_md").Optional().Nillable(),
		field.Text("body_html").Optional().Nillable().Comment("sanitised at seed time"),
		field.Text("media_key").Optional().Nillable().Comment("later: Stream UID or R2 key"),
		field.Time("published_at").Optional().Nillable().Comment("NULL = draft"),
		field.Int("sort_order").Default(0),
	}
}

func (Content) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("users", User.Type).Ref("contents").Through("progress", Progress.Type),
	}
}
