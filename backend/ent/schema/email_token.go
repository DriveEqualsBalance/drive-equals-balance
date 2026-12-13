package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// EmailToken is a single-use secret sent by email: a 6-digit verify code or a reset token. Only
// hashes are stored: HMAC(key, purpose|id|code) for codes, SHA-256(token) for reset tokens.
type EmailToken struct{ ent.Schema }

func (EmailToken) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{
		Table:  "email_tokens",
		Checks: map[string]string{"email_tokens_purpose_check": "purpose IN ('verify_email', 'reset_password')"},
	}}
}

func (EmailToken) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable(),
		field.Enum("purpose").Values("verify_email", "reset_password").Immutable(),
		field.Bytes("token_hash").Unique().Immutable().NotEmpty(),
		field.Int("attempts").Default(0),
		field.Time("expires_at"),
		field.Time("used_at").Optional().Nillable(),
		field.Time("created_at").Immutable(),
	}
}

func (EmailToken) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("email_tokens").Field("user_id").Unique().Required().Immutable(),
	}
}

func (EmailToken) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id", "purpose", "created_at").StorageKey("email_tokens_user"),
	}
}
