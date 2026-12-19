package schema

import (
	"encoding/json"

	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// PassPlan is a member's saved Pass Plan (/pass-plan/): the planner's state, including which
// videos and guidance they've ticked. One row per Neon user id (no foreign key: Neon owns
// neon_auth). Go treats state as an opaque JSON object; the browser normalises it on load.
type PassPlan struct{ ent.Schema }

func (PassPlan) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "pass_plans"}}
}

func (PassPlan) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").StorageKey("user_id").Immutable().NotEmpty(),
		field.JSON("state", json.RawMessage{}).SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		field.Time("updated_at"),
	}
}
