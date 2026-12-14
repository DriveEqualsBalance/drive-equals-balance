package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Entitlement is what a member may access, decoupled from payments. user_id is the Neon user id;
// it is not a foreign key (rows are deleted explicitly with the member's data).
type Entitlement struct{ ent.Schema }

func (Entitlement) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "entitlements"}}
}

func (Entitlement) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable().NotEmpty(),
		field.Text("tier").Comment("member | premium"),
		field.Text("source").Comment("signup | stripe | manual | promo"),
		field.Text("source_ref").Optional().Nillable(),
		field.Time("starts_at"),
		field.Time("ends_at").Optional().Nillable().Comment("NULL = no expiry"),
		field.Time("created_at").Immutable(),
	}
}

func (Entitlement) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id").StorageKey("entitlements_user"),
	}
}
