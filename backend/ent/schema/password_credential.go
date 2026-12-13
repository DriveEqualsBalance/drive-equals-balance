package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

// PasswordCredential is a user's password, at most one per user.
//
// Key choice: in the original schema user_id was the primary key. ent can't use an edge (foreign-key) field as
// the id, so the table gets a surrogate bigint identity "id" that nothing reads, and user_id keeps
// what mattered: NOT NULL, UNIQUE (one password per user, the upsert target) and the foreign key
// to users with ON DELETE CASCADE.
type PasswordCredential struct{ ent.Schema }

func (PasswordCredential) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "password_credentials"}}
}

func (PasswordCredential) Fields() []ent.Field {
	return []ent.Field{
		field.Int64("id").Immutable(),
		field.Text("user_id").Unique().Immutable(),
		field.Text("hash").Comment("PHC argon2id string"),
		field.Time("updated_at"),
	}
}

func (PasswordCredential) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("password").Field("user_id").Unique().Required().Immutable(),
	}
}
