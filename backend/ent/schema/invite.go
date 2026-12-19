package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// Invite is an address on the invite list (SIGNUP_MODE=invite).
//
// Key choice: the normalised address is the primary key, as before. ent calls it "id" in Go; the
// column stays "email_norm".
type Invite struct{ ent.Schema }

func (Invite) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "invites"}}
}

func (Invite) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").StorageKey("email_norm").Immutable().NotEmpty(),
		field.Time("created_at").Immutable(),
	}
}
