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

// TheoryQuiz is one member's 10-question quiz on one theory test topic, marked an answer at a
// time. Every finished quiz is kept: ten passed in a row makes the member proficient in the topic.
// Starting a quiz replaces an unfinished one on that topic that could still be passed; one that
// can't is kept and counts as a fail. The questions are a copy as shown, with the answer key. No
// foreign key on user_id (Neon owns neon_auth); deleted with the member's data.
type TheoryQuiz struct{ ent.Schema }

func (TheoryQuiz) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "theory_quizzes"}}
}

func (TheoryQuiz) Fields() []ent.Field {
	jsonb := map[string]string{dialect.Postgres: "jsonb"}
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable().NotEmpty(),
		field.Text("topic").Immutable().NotEmpty(),
		// The questions in the order they're asked, options as shown, with the answer key.
		field.JSON("questions", []theory.Shown{}).Immutable().SchemaType(jsonb),
		// Question id -> the option chosen, as shown.
		field.JSON("answers", map[string]int{}).SchemaType(jsonb),
		field.Int("score").Default(0),
		field.Time("started_at").Immutable(),
		field.Time("finished_at").Optional().Nillable(),
	}
}

func (TheoryQuiz) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "topic", "started_at")}
}
