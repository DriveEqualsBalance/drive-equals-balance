package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Entitlement is what a user may access, decoupled from payments.
type Entitlement struct{ ent.Schema }

func (Entitlement) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "entitlements"}}
}

func (Entitlement) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable(),
		field.Text("tier").Comment("member | premium"),
		field.Text("source").Comment("signup | stripe | manual | promo"),
		field.Text("source_ref").Optional().Nillable(),
		field.Time("starts_at"),
		field.Time("ends_at").Optional().Nillable().Comment("NULL = no expiry"),
		field.Time("created_at").Immutable(),
	}
}

func (Entitlement) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("entitlements").Field("user_id").Unique().Required().Immutable(),
	}
}

func (Entitlement) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id").StorageKey("entitlements_user"),
	}
}
