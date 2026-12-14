package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// Member marks a Neon Auth user who has data here. id is the Neon user id (neon_auth."user".id,
// the token's sub). The row is made lazily by the first verified request (ensureMember), and the
// one request that inserts it also grants the member entitlement and audits signed_up. Nothing
// here is a foreign key into neon_auth: Neon owns that schema.
type Member struct{ ent.Schema }

func (Member) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "member"}}
}

func (Member) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty().Comment("Neon Auth user id"),
		field.Time("created_at").Immutable(),
	}
}
