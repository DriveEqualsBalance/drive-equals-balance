package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// AuditLog is a security event, kept 12 months. user_id is deliberately not a foreign key: rows
// are anonymised (user_id, user_agent NULL) when the account is deleted, not deleted with it.
type AuditLog struct{ ent.Schema }

func (AuditLog) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "audit_log"}}
}

func (AuditLog) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Optional().Nillable(),
		field.Text("event"),
		field.Text("ip_hash").Optional().Nillable(),
		field.Text("user_agent").Optional().Nillable(),
		field.Time("created_at").Immutable(),
	}
}

func (AuditLog) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("user_id", "created_at").StorageKey("audit_user"),
		index.Fields("created_at").StorageKey("audit_time"),
	}
}
