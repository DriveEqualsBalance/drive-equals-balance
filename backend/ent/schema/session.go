package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Session is a signed-in browser. id (ses_…) is a public handle, never the token; only the
// SHA-256 of the cookie token is stored.
type Session struct{ ent.Schema }

func (Session) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "sessions"}}
}

func (Session) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Bytes("token_hash").Unique().Immutable().NotEmpty().Comment("SHA-256 of the cookie token"),
		field.Text("user_id").Immutable(),
		field.Time("created_at").Immutable(),
		field.Time("last_seen_at"),
		field.Time("expires_at").Comment("sliding, 30 days"),
		field.Time("absolute_expires_at").Immutable().Comment("created_at + 90 days"),
		field.Time("last_auth_at").Optional().Nillable().Comment("last password proof (sign-in, reauth, reset, change)"),
		field.Text("user_agent").Optional().Nillable(),
		field.Text("ip_hash").Optional().Nillable(),
	}
}

func (Session) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("sessions").Field("user_id").Unique().Required().Immutable(),
	}
}

func (Session) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id").StorageKey("sessions_user"),
		index.Fields("expires_at").StorageKey("sessions_expiry"),
	}
}
