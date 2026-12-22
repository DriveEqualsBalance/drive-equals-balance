package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// QuizAttempt is one member's go at a Pass Plan quiz: an area's quiz (scope = the area id) or the
// final quiz (scope "final"). Finished attempts are kept as the member's history; starting a quiz
// replaces an unfinished one at that scope. No foreign key on user_id (Neon owns neon_auth); deleted with
// the member's data.
type QuizAttempt struct{ ent.Schema }

func (QuizAttempt) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "quiz_attempts"}}
}

func (QuizAttempt) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable().NotEmpty(),
		field.Text("scope").Immutable().NotEmpty(),
		// The question ids drawn, in the order they're asked.
		field.JSON("questions", []string{}).Immutable().SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		// Question id -> the option index chosen, as shown in this attempt.
		field.JSON("answers", map[string]int{}).SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		field.Int("score").Default(0),
		field.Time("created_at").Immutable(),
		field.Time("finished_at").Optional().Nillable(),
	}
}

func (QuizAttempt) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "scope")}
}
