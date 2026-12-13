package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

// User holds no credentials: each sign-in method gets its own table keyed by user_id, so passkeys
// and Google can be added later without touching users. IDs are random text with a type prefix
// (usr_…), generated in Go.
type User struct{ ent.Schema }

func (User) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "users"}}
}

func (User) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("email").Comment("as entered (trimmed), for display"),
		field.Text("email_norm").Unique().Comment("lower-cased, for lookups"),
		field.Time("email_verified_at").Optional().Nillable(),
		field.Text("name").Optional().Nillable(),
		field.Time("created_at").Immutable(),
		field.Time("updated_at"),
	}
}

func (User) Edges() []ent.Edge {
	cascade := entsql.OnDelete(entsql.Cascade)
	return []ent.Edge{
		edge.To("password", PasswordCredential.Type).Unique().Annotations(cascade),
		edge.To("email_tokens", EmailToken.Type).Annotations(cascade),
		edge.To("sessions", Session.Type).Annotations(cascade),
		edge.To("entitlements", Entitlement.Type).Annotations(cascade),
		edge.To("contents", Content.Type).Through("progress", Progress.Type),
	}
}
