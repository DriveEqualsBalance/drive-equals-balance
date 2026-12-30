package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// CbtExplored is a CBT objective whose explanation a member has opened. It shows engagement, not
// knowledge: only answers (CbtRound) count towards that. Deleted with the member's data.
type CbtExplored struct{ ent.Schema }

func (CbtExplored) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "cbt_explored"}}
}

func (CbtExplored) Fields() []ent.Field {
	return []ent.Field{
		field.Int64("id").Immutable(),
		field.Text("user_id").Immutable().NotEmpty(),
		field.Text("objective").Immutable().NotEmpty(),
		field.Time("explored_at").Immutable(),
	}
}

func (CbtExplored) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "objective").Unique().StorageKey("cbt_explored_user_objective")}
}
