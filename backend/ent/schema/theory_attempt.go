package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// TheoryAttempt is one member's practice theory test. A member has at most one unfinished
// attempt (starting a new test deletes it); finished attempts are kept. The questions are a copy
// of each question as shown, with its answer, so a result never changes when the bank is edited.
// No foreign key on user_id (Neon owns neon_auth); deleted with the member's data.
type TheoryAttempt struct{ ent.Schema }

func (TheoryAttempt) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "theory_attempts"}}
}

func (TheoryAttempt) Fields() []ent.Field {
	jsonb := map[string]string{dialect.Postgres: "jsonb"}
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable().NotEmpty(),
		// The questions in the order they're asked, options as shown, with the answer key.
		field.JSON("questions", []theory.Shown{}).Immutable().SchemaType(jsonb),
		// Question id -> the option chosen, as shown.
		field.JSON("answers", map[string]int{}).SchemaType(jsonb),
		// The flagged question ids.
		field.JSON("flags", []string{}).SchemaType(jsonb),
		field.Time("started_at").Immutable(),
		field.Time("deadline").Immutable(),
		field.Time("finished_at").Optional().Nillable(),
		field.Int("score").Default(0),
		field.JSON("topic_scores", []theory.TopicScore{}).Optional().SchemaType(jsonb),
	}
}

func (TheoryAttempt) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "finished_at")}
}
